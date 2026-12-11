"""
text-to-cad Microservice for ModelForge
Wraps the text-to-cad CLI and exposes REST API endpoints for all skills.
"""
import asyncio
import json
import logging
import os
import shutil
import tempfile
import uuid
from pathlib import Path
from typing import Any, Dict, List, Optional, Union

from fastapi import FastAPI, File, Form, HTTPException, UploadFile, BackgroundTasks
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from pydantic import BaseModel, Field, HttpUrl
from pydantic_settings import BaseSettings
import httpx
import uvicorn

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# ============================================================
# Configuration
# ============================================================

class Settings(BaseSettings):
    # Service
    host: str = "0.0.0.0"
    port: int = 8001
    debug: bool = False
    
    # text-to-cad
    cad_binary: str = "cad"  # Assumes 'cad' is in PATH
    cad_models_dir: str = "/app/models"
    cad_temp_dir: str = "/tmp/text-to-cad"
    
    # File storage
    max_file_size: int = 50 * 1024 * 1024  # 50MB
    allowed_extensions: List[str] = [".step", ".stp", ".stl", ".3mf", ".glb", ".dxf", ".obj", ".kicad_pcb", ".kicad_sch"]
    
    # External services
    modelforge_api_url: str = "http://localhost:8787"
    
    class Config:
        env_file = ".env"
        env_file_encoding = "utf-8"


settings = Settings()

# ============================================================
# Pydantic Models
# ============================================================

class CADGenerateRequest(BaseModel):
    prompt: str = Field(..., min_length=3, max_length=5000, description="Natural language description of the part")
    output_format: str = Field(default="step", pattern="^(step|stl|3mf|glb|dxf)$")
    parameters: Optional[Dict[str, Any]] = Field(default=None, description="Optional parameter overrides")

class CADAnalyzeRequest(BaseModel):
    file_id: str = Field(..., description="Reference to uploaded file")
    checks: List[str] = Field(default=["machining", "printing", "molding", "bending"])

class CADExportRequest(BaseModel):
    file_id: str
    format: str = Field(..., pattern="^(step|stl|3mf|glb|dxf)$")

class DrawingRequest(BaseModel):
    file_id: str
    views: List[str] = Field(default=["front", "top", "right", "isometric"])
    format: str = Field(default="pdf", pattern="^(pdf|dxf)$")
    title_block: Optional[Dict[str, str]] = None

class FEARequest(BaseModel):
    file_id: str
    loads: List[Dict[str, Any]] = Field(..., description="Load specifications")
    constraints: List[Dict[str, Any]] = Field(..., description="Boundary constraints")
    material: str = Field(default="PLA", description="Material name")

class ImplicitRequest(BaseModel):
    expression: str = Field(..., description="SDF expression")
    bounds: List[float] = Field(default=[-10, -10, -10, 10, 10, 10])
    resolution: int = Field(default=100, ge=50, le=300)

class PCBRequest(BaseModel):
    netlist: Optional[str] = None
    schematic: Optional[str] = None
    board_outline: Optional[Dict[str, Any]] = None
    generate_fab: bool = True

class Print3DRequest(BaseModel):
    file_id: str
    printer: str = Field(default="bambu", pattern="^(bambu|prusa|creality|voron|generic)$")
    material: str = Field(default="PLA")
    layer_height: float = Field(default=0.2, ge=0.05, le=0.4)
    infill: int = Field(default=15, ge=0, le=100)
    supports: bool = True

class RenderRequest(BaseModel):
    file_id: str
    type: str = Field(default="hero", pattern="^(hero|turntable|film|draft)$")
    resolution: str = Field(default="1080p", pattern="^(720p|1080p|4k)$")
    background: str = Field(default="studio")

class SendCutSendRequest(BaseModel):
    file_id: str
    material: str
    thickness: float
    services: List[str] = Field(default=["laser_cutting"])

class FileUploadResponse(BaseModel):
    file_id: str
    filename: str
    size: int
    format: str

class CADResponse(BaseModel):
    success: bool
    file_id: Optional[str] = None
    download_url: Optional[str] = None
    preview_url: Optional[str] = None
    metadata: Optional[Dict[str, Any]] = None
    error: Optional[str] = None

class HealthResponse(BaseModel):
    status: str
    cad_available: bool
    version: str
    skills: List[str]

# ============================================================
# FastAPI App
# ============================================================

app = FastAPI(
    title="text-to-cad Service for ModelForge",
    description="REST API wrapper for text-to-cad CLI with all skills",
    version="1.0.0",
    docs_url="/docs",
    redoc_url="/redoc",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ============================================================
# Utility Functions
# ============================================================

async def run_cad_command(args: List[str], cwd: Optional[str] = None, timeout: int = 300) -> Dict[str, Any]:
    """Run cad CLI command asynchronously."""
    cmd = [settings.cad_binary] + args
    logger.info(f"Running: {' '.join(cmd)}")
    
    try:
        proc = await asyncio.create_subprocess_exec(
            *cmd,
            cwd=cwd or settings.cad_temp_dir,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
        )
        
        try:
            stdout, stderr = await asyncio.wait_for(proc.communicate(), timeout=timeout)
        except asyncio.TimeoutError:
            proc.kill()
            await proc.wait()
            raise HTTPException(status_code=504, detail=f"CAD command timed out after {timeout}s")
        
        result = {
            "returncode": proc.returncode,
            "stdout": stdout.decode("utf-8", errors="replace"),
            "stderr": stderr.decode("utf-8", errors="replace"),
        }
        
        if proc.returncode != 0:
            logger.error(f"CAD command failed: {result['stderr']}")
            raise HTTPException(status_code=500, detail=f"CAD error: {result['stderr']}")
        
        return result
    
    except FileNotFoundError:
        raise HTTPException(status_code=503, detail="CAD binary not found. Is text-to-cad installed?")


def get_file_path(file_id: str) -> Path:
    """Get file path from file_id."""
    # Check in models dir
    for ext in [".step", ".stp", ".stl", ".3mf", ".glb", ".dxf", ".obj", ".kicad_pcb", ".kicad_sch"]:
        path = Path(settings.cad_models_dir) / f"{file_id}{ext}"
        if path.exists():
            return path
    
    # Check temp dir
    for ext in [".step", ".stp", ".stl", ".3mf", ".glb", ".dxf", ".obj"]:
        path = Path(settings.cad_temp_dir) / f"{file_id}{ext}"
        if path.exists():
            return path
    
    raise HTTPException(status_code=404, detail=f"File not found: {file_id}")


def save_uploaded_file(file: UploadFile) -> str:
    """Save uploaded file and return file_id."""
    file_id = str(uuid.uuid4())
    ext = Path(file.filename).suffix.lower()
    
    if ext not in settings.allowed_extensions:
        raise HTTPException(status_code=400, detail=f"Unsupported file format: {ext}")
    
    file_path = Path(settings.cad_models_dir) / f"{file_id}{ext}"
    file_path.parent.mkdir(parents=True, exist_ok=True)
    
    with open(path, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)
    
    return file_id


# ============================================================
# Health Check
# ============================================================

@app.get("/health", response_model=HealthResponse)
async def health_check():
    """Health check endpoint."""
    cad_available = False
    version = "unknown"
    
    try:
        result = await run_cad_command(["--version"], timeout=10)
        cad_available = result["returncode"] == 0
        version = result["stdout"].strip()
    except:
        pass
    
    return HealthResponse(
        status="healthy" if cad_available else "degraded",
        cad_available=cad_available,
        version=version,
        skills=["cad", "engineering-drawing", "fea", "implicits", "pcb", "print3d", "render", "robot-simulation", "sendcutsend"],
    )


# ============================================================
# File Upload
# ============================================================

@app.post("/files/upload", response_model=FileUploadResponse)
async def upload_file(file: UploadFile = File(...)):
    """Upload a CAD file."""
    if file.size and file.size > settings.max_file_size:
        raise HTTPException(status_code=413, detail="File too large")
    
    file_id = save_uploaded_file(file)
    file_path = get_file_path(file_id)
    
    return FileUploadResponse(
        file_id=file_id,
        filename=file.filename,
        size=file_path.stat().st_size,
        format=path.suffix.lower(),
    )


@app.get("/files/{file_id}")
async def get_file(file_id: str, download: bool = False):
    """Get uploaded file."""
    file_path = get_file_path(file_id)
    return FileResponse(
        path=file_path,
        filename=file_path.name,
        media_type="application/octet-stream",
        content_disposition_type="attachment" if download else "inline",
    )


@app.delete("/files/{file_id}")
async def delete_file(file_id: str):
    """Delete uploaded file."""
    file_path = get_file_path(file_id)
    file_path.unlink(missing_ok=True)
    return {"success": True, "file_id": file_id}


# ============================================================
# CAD Skill - Core Generation
# ============================================================

@app.post("/cad/generate", response_model=CADResponse)
async def cad_generate(request: CADGenerateRequest):
    """Generate CAD from text prompt (cad skill)."""
    # Create temp file for output
    output_id = str(uuid.uuid4())
    output_file = Path(settings.cad_temp_dir) / f"{output_id}.{request.output_format}"
    output_file.parent.mkdir(parents=True, exist_ok=True)
    
    # Run cad generate
    args = [
        "generate",
        "--prompt", request.prompt,
        "--output", str(output_file),
        "--format", request.output_format,
    ]
    
    if request.parameters:
        # Write parameters to temp JSON
        params_file = Path(settings.cad_temp_dir) / f"{output_id}_params.json"
        with open(params_file, "w") as f:
            json.dump(request.parameters, f)
        args.extend(["--params", str(params_file)])
    
    result = await run_cad_command(args)
    
    # Move to models dir for persistence
    final_path = Path(settings.cad_models_dir) / f"{output_id}.{request.output_format}"
    final_path.parent.mkdir(parents=True, exist_ok=True)
    shutil.move(str(output_file), str(final_path))
    
    return CADResponse(
        success=True,
        file_id=output_id,
        download_url=f"/files/{output_id}",
        metadata={"format": request.output_format, "prompt": request.prompt},
    )


@app.post("/cad/analyze", response_model=CADResponse)
async def cad_analyze(request: CADAnalyzeRequest):
    """Analyze CAD for manufacturing (cad skill)."""
    file_path = get_file_path(request.file_id)
    
    args = [
        "analyze",
        "--file", str(file_path),
        "--checks", ",".join(request.checks),
    ]
    
    result = await run_cad_command(args)
    
    try:
        analysis = json.loads(result["stdout"])
    except:
        analysis = {"raw": result["stdout"]}
    
    return CADResponse(
        success=True,
        metadata={"analysis": analysis, "file_id": request.file_id},
    )


@app.post("/cad/export", response_model=CADResponse)
async def cad_export(request: CADExportRequest):
    """Export CAD to different format."""
    file_path = get_file_path(request.file_id)
    output_id = str(uuid.uuid4())
    output_file = Path(settings.cad_temp_dir) / f"{output_id}.{request.format}"
    
    args = [
        "convert",
        "--file", str(file_path),
        "--output", str(output_file),
        "--format", request.format,
    ]
    
    result = await run_cad_command(args)
    
    # Move to models dir
    final_path = Path(settings.cad_models_dir) / f"{output_id}.{request.format}"
    final_path.parent.mkdir(parents=True, exist_ok=True)
    shutil.move(str(output_file), str(final_path))
    
    return CADResponse(
        success=True,
        file_id=output_id,
        download_url=f"/files/{output_id}",
        metadata={"format": request.format, "source_file_id": request.file_id},
    )


# ============================================================
# Engineering Drawing Skill
# ============================================================

@app.post("/drawing/generate", response_model=CADResponse)
async def drawing_generate(request: DrawingRequest):
    """Generate engineering drawing PDF (engineering-drawing skill)."""
    file_path = get_file_path(request.file_id)
    output_id = str(uuid.uuid4())
    output_file = Path(settings.cad_temp_dir) / f"{output_id}.pdf"
    
    args = [
        "drawing",
        "--file", str(file_path),
        "--output", str(output_file),
        "--views", ",".join(request.views),
    ]
    
    if request.title_block:
        title_file = Path(settings.cad_temp_dir) / f"{output_id}_title.json"
        with open(title_file, "w") as f:
            json.dump(request.title_block, f)
        args.extend(["--title-block", str(title_file)])
    
    result = await run_cad_command(args)
    
    # Move to models dir
    final_path = Path(settings.cad_models_dir) / f"{output_id}.pdf"
    final_path.parent.mkdir(parents=True, exist_ok=True)
    shutil.move(str(output_file), str(final_path))
    
    return CADResponse(
        success=True,
        file_id=output_id,
        download_url=f"/files/{output_id}",
        metadata={"format": "pdf", "views": request.views},
    )


# ============================================================
# FEA Skill
# ============================================================

@app.post("/fea/analyze", response_model=CADResponse)
async def fea_analyze(request: FEARequest):
    """Run FEA stress analysis (fea skill)."""
    file_path = get_file_path(request.file_id)
    output_id = str(uuid.uuid4())
    output_file = Path(settings.cad_temp_dir) / f"{output_id}.json"
    
    # Write loads/constraints to temp files
    loads_file = Path(settings.cad_temp_dir) / f"{output_id}_loads.json"
    with open(loads_file, "w") as f:
        json.dump(request.loads, f)
    
    constraints_file = Path(settings.cad_temp_dir) / f"{output_id}_constraints.json"
    with open(constraints_file, "w") as f:
        json.dump(request.constraints, f)
    
    args = [
        "fea",
        "--file", str(file_path),
        "--loads", str(loads_file),
        "--constraints", str(constraints_file),
        "--material", request.material,
        "--output", str(output_file),
    ]
    
    result = await run_cad_command(args)
    
    try:
        analysis = json.loads(result["stdout"])
    except:
        analysis = {"raw": result["stdout"]}
    
    return CADResponse(
        success=True,
        file_id=output_id,
        download_url=f"/files/{output_id}",
        metadata={"analysis": analysis, "material": request.material},
    )


# ============================================================
# Implicits Skill
# ============================================================

@app.post("/implicit/generate", response_model=CADResponse)
async def implicit_generate(request: ImplicitRequest):
    """Generate implicit/SDF model (implicits skill)."""
    output_id = str(uuid.uuid4())
    output_file = Path(settings.cad_temp_dir) / f"{output_id}.stl"
    
    args = [
        "implicit",
        "--expression", request.expression,
        "--bounds", ",".join(map(str, request.bounds)),
        "--resolution", str(request.resolution),
        "--output", str(output_file),
    ]
    
    result = await run_cad_command(args)
    
    # Move to models dir
    final_path = Path(settings.cad_models_dir) / f"{output_id}.stl"
    final_path.parent.mkdir(parents=True, exist_ok=True)
    shutil.move(str(output_file), str(final_path))
    
    return CADResponse(
        success=True,
        file_id=output_id,
        download_url=f"/files/{output_id}",
        metadata={"type": "implicit", "expression": request.expression},
    )


# ============================================================
# PCB Skill
# ============================================================

@app.post("/pcb/generate", response_model=CADResponse)
async def pcb_generate(request: PCBRequest):
    """Generate PCB from netlist/schematic (pcb skill)."""
    output_id = str(uuid.uuid4())
    output_dir = Path(settings.cad_temp_dir) / output_id
    output_dir.mkdir(parents=True, exist_ok=True)
    
    args = [
        "pcb",
        "--output-dir", str(output_dir),
    ]
    
    if request.netlist:
        netlist_file = Path(settings.cad_temp_dir) / f"{output_id}_netlist.json"
        with open(netlist_file, "w") as f:
            json.dump(json.loads(request.netlist), f)
        args.extend(["--netlist", str(netlist_file)])
    
    if request.schematic:
        sch_file = Path(settings.cad_temp_dir) / f"{output_id}.kicad_sch"
        with open(sch_file, "w") as f:
            f.write(request.schematic)
        args.extend(["--schematic", str(sch_file)])
    
    if request.board_outline:
        outline_file = Path(settings.cad_temp_dir) / f"{output_id}_outline.json"
        with open(outline_file, "w") as f:
            json.dump(request.board_outline, f)
        args.extend(["--outline", str(outline_file)])
    
    if request.generate_fab:
        args.append("--generate-fab")
    
    result = await run_cad_command(args)
    
    # Zip the output directory
    import zipfile
    zip_path = Path(settings.cad_models_dir) / f"{output_id}.zip"
    with zipfile.ZipFile(zip_path, "w") as zf:
        for file in output_dir.rglob("*"):
            if file.is_file():
                zf.write(file, file.relative_to(output_dir))
    
    return CADResponse(
        success=True,
        file_id=output_id,
        download_url=f"/files/{output_id}",
        metadata={"type": "pcb", "files": [f.name for f in output_dir.iterdir()]},
    )


# ============================================================
# Print3D Skill
# ============================================================

@app.post("/print3d/slice", response_model=CADResponse)
async def print3d_slice(request: Print3DRequest):
    """Slice model for 3D printing (print3d skill)."""
    file_path = get_file_path(request.file_id)
    output_id = str(uuid.uuid4())
    output_file = Path(settings.cad_temp_dir) / f"{output_id}.gcode"
    
    args = [
        "print3d",
        "--file", str(file_path),
        "--printer", request.printer,
        "--material", request.material,
        "--layer-height", str(request.layer_height),
        "--infill", str(request.infill),
        "--output", str(output_file),
    ]
    
    if request.supports:
        args.append("--supports")
    
    result = await run_cad_command(args)
    
    # Move to models dir
    final_path = Path(settings.cad_models_dir) / f"{output_id}.gcode"
    final_path.parent.mkdir(parents=True, exist_ok=True)
    shutil.move(str(output_file), str(final_path))
    
    return CADResponse(
        success=True,
        file_id=output_id,
        download_url=f"/files/{output_id}",
        metadata={"format": "gcode", "printer": request.printer, "material": request.material},
    )


# ============================================================
# Render Skill
# ============================================================

@app.post("/render/generate", response_model=CADResponse)
async def render_generate(request: RenderRequest):
    """Render photorealistic images/videos (render skill)."""
    file_path = get_file_path(request.file_id)
    output_id = str(uuid.uuid4())
    
    ext_map = {"hero": "png", "turntable": "mp4", "film": "mp4", "draft": "png"}
    ext = ext_map.get(request.type, "png")
    output_file = Path(settings.cad_temp_dir) / f"{output_id}.{ext}"
    
    args = [
        "render",
        "--file", str(file_path),
        "--type", request.type,
        "--resolution", request.resolution,
        "--background", request.background,
        "--output", str(output_file),
    ]
    
    result = await run_cad_command(args)
    
    # Move to models dir
    final_path = Path(settings.cad_models_dir) / f"{output_id}.{ext}"
    final_path.parent.mkdir(parents=True, exist_ok=True)
    shutil.move(str(output_file), str(final_path))
    
    return CADResponse(
        success=True,
        file_id=output_id,
        download_url=f"/files/{output_id}",
        metadata={"type": "render", "render_type": request.type, "format": ext},
    )


# ============================================================
# Robot Simulation Skill
# ============================================================

@app.post("/robot/generate", response_model=CADResponse)
async def robot_generate(
    file_id: str = Form(...),
    format: str = Form(default="urdf", pattern="^(urdf|srdf|mjcf)$"),
    joints: Optional[str] = Form(None),
):
    """Generate robot description (robot-simulation skill)."""
    file_path = get_file_path(file_id)
    output_id = str(uuid.uuid4())
    output_file = Path(settings.cad_temp_dir) / f"{output_id}.{format}"
    
    args = [
        "robot",
        "--file", str(file_path),
        "--format", format,
        "--output", str(output_file),
    ]
    
    if joints:
        joints_file = Path(settings.cad_temp_dir) / f"{output_id}_joints.json"
        with open(joints_file, "w") as f:
            f.write(joints)
        args.extend(["--joints", str(joints_file)])
    
    result = await run_cad_command(args)
    
    # Move to models dir
    final_path = Path(settings.cad_models_dir) / f"{output_id}.{format}"
    final_path.parent.mkdir(parents=True, exist_ok=True)
    shutil.move(str(output_file), str(final_path))
    
    return CADResponse(
        success=True,
        file_id=output_id,
        download_url=f"/files/{output_id}",
        metadata={"format": format, "source_file_id": file_id},
    )


# ============================================================
# SendCutSend Skill
# ============================================================

@app.post("/sendcutsend/check", response_model=CADResponse)
async def sendcutsend_check(request: SendCutSendRequest):
    """Check file against SendCutSend specs (sendcutsend skill)."""
    file_path = get_file_path(request.file_id)
    
    args = [
        "sendcutsend",
        "--file", str(file_path),
        "--material", request.material,
        "--thickness", str(request.thickness),
        "--services", ",".join(request.services),
    ]
    
    result = await run_cad_command(args)
    
    try:
        check_result = json.loads(result["stdout"])
    except:
        check_result = {"raw": result["stdout"]}
    
    return CADResponse(
        success=True,
        metadata={"check": check_result, "file_id": request.file_id},
    )


# ============================================================
# ModelForge Integration Endpoints
# ============================================================

@app.post("/modelforge/generate", response_model=CADResponse)
async def modelforge_generate(
    prompt: str = Form(...),
    current_code: Optional[str] = Form(None),
    use_text_to_cad: bool = Form(default=False),
):
    """ModelForge-compatible generation endpoint."""
    if use_text_to_cad:
        # Use text-to-cad for generation
        return await cad_generate(CADGenerateRequest(
            prompt=prompt,
            output_format="step",
        ))
    else:
        # Forward to ModelForge API
        async with httpx.AsyncClient() as client:
            response = await client.post(
                f"{settings.modelforge_api_url}/api/ai/generate",
                json={"prompt": prompt, "currentCode": current_code},
                timeout=120.0,
            )
            if response.status_code != 200:
                raise HTTPException(status_code=response.status_code, detail=response.text)
            return response.json()
    # This endpoint is handled by the if/else above


# ============================================================
# Startup/Shutdown
# ============================================================

@app.on_event("startup")
async def startup_event():
    """Initialize service on startup."""
    # Create directories
    Path(settings.cad_models_dir).mkdir(parents=True, exist_ok=True)
    Path(settings.cad_temp_dir).mkdir(parents=True, exist_ok=True)
    
    # Check cad binary
    try:
        result = await run_cad_command(["--version"], timeout=10)
        logger.info(f"CAD binary version: {result['stdout'].strip()}")
    except Exception as e:
        logger.warning(f"CAD binary not available: {e}")


@app.on_event("shutdown")
async def shutdown_event():
    """Cleanup on shutdown."""
    # Clean temp directory
    temp_dir = Path(settings.cad_temp_dir)
    if temp_dir.exists():
        shutil.rmtree(temp_dir, ignore_errors=True)


# ============================================================
# Main Entry Point
# ============================================================

if __name__ == "__main__":
    uvicorn.run(
        "main:app",
        host=settings.host,
        port=settings.port,
        reload=settings.debug,
        log_level="info" if not settings.debug else "debug",
    )
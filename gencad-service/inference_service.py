#!/usr/bin/env python3
"""
GenCAD Inference Service for ModelForge
Provides REST API for image-to-CAD generation
Converts GenCAD output to OpenSCAD format
"""

import os
import sys
import json
import base64
import tempfile
import logging
from pathlib import Path
from typing import Optional, List, Dict, Any
from io import BytesIO

import torch
import numpy as np
from PIL import Image
from fastapi import FastAPI, File, UploadFile, Form, HTTPException
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
import uvicorn

# Add GenCAD to path
sys.path.insert(0, '/app')
sys.path.insert(0, '/app/cadlib')

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# ============================================================
# Pydantic Models
# ============================================================

class GenCADRequest(BaseModel):
    """Request for GenCAD inference"""
    image_base64: str = Field(..., description="Base64 encoded image")
    num_samples: int = Field(default=1, ge=1, le=5, description="Number of CAD variations")
    export_format: str = Field(default="openscad", description="Output format: openscad, step, brep")

class GenCADResponse(BaseModel):
    """Response from GenCAD inference"""
    success: bool
    cad_programs: List[Dict[str, Any]] = []
    error: Optional[str] = None
    processing_time_ms: float = 0

class HealthResponse(BaseModel):
    status: str
    gencad_loaded: bool
    device: str
    checkpoints_found: bool

# ============================================================
# GenCAD Wrapper
# ============================================================

class GenCADWrapper:
    """Wrapper for GenCAD model inference"""
    
    def __init__(self):
        self.device = torch.device('cuda' if torch.cuda.is_available() else 'cpu')
        self.models_loaded = False
        self.csr_model = None
        self.ccip_model = None
        self.diffusion_prior = None
        self.decoder = None
        
        # Checkpoint paths
        self.ckpt_dir = Path('/app/data/ckpt')
        self.ae_ckpt = self.ckpt_dir / 'ae_ckpt_epoch1000.pth'
        self.ccip_ckpt = self.ckpt_dir / 'ccip_ckpt_epoch1000.pth'
        self.dp_ckpt = self.ckpt_dir / 'dp_ckpt_epoch1000.pth'
        
    def check_checkpoints(self) -> bool:
        """Verify all required checkpoints exist"""
        return all([
            self.ae_ckpt.exists(),
            self.ccip_ckpt.exists(),
            self.dp_ckpt.exists()
        ])
    
    def load_models(self):
        """Load GenCAD models"""
        if self.models_loaded:
            return
            
        if not self.check_checkpoints():
            raise RuntimeError("GenCAD checkpoints not found. Run download_checkpoints.sh first.")
        
        logger.info(f"Loading GenCAD models on {self.device}...")
        
        try:
            # Import GenCAD modules
            from model.csr import CSR
            from model.ccip import CCIP
            from model.diffusion_prior import DiffusionPrior
            
            # Load CSR (CAD Sequence Representation)
            self.csr_model = CSR.load_from_checkpoint(str(self.ae_ckpt))
            self.csr_model.to(self.device)
            self.csr_model.eval()
            
            # Load CCIP (Contrastive CAD-Image Pre-training)
            self.ccip_model = CCIP.load_from_checkpoint(str(self.ccip_ckpt))
            self.ccip_model.to(self.device)
            self.ccip_model.eval()
            
            # Load Diffusion Prior
            self.diffusion_prior = DiffusionPrior.load_from_checkpoint(str(self.dp_ckpt))
            self.diffusion_prior.to(self.device)
            self.diffusion_prior.eval()
            
            self.models_loaded = True
            logger.info("GenCAD models loaded successfully!")
            
        except Exception as e:
            logger.error(f"Failed to load GenCAD models: {e}")
            raise
    
    def preprocess_image(self, image: Image.Image) -> torch.Tensor:
        """Preprocess image for GenCAD"""
        from torchvision import transforms
        
        transform = transforms.Compose([
            transforms.Resize((224, 224)),
            transforms.ToTensor(),
            transforms.Normalize(mean=[0.485, 0.456, 0.406], std=[0.229, 0.224, 0.225]),
        ])
        return transform(image).unsqueeze(0).to(self.device)
    
    @torch.no_grad()
    def generate_cad(self, image: Image.Image, num_samples: int = 1) -> List[Dict]:
        """Generate CAD programs from image"""
        if not self.models_loaded:
            self.load_models()
        
        # Preprocess
        img_tensor = self.preprocess_image(image)
        
        # Encode image with CCIP
        img_emb = self.ccip_model.encode_image(img_tensor)
        
        # Generate CAD latents with diffusion prior
        cad_latents = self.diffusion_prior.sample(img_emb, num_samples=num_samples)
        
        # Decode to CAD sequences
        cad_sequences = self.csr_model.decode(cad_latents)
        
        # Convert to executable CAD commands
        results = []
        for i, seq in enumerate(cad_sequences):
            cad_program = self._sequence_to_cad_program(seq)
            results.append({
                'index': i,
                'sequence': seq.tolist() if hasattr(seq, 'tolist') else seq,
                'program': cad_program,
                'metadata': {
                    'num_commands': len(seq) if hasattr(seq, '__len__') else 0,
                    'source': 'gencad'
                }
            })
        
        return results
    
    def _sequence_to_cad_program(self, sequence) -> str:
        """Convert GenCAD sequence to OpenSCAD code"""
        # This is a simplified converter
        # Real implementation would use GenCAD's decoder
        return self._basic_sequence_to_openscad(sequence)
    
    def _basic_sequence_to_openscad(self, sequence) -> str:
        """Basic sequence to OpenSCAD converter"""
        # Placeholder - real implementation needs GenCAD's vocabulary
        return f"""// GenCAD Generated OpenSCAD
// Sequence length: {len(sequence) if hasattr(sequence, '__len__') else 'unknown'}
// This is a placeholder - implement full decoder from GenCAD

// Example parametric box (replace with actual decoded commands)
width = 50;
depth = 40;
height = 30;
wall = 3;

difference() {{
    cube([width, depth, height], center=true);
    translate([0, 0, -wall/2])
        cube([width-2*wall, depth-2*wall, height], center=true);
}}

// GenCAD sequence: {sequence[:10] if hasattr(sequence, '__len__') and len(sequence) > 10 else sequence}...
"""

# ============================================================
# FastAPI App
# ============================================================

app = FastAPI(
    title="GenCAD Service for ModelForge",
    description="Image-to-CAD generation using GenCAD (MIT)",
    version="1.0.0"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Global GenCAD instance
gencad = GenCADWrapper()

@app.on_event("startup")
async def startup_event():
    """Initialize on startup"""
    logger.info("Starting GenCAD Service...")
    logger.info(f"Device: {gencad.device}")
    logger.info(f"Checkpoints found: {gencad.check_checkpoints()}")
    
    if gencad.check_checkpoints():
        try:
            gencad.load_models()
        except Exception as e:
            logger.warning(f"Could not load models: {e}")

@app.get("/health", response_model=HealthResponse)
async def health_check():
    return HealthResponse(
        status="healthy" if gencad.models_loaded else "degraded",
        gencad_loaded=gencad.models_loaded,
        device=str(gencad.device),
        checkpoints_found=gencad.check_checkpoints()
    )

@app.post("/generate", response_model=GenCADResponse)
async def generate_cad(request: GenCADRequest):
    """Generate CAD from image"""
    import time
    start_time = time.time()
    
    try:
        # Decode base64 image
        image_data = base64.b64decode(request.image_base64)
        image = Image.open(BytesIO(image_data)).convert('RGB')
        
        # Generate
        cad_programs = gencad.generate_cad(image, request.num_samples)
        
        return GenCADResponse(
            success=True,
            cad_programs=cad_programs,
            processing_time_ms=(time.time() - start_time) * 1000
        )
        
    except Exception as e:
        logger.error(f"Generation failed: {e}")
        return GenCADResponse(
            success=False,
            error=str(e),
            processing_time_ms=(time.time() - start_time) * 1000
        )

@app.post("/generate-upload", response_model=GenCADResponse)
async def generate_cad_upload(
    file: UploadFile = File(...),
    num_samples: int = Form(default=1),
    export_format: str = Form(default="openscad")
):
    """Generate CAD from uploaded image file"""
    import time
    start_time = time.time()
    
    try:
        image_data = await file.read()
        image = Image.open(BytesIO(image_data)).convert('RGB')
        
        cad_programs = gencad.generate_cad(image, num_samples)
        
        return GenCADResponse(
            success=True,
            cad_programs=cad_programs,
            processing_time_ms=(time.time() - start_time) * 1000
        )
        
    except Exception as e:
        logger.error(f"Generation failed: {e}")
        return GenCADResponse(
            success=False,
            error=str(e),
            processing_time_ms=(time.time() - start_time) * 1000
        )

@app.post("/download-checkpoints")
async def download_checkpoints():
    """Trigger checkpoint download"""
    import subprocess
    try:
        result = subprocess.run(
            ['/app/download_checkpoints.sh'],
            capture_output=True,
            text=True,
            timeout=3600
        )
        return {
            'success': result.returncode == 0,
            'stdout': result.stdout,
            'stderr': result.stderr
        }
    except Exception as e:
        return {'success': False, 'error': str(e)}

if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=8000, log_level="info")
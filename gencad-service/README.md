# GenCAD Service for ModelForge

This is a microservice wrapper around [GenCAD](https://github.com/ferdous-alam/GenCAD) (MIT) that provides a REST API for image-to-CAD generation.

## Overview

GenCAD is an image-conditional CAD generation model from MIT that generates **parametric CAD command sequences** (not just meshes). It uses:
- Transformer-based contrastive representation learning
- Diffusion priors for CAD latent generation
- Outputs full CAD programs with parameter history

## Architecture

```
ModelForge (TypeScript)          GenCAD Service (Python)
┌─────────────────┐              ┌──────────────────────┐
│ User uploads    │              │                      │
│ image           │              │  ┌──────────────┐   │
└────────┬────────┘              │  │ GenCAD Model │   │
         │                       │  │ (PyTorch)    │   │
         ▼                       │  └──────┬───────┘   │
┌─────────────────┐              │         │           │
│ POST /api/ai/   │              │  ┌──────▼───────┐   │
│ gencad/generate │◄────────────►│  │ FastAPI      │   │
└─────────────────┘   REST API   │  │ :8000        │   │
         │                       │  └──────────────┘   │
         ▼                       └──────────────────────┘
┌─────────────────┐
│ Returns OpenSCAD│
│ with parameters │
└─────────────────┘
```

## Requirements

### Hardware
- **GPU with 8GB+ VRAM** (required for reasonable inference speed)
- **16GB+ RAM**
- **20GB+ disk space** (for checkpoints + Docker)

### Software
- Docker with NVIDIA Container Toolkit
- NVIDIA Driver 525+
- CUDA 12.1+

## Quick Start

### 1. Build the service
```bash
cd gencad-service
docker build -t gencad:latest .
```

### 2. Download checkpoints (first run only)
```bash
# Run the download script inside container
docker run --rm -it --gpus all \
  -v $(pwd)/data:/app/data \
  gencad:latest /app/download_checkpoints.sh
```

This downloads ~7GB from Google Drive to `./data/ckpt/`.

### 3. Run the service
```bash
docker run -d --gpus all \
  -p 8000:8000 \
  -v $(pwd)/data:/app/data \
  -v $(pwd)/results:/app/results \
  --name gencad \
  gencad:latest
```

### 4. Verify
```bash
curl http://localhost:8000/health
# Should return: {"status":"healthy","gencad_loaded":true,...}
```

## Integration with ModelForge

### Using Docker Compose (recommended)
```bash
# From ModelForge root
docker-compose up -d
```

This starts both ModelForge (port 8787/5180) and GenCAD (port 8000).

### Manual configuration
Add to `.env`:
```env
GENCAD_URL=http://localhost:8000
```

Then restart ModelForge API:
```bash
npm run dev:api
```

## API Endpoints

### POST /generate
Generate CAD from base64 image.

**Request:**
```json
{
  "image_base64": "iVBORw0KGgoAAAANSUhEUgAA...",
  "num_samples": 1,
  "export_format": "openscad"
}
```

**Response:**
```json
{
  "success": true,
  "cad_programs": [{
    "index": 0,
    "program": "// OpenSCAD code...",
    "sequence": [...],
    "metadata": {...}
  }],
  "processing_time_ms": 45000
}
```

### POST /generate-upload
Generate CAD from multipart file upload.

### GET /health
Health check endpoint.

### POST /download-checkpoints
Trigger checkpoint download.

## ModelForge Integration

The ModelForge backend (`/api/ai/gencad/generate`) automatically:
1. Receives image from frontend
2. Calls GenCAD service
3. Converts GenCAD output to OpenSCAD
4. Returns standard `{name, summary, code, notes}` format

Frontend can use the new "GenCAD" option in image-to-CAD dialog.

## Checkpoints

Required files in `/app/data/ckpt/`:
- `ae_ckpt_epoch1000.pth` - Autoencoder (CSR)
- `ccip_ckpt_epoch1000.pth` - Contrastive CAD-Image Pre-training
- `dp_ckpt_epoch1000.pth` - Diffusion Prior

Download from: https://drive.google.com/drive/folders/1Ej7wdtlqT5P-SoUf3gsZXD8b78XqhiI5

## Output Formats

| Format | Description |
|--------|-------------|
| `openscad` | Parametric OpenSCAD code (default) |
| `step` | STEP file (via PythonOCC) |
| `brep` | B-rep data (raw) |

## Troubleshooting

### "Checkpoints not found"
Run the download script or manually place checkpoints in `data/ckpt/`.

### "CUDA out of memory"
Reduce batch size or use smaller model. GenCAD needs ~6GB VRAM minimum.

### "PythonOCC import error"
Ensure `pythonocc-core==7.9.0` is installed. On Linux, may need:
```bash
apt-get install -y liboce-foundation-dev liboce-modeling-dev liboce-ocaf-dev
```

### Service unhealthy
Check logs: `docker logs gencad`
Common issues: missing checkpoints, GPU not accessible, OOM.

## Performance

| Hardware | Inference Time |
|----------|---------------|
| RTX 3090 (24GB) | ~30-60s |
| RTX 4090 (24GB) | ~20-40s |
| A100 (40GB) | ~15-30s |
| CPU only | ~10-20 min |

## License

GenCAD is Apache 2.0 licensed (MIT). This wrapper is part of ModelForge.

## References

- Paper: [arXiv:2409.16294](https://arxiv.org/abs/2409.16294)
- GitHub: [ferdous-alam/GenCAD](https://github.com/ferdous-alam/GenCAD)
- Demo: [gencad.github.io](https://gencad.github.io/)
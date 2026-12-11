#!/bin/bash
# GenCAD Service Startup Script
# Handles checkpoint download and service startup

set -e

echo "========================================="
echo "GenCAD Service for ModelForge"
echo "========================================="

# Check for GPU
if command -v nvidia-smi &> /dev/null; then
    echo "GPU detected:"
    nvidia-smi --query-gpu=name,memory.total --format=csv,noheader
else
    echo "WARNING: No GPU detected. GenCAD will run on CPU (very slow)."
fi

# Check checkpoints
CKPT_DIR="/app/data/ckpt"
REQUIRED=(
    "ae_ckpt_epoch1000.pth"
    "ccip_ckpt_epoch1000.pth"
    "dp_ckpt_epoch1000.pth"
)

MISSING=0
for file in "${REQUIRED[@]}"; do
    if [ ! -f "$CKPT_DIR/$file" ]; then
        echo "Missing checkpoint: $file"
        MISSING=1
    fi
done

if [ $MISSING -eq 1 ]; then
    echo ""
    echo "Some checkpoints are missing."
    echo "Attempting to download from Google Drive..."
    echo ""
    
    if [ -f "/app/download_checkpoints.sh" ]; then
        /app/download_checkpoints.sh
    else
        echo "Download script not found. Please download manually."
        echo "Checkpoints should go to: $CKPT_DIR/"
        echo "Google Drive folder: https://drive.google.com/drive/folders/1Ej7wdtlqT5P-SoUf3gsZXD8b78XqhiI5"
    fi
    
    # Verify again
    ALL_GOOD=1
    for file in "${REQUIRED[@]}"; do
        if [ ! -f "$CKPT_DIR/$file" ]; then
            echo "ERROR: Still missing: $file"
            ALL_GOOD=0
        fi
    done
    
    if [ $ALL_GOOD -eq 0 ]; then
        echo ""
        echo "WARNING: Checkpoints incomplete. Service may fail."
        echo "You can still start the service for health checks."
    fi
fi

echo ""
echo "Starting GenCAD inference service on port 8000..."
echo "========================================="

# Start the service
exec python /app/inference_service.py
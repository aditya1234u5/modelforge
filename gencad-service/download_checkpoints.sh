#!/bin/bash
# Download GenCAD checkpoints and dataset
# Run this inside the container after startup

set -e

echo "=== GenCAD Checkpoint Downloader ==="
echo "This will download ~7GB of model checkpoints"
echo ""

# Check if gdown is available
if ! command -v gdown &> /dev/null; then
    pip install gdown
fi

# Checkpoint URLs (from GenCAD Google Drive)
# These are the folder IDs from the GenCAD repo
CAD_CKPT_FOLDER="1Ej7wdtlqT5P-SoUf3gsZXD8b78XqhiI5"
DATA_FOLDER="1M0dPr5kILGY9HTRCHox1vLLDhhxJWl_C"

echo "Downloading CAD checkpoints..."
gdown --folder "$CAD_CKPT_FOLDER" -O /app/data/ckpt --remaining-ok

echo "Downloading dataset (optional, for training)..."
gdown --folder "$DATA_FOLDER" -O /app/data --remaining-ok

# Verify key files exist
echo ""
echo "Verifying checkpoints..."
REQUIRED_FILES=(
    "/app/data/ckpt/ae_ckpt_epoch1000.pth"
    "/app/data/ckpt/ccip_ckpt_epoch1000.pth"
    "/app/data/ckpt/dp_ckpt_epoch1000.pth"
)

for file in "${REQUIRED_FILES[@]}"; do
    if [ -f "$file" ]; then
        echo "✓ Found: $file"
    else
        echo "✗ Missing: $file"
        echo "  You may need to download manually from Google Drive"
    fi
done

echo ""
echo "=== Download complete ==="
echo "Checkpoints location: /app/data/ckpt/"
echo "To run inference: python inference_service.py"
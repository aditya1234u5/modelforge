# GenCAD Microservice for ModelForge
# Based on https://github.com/ferdous-alam/GenCAD
# Requires: GPU, 7GB+ checkpoints, PythonOCC

FROM nvidia/cuda:12.1-devel-ubuntu22.04

ENV DEBIAN_FRONTEND=noninteractive
ENV PYTHONUNBUFFERED=1

# Install system dependencies
RUN apt-get update && apt-get install -y --no-install-recommends \
    python3.10 \
    python3.10-dev \
    python3.10-venv \
    git \
    wget \
    curl \
    libgl1-mesa-glx \
    libglib2.0-0 \
    libsm6 \
    libxext6 \
    libxrender-dev \
    libgomp1 \
    && rm -rf /var/lib/apt/lists/*

# Create virtual environment
RUN python3.10 -m venv /opt/venv
ENV PATH="/opt/venv/bin:$PATH"

# Upgrade pip
RUN pip install --no-cache-dir --upgrade pip setuptools wheel

# Install PythonOCC first (from conda-forge via pip)
RUN pip install --no-cache-dir pythonocc-core==7.9.0

# Install PyTorch with CUDA support
RUN pip install --no-cache-dir torch torchvision torchaudio --index-url https://download.pytorch.org/whl/cu121

# Install GenCAD requirements
COPY requirements.txt /tmp/requirements.txt
RUN pip install --no-cache-dir -r /tmp/requirements.txt

# Clone GenCAD repo
WORKDIR /app
RUN git clone https://github.com/ferdous-alam/GenCAD.git .

# Create directories for checkpoints and data
RUN mkdir -p /app/data/ckpt /app/data/images /app/data/embeddings /app/results

# Download checkpoints script (to be run at runtime)
COPY download_checkpoints.sh /app/download_checkpoints.sh
RUN chmod +x /app/download_checkpoints.sh

# Copy startup script
COPY start.sh /app/start.sh
RUN chmod +x /app/start.sh

# Copy inference service
COPY inference_service.py /app/inference_service.py
COPY cad_converter.py /app/cad_converter.py

# Expose port
EXPOSE 8000

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=60s --retries=3 \
    CMD curl -f http://localhost:8000/health || exit 1

# Entry point
CMD ["/app/start.sh"]
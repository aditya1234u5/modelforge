# text-to-cad Service Dockerfile
# Multi-stage build for production

# ---- Base Stage ----
FROM nvidia/cuda:12.1-devel-ubuntu22.04 AS base

ENV DEBIAN_FRONTEND=noninteractive
ENV PYTHONUNBUFFERED=1
ENV PIP_NO_CACHE_DIR=1

# Install system dependencies
RUN apt-get update && apt-get install -y --no-install-recommends \
    python3.11 \
    python3.11-dev \
    python3.11-venv \
    python3-pip \
    git \
    wget \
    curl \
    ca-certificates \
    build-essential \
    cmake \
    libgl1-mesa-glx \
    libglib2.0-0 \
    libsm6 \
    libxext6 \
    libxrender-dev \
    libgomp1 \
    libglu1-mesa \
    freeglut3-dev \
    libxi-dev \
    libxmu-dev \
    libgl2ps-dev \
    libfreeimage-dev \
    libtbb-dev \
    && rm -rf /var/lib/apt/lists/*

# Create virtual environment
RUN python3.11 -m venv /opt/venv
ENV PATH="/opt/venv/bin:$PATH"

# Upgrade pip
RUN pip install --no-cache-dir --upgrade pip setuptools wheel

# ---- Builder Stage ----
FROM base AS builder

# Install Python dependencies
COPY requirements.txt /tmp/requirements.txt
RUN pip install --no-cache-dir -r /tmp/requirements.txt

# Install text-to-cad from GitHub
RUN pip install --no-cache-dir git+https://github.com/earthtojake/text-to-cad.git@main

# Verify installation
RUN cad --version

# ---- Runtime Stage ----
FROM base AS runtime

# Copy virtual environment from builder
COPY --from=builder /opt/venv /opt/venv
ENV PATH="/opt/venv/bin:$PATH"

# Create non-root user
RUN useradd -m -u 1000 -s /bin/bash appuser

# Create directories
RUN mkdir -p /app/models /tmp/text-to-cad && \
    chown -R appuser:appuser /app /tmp/text-to-cad

# Copy application
WORKDIR /app
COPY --chown=appuser:appuser main.py .

# Switch to non-root user
USER appuser

# Expose port
EXPOSE 8001

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=60s --retries=3 \
    CMD curl -f http://localhost:8001/health || exit 1

# Entry point
CMD ["python", "main.py"]
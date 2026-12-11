# ModelForge Dockerfile
# Multi-stage build for production

# ---- Build Stage ----
FROM node:20-alpine AS builder

WORKDIR /app

# Copy package files
COPY package*.json ./
COPY tsconfig*.json ./
COPY vite.config.ts ./
COPY tailwind.config.js ./
COPY postcss.config.js ./

# Install dependencies
RUN npm ci

# Copy source
COPY src ./src
COPY server ./server
COPY supabase ./supabase
COPY scripts ./scripts
COPY public ./public
COPY index.html ./

# Build
RUN npm run build

# ---- Production Stage ----
FROM node:20-alpine AS runner

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=8787

# Copy built files
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/package.json ./
COPY --from=builder /app/public ./public
COPY --from=builder /app/server ./server

# Create data directory
RUN mkdir -p /app/data

# Expose ports
EXPOSE 8787
EXPOSE 5180

# Start
CMD ["node", "server/index.ts"]
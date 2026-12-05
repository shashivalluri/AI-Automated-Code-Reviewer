# Multi-stage Dockerfile
# Stage 1: Build React client (Node.js)
# Stage 2: Run Python Flask backend (Python 3.12)

# ── Stage 1: Build React client ───────────────────────────────────────────────
FROM node:22-alpine AS client-build
WORKDIR /app
COPY client/package*.json ./client/
RUN npm ci --prefix client
COPY client ./client
RUN npm run build --prefix client

# ── Stage 2: Production runner ────────────────────────────────────────────────
FROM python:3.12-slim AS runner
WORKDIR /app

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    NODE_ENV=production

# Install Python dependencies
COPY server/requirements.txt ./server/requirements.txt
RUN pip install --no-cache-dir -r server/requirements.txt

# Copy Python server source
COPY server ./server

# Copy built React client
COPY --from=client-build /app/client/dist ./client/dist

WORKDIR /app/server
EXPOSE 10000

CMD ["sh", "-c", "exec gunicorn --bind 0.0.0.0:${PORT:-5000} --workers 2 --timeout 130 app:app"]

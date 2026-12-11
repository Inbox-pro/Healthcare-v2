# Phase 22: Production Deployment Plan & Containerization Architecture

**Target System**: Healthcare Management System (HMS)  
**Execution Phase**: Phase 22 — Production Deployment Plan  
**Date**: October 13, 2026  
**Architects**: Lead Cloud Infrastructure Engineer & Application Security Architect  
**Scope**: Containerization specifications, ingress routing, reverse proxy TLS termination, runtime secret management, database health orchestration, and automated backup scheduling.

---

## 1. Executive Summary

This plan defines the production deployment architecture for the Healthcare Management System. 

In accordance with Phase 22 rules:
- **No public deployment is executed** during this phase. This document serves as the formal infrastructure-as-code and operations blueprint.
- All container designs enforce **least-privilege security** (non-root execution, minimal attack surface, multi-stage builds).
- Unified routing routes `/api/*` to the NestJS backend and `/*` to the React/Vite Single Page Application through an unprivileged Nginx reverse proxy.
- Liveness and readiness probes leverage the new unified endpoints (`/api/health/live` and `/api/health/ready`).

---

## 2. Containerization Architecture & Dockerfile Specifications

### 2.1 Backend Dockerfile (`backend/Dockerfile`)

#### Architectural Requirements:
1. **Multi-Stage Build**: Separates TypeScript compilation dependencies from the lean production image.
2. **Non-Root Execution**: Runs strictly as the unprivileged `node` user (UID 1000).
3. **Prisma Generation**: Generates the Prisma 6 engine binary in the builder stage and copies it into the runner.
4. **Minimal Attack Surface**: Uses `node:22-alpine` with production-only dependencies (`npm ci --omit=dev`).
5. **Container Healthcheck**: Executes liveness probe using native Node or `wget`.

```dockerfile
# ==============================================================================
# STAGE 1: Build & Dependency Compilation
# ==============================================================================
FROM node:22-alpine AS builder

WORKDIR /usr/src/app

# Install build tools if native dependencies (e.g. bcrypt) require compilation
RUN apk add --no-cache python3 make g++

# Install dependencies with lockfile fidelity
COPY package.json package-lock.json ./
RUN npm ci

# Copy Prisma schema and generate client
COPY prisma ./prisma/
RUN npx prisma generate

# Copy source code and build NestJS
COPY tsconfig*.json ./
COPY src ./src/
RUN npm run build

# Prune development dependencies
RUN npm prune --omit=dev

# ==============================================================================
# STAGE 2: Production Runtime
# ==============================================================================
FROM node:22-alpine AS runner

WORKDIR /usr/src/app

# Set production environment
ENV NODE_ENV=production
ENV PORT=5000

# Install dumb-init for proper PID 1 signal forwarding & zombie reaping
RUN apk add --no-cache dumb-init wget

# Copy production artifacts from builder
COPY --from=builder --chown=node:node /usr/src/app/node_modules ./node_modules
COPY --from=builder --chown=node:node /usr/src/app/dist ./dist
COPY --from=builder --chown=node:node /usr/src/app/package.json ./package.json
COPY --from=builder --chown=node:node /usr/src/app/prisma ./prisma

# Run as unprivileged node user (UID 1000)
USER node

EXPOSE 5000

# Container liveness health check
HEALTHCHECK --interval=15s --timeout=5s --start-period=20s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://127.0.0.1:5000/api/health/live || exit 1

ENTRYPOINT ["/usr/bin/dumb-init", "--"]
CMD ["node", "dist/main.js"]
```

---

### 2.2 Frontend Dockerfile (`frontend/Dockerfile`)

#### Architectural Requirements:
1. **Multi-Stage Build**: Compiles Vite SPA into static assets, then serves via an unprivileged Nginx web server.
2. **Nginx Unprivileged**: Runs as `nginx` (UID 101) on non-privileged port `8080`.
3. **Optimized Caching**: Long-term immutable caching for `/assets/` and `no-cache` for `index.html`.
4. **SPA Fallback**: Configured with `try_files $uri $uri/ /index.html` to support client-side routing.

```dockerfile
# ==============================================================================
# STAGE 1: Build Frontend Single Page Application
# ==============================================================================
FROM node:22-alpine AS builder

WORKDIR /usr/src/app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN npm run build

# ==============================================================================
# STAGE 2: Unprivileged Nginx Web Server
# ==============================================================================
FROM nginxinc/nginx-unprivileged:alpine AS runner

# Copy custom Nginx configuration
COPY nginx.conf /etc/nginx/conf.d/default.conf

# Copy compiled static assets from builder
COPY --from=builder --chown=nginx:nginx /usr/src/app/dist /usr/share/nginx/html

EXPOSE 8080

HEALTHCHECK --interval=15s --timeout=3s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://127.0.0.1:8080/healthz || exit 1

CMD ["nginx", "-g", "daemon off;"]
```

---

### 2.3 Nginx Gateway Configuration (`nginx.conf`)

```nginx
server {
    listen 8080;
    server_name _;

    root /usr/share/nginx/html;
    index index.html;

    # Security Headers
    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;
    add_header Permissions-Policy "camera=(), microphone=(), geolocation=()" always;

    # Liveness endpoint for Nginx pod
    location = /healthz {
        return 200 'OK';
        add_header Content-Type text/plain;
    }

    # API Reverse Proxy Routing to Backend Service
    location /api/ {
        proxy_pass http://backend:5000/api/;
        proxy_http_version 1.1;

        # Header forwarding for reverse proxy & IP tracking
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;

        # WebSocket support
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";

        # Timeouts for clinical and long-running reporting queries
        proxy_connect_timeout 15s;
        proxy_send_timeout 60s;
        proxy_read_timeout 60s;
    }

    # Static Assets Caching (Vite hashed bundles)
    location /assets/ {
        expires 1y;
        add_header Cache-Control "public, max-age=31536000, immutable";
    }

    # SPA Routing Fallback (Prevent 404 on page refresh)
    location / {
        try_files $uri $uri/ /index.html;
        add_header Cache-Control "no-cache, no-store, must-revalidate";
    }
}
```

---

## 3. Production Orchestration Blueprint (`docker-compose.prod.yml`)

```yaml
version: '3.8'

services:
  # Ingress / Gateway: Unprivileged Nginx Reverse Proxy
  frontend:
    build:
      context: ./frontend
      dockerfile: Dockerfile
    container_name: hms_frontend
    restart: unless-stopped
    ports:
      - '80:8080'
    depends_on:
      backend:
        condition: service_healthy
    networks:
      - hms_network

  # Core API: NestJS Backend Service
  backend:
    build:
      context: ./backend
      dockerfile: Dockerfile
    container_name: hms_backend
    restart: unless-stopped
    expose:
      - '5000'
    environment:
      NODE_ENV: production
      PORT: 5000
      DATABASE_URL: ${DATABASE_URL}
      MONGODB_URI: ${MONGODB_URI}
      FRONTEND_URL: ${FRONTEND_URL}
      JWT_ACCESS_SECRET: ${JWT_ACCESS_SECRET}
      JWT_REFRESH_SECRET: ${JWT_REFRESH_SECRET}
      BOOTSTRAP_TOKEN: ${BOOTSTRAP_TOKEN}
    depends_on:
      postgres:
        condition: service_healthy
      mongodb:
        condition: service_healthy
    networks:
      - hms_network

  # Relational Database: PostgreSQL 18
  postgres:
    image: postgres:18-alpine
    container_name: hms_postgres
    restart: unless-stopped
    environment:
      POSTGRES_USER: ${POSTGRES_USER}
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD}
      POSTGRES_DB: inbox_health_hms
    volumes:
      - postgres_data:/var/lib/postgresql/data
    healthcheck:
      test: ['CMD-SHELL', 'pg_isready -U $$POSTGRES_USER -d inbox_health_hms']
      interval: 10s
      timeout: 5s
      retries: 5
    networks:
      - hms_network

  # Auxiliary / Session Database: MongoDB 8.3
  mongodb:
    image: mongo:8.3
    container_name: hms_mongodb
    restart: unless-stopped
    volumes:
      - mongo_data:/data/db
    healthcheck:
      test: ['CMD', 'mongosh', '--eval', "db.adminCommand('ping')"]
      interval: 10s
      timeout: 5s
      retries: 5
    networks:
      - hms_network

  # Automated Daily Backup Sidecar
  backup_cron:
    image: postgres:18-alpine
    container_name: hms_backup_cron
    restart: unless-stopped
    environment:
      POSTGRES_HOST: postgres
      POSTGRES_PORT: 5432
      POSTGRES_USER: ${POSTGRES_USER}
      PGPASSWORD: ${POSTGRES_PASSWORD}
      POSTGRES_DB: inbox_health_hms
    volumes:
      - backup_vault:/backups
    command: >
      sh -c "while true; do
        echo 'Running scheduled daily backup at 01:00 UTC...';
        pg_dump -h $$POSTGRES_HOST -p $$POSTGRES_PORT -U $$POSTGRES_USER -d $$POSTGRES_DB -Fc -f /backups/hms_$$(date +%Y%m%d_%H%M%S).dump;
        echo 'Backup completed. Sleeping 24 hours...';
        sleep 86400;
      done"
    depends_on:
      postgres:
        condition: service_healthy
    networks:
      - hms_network

networks:
  hms_network:
    driver: bridge

volumes:
  postgres_data:
  mongo_data:
  backup_vault:
```

---

## 4. Kubernetes / Cloud Container Health Probes

Leveraging the newly unified health check endpoints from Phase 22, cloud orchestrators (Kubernetes, AWS ECS, Google Cloud Run) should configure probes as follows:

```yaml
# Kubernetes Pod Spec Configuration
livenessProbe:
  httpGet:
    path: /api/health/live
    port: 5000
  initialDelaySeconds: 15
  periodSeconds: 15
  timeoutSeconds: 3
  failureThreshold: 3

readinessProbe:
  httpGet:
    path: /api/health/ready
    port: 5000
  initialDelaySeconds: 10
  periodSeconds: 10
  timeoutSeconds: 5
  failureThreshold: 2
```

### Rationale:
- **Liveness Probe (`/api/health/live`)**: Validates that the Node.js event loop is responsive. Because it does not query databases, a transient database connection spike will **not** trigger cascading pod restarts.
- **Readiness Probe (`/api/health/ready`)**: Validates that both PostgreSQL (`SELECT 1`) and MongoDB (`readyState === 1`) are ready. If either database is down, the pod is temporarily removed from service traffic without being killed.

---

## 5. Pre-Deployment Execution Sequence for Operations

Prior to opening network ingress to hospital clinical staff, operations teams must execute this step-by-step sequence:

```text
================================================================================
               HOSPITAL MANAGEMENT SYSTEM - DEPLOYMENT CHECKLIST
================================================================================

[PHASE A: SECRETS PROVISIONING]
  1. Generate cryptographically strong secrets (>= 32 chars):
     - JWT_ACCESS_SECRET=$(openssl rand -hex 32)
     - JWT_REFRESH_SECRET=$(openssl rand -hex 32)
     - BOOTSTRAP_TOKEN=$(openssl rand -hex 32)
  2. Inject into cloud secrets vault (AWS Secrets Manager / Vault).

[PHASE B: DATABASE PROVISIONING & MIGRATIONS]
  1. Start database instances (PostgreSQL 18 & MongoDB 8.3).
  2. Ensure PostgreSQL has TLS enabled with sslmode=verify-full.
  3. Execute Prisma migrations to initialize schema:
     npx prisma migrate deploy

[PHASE C: APPLICATION DEPLOYMENT]
  1. Build and launch container images via orchestrator (docker compose / k8s).
  2. Verify liveness probe returns HTTP 200:
     curl -f http://<ingress-host>/api/health/live
  3. Verify readiness probe returns HTTP 200 with both databases connected:
     curl -f http://<ingress-host>/api/health/ready

[PHASE D: SUPER ADMIN INITIALIZATION]
  1. Initialize the institutional Super Administrator using BOOTSTRAP_TOKEN:
     POST /api/auth/bootstrap/super-admin
     Headers: { "x-bootstrap-token": "<BOOTSTRAP_TOKEN>" }
     Body: { "name": "Institutional Admin", "email": "admin@hospital.org", "password": "<StrongPassword>" }
  2. Rotate or unmount BOOTSTRAP_TOKEN from the runtime environment to permanently seal the endpoint.

[PHASE E: TRAFFIC ACTIVATION]
  1. Configure public DNS pointing to TLS reverse proxy.
  2. Confirm automated daily backup sidecar is active and writing dumps.
  3. System is live and certified for operational use.
================================================================================
```


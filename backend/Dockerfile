# ==============================================================================
# STAGE 1: Build & Dependency Compilation
# ==============================================================================
FROM node:22-alpine AS builder

WORKDIR /usr/src/app

# Install build dependencies for native modules (e.g. bcrypt)
RUN apk add --no-cache python3 make g++

# Install dependencies using lockfile
COPY package.json package-lock.json ./
RUN npm ci

# Copy Prisma schema and generate client binaries
COPY prisma ./prisma/
RUN npx prisma generate

# Copy application source code and compile TypeScript
COPY tsconfig*.json ./
COPY src ./src/
RUN npm run build

# Prune development dependencies to keep production footprint minimal, but retain
# Prisma CLI so `prisma migrate deploy` and `prisma db execute` can run in prod.
RUN npm prune --omit=dev && npm install --no-save --no-audit --no-fund prisma@6.19.3

# ==============================================================================
# STAGE 2: Production Runtime
# ==============================================================================
FROM node:22-alpine AS runner

WORKDIR /usr/src/app

ENV NODE_ENV=production
ENV PORT=5000

# Install dumb-init for PID 1 signal forwarding and wget for health checks
RUN apk add --no-cache dumb-init wget

# Copy production artifacts with non-root ownership
COPY --from=builder --chown=node:node /usr/src/app/node_modules ./node_modules
COPY --from=builder --chown=node:node /usr/src/app/dist ./dist
COPY --from=builder --chown=node:node /usr/src/app/package.json ./package.json
COPY --from=builder --chown=node:node /usr/src/app/prisma ./prisma

# Ensure persistent document upload directory exists with non-root ownership
RUN mkdir -p /usr/src/app/uploads/documents && chown -R node:node /usr/src/app/uploads

# Run as unprivileged node user (UID 1000)
USER node

EXPOSE 5000

# Container process liveness health check
HEALTHCHECK --interval=15s --timeout=5s --start-period=20s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://127.0.0.1:5000/api/health/live || exit 1

ENTRYPOINT ["/usr/bin/dumb-init", "--"]
CMD ["node", "dist/main.js"]


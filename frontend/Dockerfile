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

# Copy custom Nginx gateway configuration
COPY nginx.conf /etc/nginx/conf.d/default.conf

# Copy compiled static assets from builder
COPY --from=builder --chown=nginx:nginx /usr/src/app/dist /usr/share/nginx/html

# Run as unprivileged nginx user (UID 101)
USER nginx

EXPOSE 8080

HEALTHCHECK --interval=15s --timeout=3s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://127.0.0.1:8080/healthz || exit 1

CMD ["nginx", "-g", "daemon off;"]


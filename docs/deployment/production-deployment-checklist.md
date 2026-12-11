# Phase 14: HMS Production Deployment Checklist & Operational Runbook

**Date**: October 13, 2026  
**Auditor**: Senior Production Deployment Engineer & PostgreSQL Security Specialist  
**Target Architecture**: Single-Tenant / Multi-Facility Distributed Healthcare System  
**Stack**: NestJS 11 + TypeScript | React 19 + Vite | PostgreSQL 18 + Prisma 6 | MongoDB 7 (Compatibility Layer)

---

## 1. Production Deployment Prerequisites

### Minimum System Requirements
| Component | Minimum Specification | Recommended Production Spec |
| :--- | :--- | :--- |
| **CPU** | 2 vCPUs | 4 - 8 vCPUs |
| **RAM** | 4 GB | 16 GB (with 8 GB allocated to PostgreSQL buffer pool) |
| **Disk Storage** | 20 GB SSD | 100+ GB NVMe with automated daily snapshot storage |
| **Operating System** | Ubuntu 22.04 LTS / Debian 12 / Windows Server 2022 | Ubuntu 24.04 LTS / Enterprise Linux |
| **Node.js Runtime** | Node.js v20.x LTS | Node.js v22.x LTS (active LTS) |
| **PostgreSQL** | PostgreSQL 16+ | PostgreSQL 18 with connection pooling (PgBouncer) |
| **MongoDB** | MongoDB 6.x | MongoDB 7.x (standalone replica set for oplog support) |

---

## 2. Environment Variables & Secret Hardening

Before deploying to production, verify all environment variables in both `backend/.env` and `frontend/.env`. **Do not use development defaults in production.**

### Backend (`backend/.env`)
```bash
# Environment Mode
NODE_ENV=production
PORT=5000

# PostgreSQL Production Connection (with connection pool parameters)
DATABASE_URL="postgresql://hms_prod_user:<SECURE_PASSWORD>@10.0.0.10:5432/inbox_health_hms?schema=public&connection_limit=30&pool_timeout=10"

# Dual-Database Compatibility (MongoDB)
MONGODB_URI="mongodb://hms_mongo_user:<SECURE_PASSWORD>@10.0.0.11:27017/inbox_health_hms?authSource=admin&replicaSet=rs0"

# CORS Restrictive Origins (Exact production domains only - NO WILDCARDS)
CORS_ORIGIN="https://hms.yourhospital.org"
FRONTEND_URL="https://hms.yourhospital.org"

# Cryptographic Authentication Secrets (Generate using: openssl rand -base64 48)
JWT_ACCESS_SECRET="<CRYPTOGRAPHICALLY_SECURE_RANDOM_KEY_MIN_64_CHARS>"
JWT_ACCESS_EXPIRES="15m"
JWT_REFRESH_SECRET="<CRYPTOGRAPHICALLY_SECURE_RANDOM_KEY_MIN_64_CHARS>"
JWT_REFRESH_EXPIRES="7d"

# Rate Limiting & Throttling
THROTTLE_TTL=60
THROTTLE_LIMIT=100
```

### Frontend (`frontend/.env.production`)
```bash
VITE_API_URL="https://api.hms.yourhospital.org"
VITE_APP_ENV="production"
```

---

## 3. Database Migration & Deployment Runbook

### Step 1: Database Pre-Deployment Snapshot
Before applying schema updates, create an immutable point-in-time snapshot of the primary PostgreSQL database:
```bash
pg_dump -h 127.0.0.1 -U postgres -d inbox_health_hms -F c -b -v -f "/var/backups/hms_pre_deploy_$(date +%Y%m%d_%H%M%S).dump"
```

### Step 2: Non-Destructive Prisma Migration
Execute only non-destructive migration commands in production:
```bash
cd backend
# Verify no unapplied migrations or schema drifts
npx prisma migrate status

# Apply existing verified migrations without resetting tables
npx prisma migrate deploy
```
> [!CAUTION]
> **NEVER run `prisma migrate reset` or `prisma db push --force-reset` in production.** This permanently destroys clinical and financial records.

---

## 4. Production Build Verification

### Backend Build
```bash
cd backend
npm ci --omit=dev
npm run build
```
- **Output Artifact**: `backend/dist/main.js`
- **Verification**: Run `node -e "require('./dist/main.js')"` dry-check to verify all module imports resolve.

### Frontend Build
```bash
cd frontend
npm ci
npm run build
```
- **Output Artifact**: `frontend/dist/`
- **Output Check**:
  - `dist/index.html` (~1.1 kB)
  - `dist/assets/index-*.css` (~117 kB)
  - `dist/assets/index-*.js` (~2.2 MB bundle)

---

## 5. Reverse Proxy & Web Server Configuration (Nginx)

Place Nginx in front of both the Vite static build and NestJS backend API:

```nginx
# /etc/nginx/sites-available/hms.yourhospital.org

server {
    listen 80;
    server_name hms.yourhospital.org api.hms.yourhospital.org;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl http2;
    server_name hms.yourhospital.org;

    ssl_certificate /etc/letsencrypt/live/hms.yourhospital.org/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/hms.yourhospital.org/privkey.pem;
    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_ciphers HIGH:!aNULL:!MD5;

    # Security Headers
    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header X-XSS-Protection "1; mode=block" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;
    add_header Content-Security-Policy "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self' https://api.hms.yourhospital.org;" always;

    root /var/www/hms/frontend/dist;
    index index.html;

    # Single Page Application HTML5 Routing
    location / {
        try_files $uri $uri/ /index.html;
    }

    # Static Assets Cache
    location ~* \.(js|css|png|jpg|jpeg|gif|svg|ico|woff2)$ {
        expires 1y;
        add_header Cache-Control "public, immutable";
    }

    # Proxy to Backend API
    location /api/ {
        proxy_pass http://127.0.0.1:5000/api/;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
        client_max_body_size 25M;
    }
}
```

---

## 6. Process Supervision (PM2 Runbook)

Create `backend/ecosystem.config.js` to manage NestJS clustering and auto-recovery:

```javascript
module.exports = {
  apps: [
    {
      name: 'hms-backend-api',
      script: './dist/main.js',
      cwd: './backend',
      instances: 'max', // Scale to available CPU cores
      exec_mode: 'cluster',
      autorestart: true,
      watch: false,
      max_memory_restart: '1G',
      env_production: {
        NODE_ENV: 'production',
        PORT: 5000,
      },
      error_file: '/var/log/hms/backend-error.log',
      out_file: '/var/log/hms/backend-out.log',
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
    },
  ],
};
```

Commands:
```bash
# Start cluster
pm2 start ecosystem.config.js --env production

# Save process list for system reboot
pm2 save
pm2 startup
```

---

## 7. Health Probes & Monitoring Checklist

| Service Probe | Target | Normal Response | Failure Remediation |
| :--- | :--- | :--- | :--- |
| **API Health Check** | `GET /api/health` | HTTP 200 `{"status":"ok"}` | Inspect PM2 logs: `pm2 logs hms-backend-api` |
| **PostgreSQL Status** | `pg_isready -h 127.0.0.1 -p 5432` | `accepting connections` | Restart Postgres: `systemctl restart postgresql` |
| **MongoDB Status** | `mongosh --eval "db.adminCommand('ping')"` | `{ ok: 1 }` | Restart Mongo: `systemctl restart mongod` |
| **Frontend Root** | `GET https://hms.yourhospital.org` | HTTP 200 (HTML page) | Check Nginx status: `systemctl status nginx` |

---

## 8. Backup & Disaster Recovery Schedule

Implement automated cron tasks (`/etc/cron.d/hms-backups`):
```cron
# Hourly PostgreSQL logical transaction dump
0 * * * * postgres pg_dump -U postgres -d inbox_health_hms -F c -f /var/backups/hms/hourly/hms_$(date +\%H).dump

# Daily full backup with 30-day retention
0 2 * * * root /usr/local/bin/backup_hms_s3.sh
```

---

## 9. Rollback Runbook (Zero-Downtime Rollback)

If unexpected regression occurs post-deployment:
1. **Revert Frontend**:
   ```bash
   cp -r /var/www/hms/frontend_dist_previous/* /var/www/hms/frontend/dist/
   nginx -s reload
   ```
2. **Revert Backend**:
   ```bash
   cd /var/www/hms/backend
   git checkout <PREVIOUS_STABLE_COMMIT_HASH>
   npm run build
   pm2 reload hms-backend-api
   ```
3. **Database Schema Rollback (If Required)**:
   ```bash
   pg_restore -h 127.0.0.1 -U postgres -d inbox_health_hms --clean --if-exists /var/backups/hms_pre_deploy_<TIMESTAMP>.dump
   ```


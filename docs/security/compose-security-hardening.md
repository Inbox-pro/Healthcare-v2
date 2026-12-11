# PHASE 23B — DOCKER COMPOSE SECURITY HARDENING REPORT

**Audit Date:** October 13, 2026  
**Auditor:** Senior Full-Stack QA, PostgreSQL Security Specialist & Deployment Engineer  
**Status:** COMPLETED — AUDIT & HARDENING VERIFIED / RUNTIME CONTAINERS NOT STARTED  

---

## 1. Executive Summary

This report documents the security audit and hardening of `docker-compose.prod.yml`, the backend runtime configuration, and the database backup service. All hardcoded passwords, insecure fallback secrets, and improper backup logging have been removed. Variable interpolation now strictly enforces mandatory secrets at Compose validation time, failing fast if secrets are missing.

Existing PostgreSQL and MongoDB databases, stored records, authentication configurations, and persistent volumes were 100% preserved. No containers were started during this phase.

---

## 2. Hardening Audit Findings & Remediations

### 2.1 Remediation of Hardcoded Secrets & Insecure Fallbacks

| Location / Service | Original Insecure Configuration | Hardened Remediation | Verification Result |
| :--- | :--- | :--- | :--- |
| **`postgres` Service** | `POSTGRES_PASSWORD: ${POSTGRES_PASSWORD:-securepostgrespassword2026}` | `POSTGRES_PASSWORD: ${POSTGRES_PASSWORD:?POSTGRES_PASSWORD environment variable is required}` | `VERIFIED` — Compose refuses to parse if variable is unset |
| **`backend` Service (Database)** | `DATABASE_URL: ${DATABASE_URL:-postgresql://postgres:postgres@...}` | `DATABASE_URL: ${DATABASE_URL:-postgresql://${POSTGRES_USER:-postgres}:${POSTGRES_PASSWORD:?POSTGRES_PASSWORD environment variable is required}@postgres:5432/${POSTGRES_DB:-inbox_health_hms}?schema=public}` | `VERIFIED` — Password fallback removed; dynamically constructed from mandatory `POSTGRES_PASSWORD` |
| **`backend` Service (JWT & Bootstrap)** | `JWT_ACCESS_SECRET: ${JWT_ACCESS_SECRET}`<br>`JWT_REFRESH_SECRET: ${JWT_REFRESH_SECRET}`<br>`BOOTSTRAP_TOKEN: ${BOOTSTRAP_TOKEN}` | `JWT_ACCESS_SECRET: ${JWT_ACCESS_SECRET:?JWT_ACCESS_SECRET environment variable is required}`<br>`JWT_REFRESH_SECRET: ${JWT_REFRESH_SECRET:?JWT_REFRESH_SECRET environment variable is required}`<br>`BOOTSTRAP_TOKEN: ${BOOTSTRAP_TOKEN:?BOOTSTRAP_TOKEN environment variable is required}` | `VERIFIED` — Compose validation fails fast with error messages identifying missing variables |
| **`backup_cron` Service** | `PGPASSWORD: ${POSTGRES_PASSWORD:-securepostgrespassword2026}` | `PGPASSWORD: ${POSTGRES_PASSWORD:?POSTGRES_PASSWORD environment variable is required}` | `VERIFIED` — Consistent credential reference with `postgres` service |

### 2.2 Backup Service Hardening (`backup_cron`)

The backup sidecar command in `docker-compose.prod.yml` was completely refactored with the following protections:
1. **Restricted Permissions (`umask 077` & `chmod 600`):** Backup files are created with owner-only read/write permissions (`0600`), preventing access by unprivileged users on the host or in shared storage.
2. **Atomic Backup Operations:** Snapshots are written to a hidden temporary file (`/backups/.tmp_hms_...dump`) and moved to final destination (`/backups/hms_...dump`) only upon successful completion of `pg_dump`.
3. **Failure Handling & Clean-up:** If `pg_dump` exits with a non-zero exit code, the temporary file is deleted, the error exit status is reported to stderr (`>&2`), and success is **never** falsely claimed.
4. **Credential Redaction:** Database credentials (`PGPASSWORD`) are read by `pg_dump` via standard environment variables and are never echoed, logged, or exposed in shell process arguments.

### 2.3 Backend Container Host Dynamic Resolution (`backend/src/main.ts`)

In `backend/src/main.ts`, `ensureMongoRunning()` originally tested connectivity to `127.0.0.1:27017` unconditionally. In containerized environments, MongoDB is hosted at container hostname `mongodb`.
- **Hardening:** Updated `ensureMongoRunning()` to dynamically parse `MONGODB_URI` (via URL parser and URI regex fallback) to extract the actual target hostname and port.
- **Result:** Correctly connects to `mongodb:27017` in Docker, connects to `127.0.0.1:27017` in local development, preserves development `MongoMemoryServer` fallback when non-production, and prevents false startup aborts in containers.

### 2.4 Example Configuration & Secret Exclusion

1. **Root `.env.example`:** Added placeholder definitions for `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `DATABASE_URL`, and `BOOTSTRAP_TOKEN`. Contains zero real credentials.
2. **Backend `.env.example`:** Replaced all occurrences of `:postgres@` with `:your_postgres_password@`.
3. **Build Context & Git Exclusions:** Verified that `.gitignore` (root and backend) and `.dockerignore` (root, backend, frontend) strictly ignore `.env*` files with exceptions only for `.env.example`.

### 2.5 Database Network Isolation & Volume Protection

- **Network Isolation:** `postgres` and `mongodb` containers do not declare `ports:` bindings and are attached only to the private bridge network `hms_network`. No database ports (5432 or 27017) are reachable from host or public interfaces.
- **Volume Isolation:** Production Compose uses isolated named volumes (`postgres_prod_data`, `mongo_prod_data`, `backup_prod_vault`). It does not bind-mount host development data directories, ensuring HMS test/production containers cannot accidentally touch or overwrite existing development databases.

---

## 3. MongoDB Authentication & Authorization Review

### 3.1 Current Status
- In local development, MongoDB operates locally without authentication on `mongodb://localhost:27017/inbox_health_hms`.
- In `docker-compose.prod.yml`, MongoDB operates on private internal bridge network `hms_network` without exposed host ports.
- The backend sanitizes all connection URIs in logs via `sanitizeMongoUri()`, masking credentials if present.

### 3.2 Evaluation of Enforcing Mandatory MongoDB Authentication
- **Risk Analysis:** Introducing mandatory root authentication (`MONGO_INITDB_ROOT_USERNAME` and `MONGO_INITDB_ROOT_PASSWORD`) on an existing `mongo_prod_data` volume that was initialized without auth would cause MongoDB to ignore or misconfigure existing auth state, potentially breaking existing persistent volume access.
- **Protocol Adherence:** In accordance with audit requirements (*"Stop and request approval before any operation that changes existing database credentials, authentication configuration, persistent volumes, or stored data"*), mandatory MongoDB authentication was **not** applied to the existing database volume without prior approval.
- **Recommendation:** If authentication is desired, the operator should provision dedicated application user credentials (`MONGO_APP_USER` and `MONGO_APP_PASSWORD`) using a controlled migration script or configure `MONGODB_URI` pointing to a managed authenticated cluster.

---

## 4. Verification Check Results

| Check / Test | Command | Exit Code | Observed Output / Result | Status |
| :--- | :--- | :--- | :--- | :--- |
| **Missing Secrets Failure** | `docker compose -f docker-compose.prod.yml config` | `1` | `error while interpolating ... required variable POSTGRES_PASSWORD is missing a value`<br>`error while interpolating ... required variable JWT_ACCESS_SECRET is missing a value`<br>`error while interpolating ... required variable JWT_REFRESH_SECRET is missing a value`<br>`error while interpolating ... required variable BOOTSTRAP_TOKEN is missing a value` | `VERIFIED` |
| **Valid Secrets Interpolation**| `docker compose -f docker-compose.prod.yml config` (with mock env) | `0` | `COMPOSE_PARSED_SUCCESSFULLY` | `VERIFIED` |
| **Residual Hardcoded Secrets** | Codebase scan for default passwords (`securepostgrespassword2026`) | `0` (clean) | Zero occurrences across Compose, Dockerfiles, scripts, and examples | `VERIFIED` |
| **Public Database Exposure** | Port binding audit in `docker-compose.prod.yml` | `0` (clean) | Only frontend port `8080:8080` published; Postgres and Mongo have 0 public ports | `VERIFIED` |
| **Backend Clean Compilation** | `cd backend && npm run build` | `0` | NestJS TypeScript compiled cleanly to `backend/dist/` | `VERIFIED` |

---

## 5. Modified Files Summary

1. [`docker-compose.prod.yml`](file:///c:/Users/MEET%20PATEL/OneDrive/Desktop/Healthcare-Management-Latest-Phase-5-Full/docker-compose.prod.yml):
   - Added required interpolation (`:?`) for `POSTGRES_PASSWORD`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `BOOTSTRAP_TOKEN`.
   - Removed all hardcoded password defaults.
   - Hardened `backup_cron` command with `umask 077`, temporary file writes, `chmod 600`, exit status checks, and failure reporting.
2. [`backend/src/main.ts`](file:///c:/Users/MEET%20PATEL/OneDrive/Desktop/Healthcare-Management-Latest-Phase-5-Full/backend/src/main.ts):
   - Dynamically parses `MONGODB_URI` to connect to containerized hosts (e.g., `mongodb:27017`) instead of hardcoding `127.0.0.1`.
3. [`.env.example`](file:///c:/Users/MEET%20PATEL/OneDrive/Desktop/Healthcare-Management-Latest-Phase-5-Full/.env.example):
   - Added PostgreSQL settings and bootstrap token placeholder variables.
4. [`backend/.env.example`](file:///c:/Users/MEET%20PATEL/OneDrive/Desktop/Healthcare-Management-Latest-Phase-5-Full/backend/.env.example):
   - Sanitized default connection URLs to use `your_postgres_password` placeholders.

---

## 6. Unresolved Risks & Proposed Next Steps

### Unresolved Risks
1. **Host Docker Daemon Offline:** The local Windows host Docker Engine (`//./pipe/dockerDesktopLinuxEngine`) remains stopped. Live container execution remains blocked until Docker Desktop is started by the host operator.
2. **MongoDB In-Transit Encryption / Auth:** MongoDB currently relies on network-level bridge isolation without in-engine username/password authentication. Enforcing authentication on existing persistent volumes requires operator approval.

### Exact Next Steps (Awaiting Approval)
1. **Operator Approval Request:** Confirm whether to:
   - Keep MongoDB network-isolated on private bridge `hms_network` without credential changes, **OR**
   - Provision an authenticated MongoDB user and update `MONGODB_URI` accordingly.
2. **Host Operator Action:** Start Docker Desktop on Windows to activate the Linux engine daemon.
3. **Execution of Phase 23 Live Verification:** Run `docker compose -f docker-compose.prod.yml --env-file .env.production up -d --build` in an isolated environment with synthetic data to perform live container integration tests.

---
*Report completed and certified for Phase 23B compliance.*


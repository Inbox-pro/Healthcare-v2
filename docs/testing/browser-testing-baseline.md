# Phase 15 — Browser Testing Baseline & Environment Audit

**Execution Timestamp:** 2026-10-13T11:43:45+05:30  
**Status:** Baseline Established & Services Verified  
**Evaluator:** Senior Full-Stack QA & Browser Automation Engineer  

---

## 1. Environment Architecture & Workspace Inventory

### 1.1 Directory Structure & Package Manifests

The Healthcare Management System repository is partitioned into two primary application trees alongside root-level integration test suites and documentation:

```text
Healthcare-Management-Latest-Phase-5-Full/
├── backend/                       # NestJS 11 + Prisma 6 + PostgreSQL 18 / MongoDB 7
│   ├── src/                       # 33 domain modules, guards, filters, interceptors
│   ├── prisma/                    # Canonical Prisma schema (52 tables) & migrations
│   ├── package.json               # 17 dependencies, 10 devDependencies
│   └── tsconfig.json              # Backend TypeScript configuration
├── frontend/                      # React 19 + TypeScript + Vite 8 + Tailwind CSS 4
│   ├── src/                       # Components, layouts, context, i18n, services
│   ├── package.json               # 9 dependencies, 5 devDependencies
│   ├── tsconfig.json              # Frontend TypeScript configuration
│   └── vite.config.ts             # Vite configuration with /api proxy to port 5000
├── docs/cleanup-audit/            # Audit reports (00 through 14)
├── scratch/                       # Test harnesses, CDP browser automation, temporary logs
└── [test-*.cjs]                   # Root-level frontend integration test suites
```

### 1.2 Package Scripts Inventory

#### Backend (`backend/package.json`):
- `npm run build`: `nest build` (Compiles TypeScript to `backend/dist`)
- `npm run start`: `nest start`
- `npm run start:dev`: `nest start --watch`
- `npm run start:prod`: `node dist/main`
- `npm run prisma:generate`: `prisma generate`
- `npm run prisma:push`: `prisma db push`
- `npm run test:phase2`: `ts-node test-phase2-real-data.ts`
- `npm run test:phase3`: `ts-node test-phase3-database-foundation.ts`
- `npm run test:phase4`: `ts-node test-phase4-pharmacy.ts`
- `npm run test:phase5`: `ts-node test-phase5-laboratory.ts`

#### Frontend (`frontend/package.json`):
- `npm run dev`: `vite --port=3000 --host=0.0.0.0`
- `npm run build`: `vite build`
- `npm run preview`: `vite preview`
- `npm run clean`: `rm -rf dist server.js`
- `npm run lint`: `tsc --noEmit`

---

## 2. Service Configuration & Connectivity

### 2.1 Active Ports & Network Topology

| Service | Host / Address | Configured Port | Actual Runtime Status | Verification Endpoint |
| :--- | :--- | :---: | :---: | :--- |
| **Backend API** | `127.0.0.1` | **5000** | **RUNNING** (PID 23436, background task) | `http://localhost:5000/api/health` (HTTP 200) |
| **Frontend UI** | `0.0.0.0` | **3000** | **RUNNING** (Vite Dev Server, background task) | `http://localhost:3000/` (HTTP 200, HTML) |
| **Vite API Proxy** | `http://localhost:3000/api` | **3000 -> 5000** | **OPERATIONAL** | `http://localhost:3000/api/health` (HTTP 200) |
| **PostgreSQL 18** | `127.0.0.1` | **5432** | **CONNECTED** (Prisma Pool) | Direct query `SELECT 1` verified |
| **MongoDB 7** | `127.0.0.1` | **27017** | **CONNECTED** (Mongoose Connection) | `connection.readyState === 1` |

### 2.2 API Prefix & Routing Conventions

- **Global Prefix:** All backend controller endpoints are mounted behind the global `/api` prefix (configured via `app.setGlobalPrefix('api')` in `backend/src/main.ts`).
- **Frontend Service Client:** `frontend/src/services/apiClient.ts` normalizes all outgoing API calls to ensure `/api` is prefixed.
- **Vite Reverse Proxy:** `frontend/vite.config.ts` transparently proxies `/api` calls from the browser origin (`http://localhost:3000`) to the backend upstream (`http://localhost:5000`) with `changeOrigin: true`.

### 2.3 Database Configuration

- **PostgreSQL 18:** Configured via `DATABASE_URL` in `backend/.env`. Connects to `inbox_health_hms` database. Contains 52 relational tables with foreign keys and RLS policies.
- **MongoDB 7:** Configured via `MONGODB_URI` in `backend/.env`. Connects to `mongodb://localhost:27017/inbox_health_hms`. Provides legacy compatibility and document caching.

### 2.4 Authentication, RBAC & Tenant Isolation Baseline

- **Authentication Architecture:**
  - JWT Bearer tokens with configurable expiration (Access: 15m, Refresh: 7d).
  - BCrypt password hashing with 10 salt rounds.
  - Public self-registration is strictly disabled (`POST /api/auth/register` returns HTTP 403). Accounts are provisioned administratively.
- **9 Canonical System Roles:**
  1. `super_admin`
  2. `hospital_admin`
  3. `doctor`
  4. `nurse`
  5. `receptionist`
  6. `pharmacist`
  7. `accountant`
  8. `insurance_staff`
  9. `patient`
- **Tenant & Scope Enforcement:**
  - `HospitalsGuard` enforces multi-tenant boundaries using `hospitalId`.
  - `PermissionsGuard` enforces the 33-module × 9-role canonical permission matrix.
  - `ScopeGuard` enforces patient privacy (`OWN` scope) and clinical assignment limits.

---

## 3. Browser Automation Tooling Audit

### 3.1 Existing Repository Audit

An inspection of `frontend/package.json`, `backend/package.json`, and root directory dependencies revealed:
- Playwright: **NOT INSTALLED**
- Puppeteer: **NOT INSTALLED**
- Cypress: **NOT INSTALLED**
- Selenium WebDriver: **NOT INSTALLED**
- JSDOM: **NOT INSTALLED**

### 3.2 System Browser Availability

System-level inspection confirmed the presence of enterprise browser installations:
- **Google Chrome:** Installed at `C:\Program Files\Google\Chrome\Application\chrome.exe` (Version: **154.0.8037.98**).
- **Microsoft Edge:** Installed at `C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe`.
- **Node.js Runtime:** Version **v24.13.1** with native global `WebSocket` support.

### 3.3 Proposed & Adopted Browser Automation Harness

In accordance with Phase 2 instructions (*"If no suitable tool exists, report this and propose the smallest safe setup. Do not install a new framework without documenting the dependency change"*):
- **Chosen Approach:** Native **Chrome DevTools Protocol (CDP)** Automation using Google Chrome 154 in headless mode (`--headless=new`, `--remote-debugging-port=9222`) orchestrated via Node.js native standard libraries (`child_process`, `http`, native `WebSocket`).
- **Advantages:**
  1. **Zero New Package Dependencies:** Preserves the clean post-cleanup package state without adding hundreds of megabytes of test dependencies to `package.json`.
  2. **100% Real Browser Fidelity:** Executes in the actual Google Chrome browser engine, parsing real CSS, executing real V8 JavaScript, rendering real HTML layout, and communicating via real network sockets.
  3. **Full Telemetry:** Enables interception of console logs, network requests, uncaught exceptions, DOM tree mutations, and full-resolution screenshot captures.

---

## 4. Git Status & Uncommitted Work Preservation

- **Git Tracking:** The directory is not a Git repository root (no `.git` directory found).
- **Preservation Assurance:** All existing `.md` files, source files, and database entities are preserved. No files were deleted, and no destructive migrations were executed.


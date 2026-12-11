# Baseline Audit Report

**Date:** 2026-10-13  
**Auditor:** Senior Full-Stack Engineer, Security Auditor & Database Specialist  
**Target Repository:** Healthcare Management System (HMS) Enterprise  

---

## 1. Repository Structure & Root Inventory

The repository is structured into distinct root, frontend, and backend domains:

```text
Healthcare-Management-Latest-Phase-5-Full/
├── backend/                       # NestJS API, Prisma PostgreSQL 18 & MongoDB schemas
├── frontend/                      # React 19 + TypeScript + Vite 8 Single-Page Application
├── docs/cleanup-audit/            # Audit reports and cleanup registers (new)
├── .env.example                   # Root example environment configuration
├── .gitignore                     # Root git ignore rules
├── README.md                      # General repository documentation
├── docker-compose.yml             # PostgreSQL 16/18 & MongoDB 7 container configurations
├── metadata.json                  # Workspace capability descriptor
├── build-i18n-dictionaries.cjs    # Root i18n translation generator script
├── extract-phrases.cjs            # Root phrase extractor script
├── extracted_phrases.json         # Extracted translation strings dictionary
├── test-*.cjs                     # Standalone verification suites from prior phases
└── [14 Architecture & Audit .md]  # Protected Markdown documentation files
```

---

## 2. Git Status & Working Tree Baseline

* **Git Repository Status:** Not initialized as a Git repository (`fatal: not a git repository`).
* **Current Branch:** N/A (local workspace directory).
* **Uncommitted Changes:** Working tree contains separated `frontend/` directory and existing test/report files.
* **Safety Mandate:** All existing `.md` documentation files (audit reports, architecture specs, RBAC plans) are strictly preserved and protected from alteration or deletion.

---

## 3. Database & Server Configuration Baseline

* **Primary Relational Database:** PostgreSQL 18 running on `127.0.0.1:5432` (`inbox_health_hms`).
  * Connection Status: **ONLINE / HEALTHY** (TCP Port 5432 verified reachable).
  * Table Count: 52 Relational Tables (including `users`, `hospitals`, `patients`, `doctors`, `appointments`, `invoices`, `payments`, `medicine_batches`, `lab_orders`, `audit_logs`).
  * Security: Row-Level Security (RLS) active on multi-tenant tables via unprivileged role `app_user`.
* **Dual-Mode Mirror Database:** MongoDB running on `127.0.0.1:27017` (`inbox_health_hms`).
  * Connection Status: **ONLINE / HEALTHY** (TCP Port 27017 verified reachable).
  * Memory Server Fallback: `mongodb-memory-server` configured in `main.ts` and test suites.
* **Backend API Gateway:** NestJS application targeting port `5000` with global prefix `/api`.
* **Frontend Application:** Vite development server targeting port `3000` with proxy `/api` $\rightarrow$ `http://localhost:5000`.

---

## 4. Current Build, Dependency & Runtime Baseline

* **Missing Node Modules:**
  * Both `frontend/node_modules` and `backend/node_modules` are currently absent on disk following environment restart.
  * Executing `npm list` reports unmet dependencies across all packages defined in `package.json`.
  * Attempting to start the compiled backend (`node dist/main`) fails with `Error: Cannot find module '@nestjs/core'`.
  * **Remediation Plan:** Dependencies must be safely rehydrated using `npm ci` strictly from the unaltered lockfiles in Phase 5 before conducting runtime API testing and bug hunting.
* **Pre-compiled Artifacts:**
  * `frontend/dist/` contains existing production build artifacts (`index.html`, `assets/index-ByQGUFtK.css`, `assets/index-USHXNtY9.js`).
  * `backend/dist/` contains pre-compiled NestJS JavaScript artifacts (`dist/main.js`).

---

## 5. Safe Execution Commands

| Domain | Command | Safety Classification | Purpose |
| :--- | :--- | :--- | :--- |
| **Frontend** | `npm run lint` (in `frontend/`) | SAFE / READ-ONLY | TypeScript static type verification (`tsc --noEmit`). |
| **Frontend** | `npm run build` (in `frontend/`) | SAFE / READ-ONLY | Production Vite bundle generation. |
| **Backend** | `npm run build` (in `backend/`) | SAFE / READ-ONLY | NestJS compilation (`nest build`). |
| **Backend** | `npm test:phase*` (in `backend/`) | SAFE / TEST-ISOLATED | Integration test suites using isolated synthetic fixtures. |
| **Backend** | `node audit-all-priorities.cjs` | SAFE / READ-ONLY & FIXTURE | All 11 priority module tests against API endpoints. |
| **Database** | Read queries (`SELECT ...`) | SAFE / READ-ONLY | Verification of records, counts, and constraints. |
| **PROHIBITED** | `prisma migrate reset` | **STRICTLY PROHIBITED** | Destructive database reset / data wipe. |
| **PROHIBITED** | `prisma db push --force-reset`| **STRICTLY PROHIBITED** | Data loss / table drops. |
| **PROHIBITED** | `DROP`, `TRUNCATE`, bulk `DELETE`| **STRICTLY PROHIBITED** | Data loss on production tables. |


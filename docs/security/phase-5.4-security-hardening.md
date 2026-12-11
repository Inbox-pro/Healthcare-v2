# PHASE 5.4 SECURITY HARDENING REPORT: REMEDIATION & VERIFICATION
**Project:** Healthcare Management System (HMS)  
**Workspace:** `C:\Users\MEET PATEL\Desktop\Inbox-Managment-main`  
**Execution Date:** 2026-10-15  
**Auditor / Architect:** Senior Authentication Engineer & Application Security Auditor  

---

## 1. EXECUTIVE SUMMARY & AUTHORIZATION COMPLIANCE

Pursuant to explicit user authorization for **Phases 5.4A, 5.4B, 5.4C, and 5.4D**, security vulnerabilities and antipatterns identified in the Phase 5.4 Precheck Security Scan Triage have been systematically remediated and verified through dedicated automated test suites.

### Strict Safeguard Compliance Checklist
| Safeguard Constraint | Status | Notes |
| :--- | :---: | :--- |
| **No Production RLS Migration Applied** | **COMPLIED** | Primary database `inbox_health_hms` remains untouched; RLS staging remains confined to `inbox_health_hms_test`. |
| **No Database Resets or Destructive SQL** | **COMPLIED** | Zero records truncated, deleted, or altered. Primary DB user count verified at exactly 522. |
| **No Secrets or Credentials Exposed** | **COMPLIED** | No tokens, passwords, hashes, or `.env` strings committed, logged, or printed. |
| **No Unilateral Git History Rewrites** | **COMPLIED** | Backups untracked from Git index cache only (`git rm --cached`). No `git-filter-repo` or force-push executed. |
| **No Silent Major Dependency Upgrades** | **COMPLIED** | Pinned via targeted npm `overrides` in `backend/package.json` to preserve NestJS 10 compatibility. |
| **Complete Regression Testing** | **COMPLIED** | 100% of security hardening, tenant isolation, ALS context, and RLS staging tests passed. |
| **Clean Production Builds** | **COMPLIED** | Both NestJS backend (`nest build`) and Vite frontend (`vite build`) compiled cleanly with 0 errors. |

---

## 2. PHASE 5.4A: PATIENT ISOLATION & SENSITIVE BACKUPS

### 2.1 Untracking of Sensitive Backups
- **Issue:** Sensitive production-like database dumps containing patient records, audit logs, and bcrypt hashes were committed to the Git repository in commit `0ed77e3` under `scratch/backups/`.
- **Remediation:**
  1. Removed `scratch/backups/` from the Git staging index via `git rm -r --cached scratch/backups`.
  2. Preserved all physical backup files on disk (`inbox_health_hms_*.dump` and MongoDB collection JSON dumps).
  3. Hardened `.gitignore` to prevent any future tracking:
     ```gitignore
     # Sensitive database dumps and backups
     scratch/backups/
     backups/
     *.dump
     *.sql.gz
     *.tar.gz
     mongo_dump_*
     ```

### 2.2 Server-Side Multi-Tenant Authorization Hardening
- **Ambulance Service ([ambulance.service.ts](file:///backend/src/ambulance/ambulance.service.ts)):**
  - In `createAmbulance`: Enforced server-side resolution of `hospitalId` from verified authenticated user. Client-supplied `dto.hospitalId` differing from `user.hospitalId` is rejected with `ForbiddenException` for non-super-admins.
  - In `getAmbulanceById`: Added cross-tenant validation ensuring staff users can only view ambulances belonging to their assigned hospital tenant.
- **Documents Service ([documents.service.ts](file:///backend/src/documents/documents.service.ts)):**
  - In `createDocument`: Rejects cross-tenant `dto.hospitalId` for non-super-admins.
  - Verified patient hospital facility matching: Rejects document creation if the referenced patient belongs to a different hospital tenant (`patient.hospitalId !== hospitalId`).
  - Enforced cross-tenant restrictions on `getDocumentById` and `deleteDocument`.
- **Insurance Service ([insurance.service.ts](file:///backend/src/insurance/insurance.service.ts)):**
  - In `createClaim`: Validates patient hospital tenant alignment; rejects cross-tenant patient claim creation.
  - In `getClaimById`: Added strict tenant and patient ownership validation across both Prisma and Mongoose branches.
- **Appointments Service ([appointments.service.ts](file:///backend/src/appointments/appointments.service.ts)):**
  - In `createAppointment`: Rejects appointment creation when `dto.hospitalId` mismatches staff user's assigned `hospitalId`.

### 2.3 Production Environment Variables Hardening
- **File:** `docker-compose.prod.yml`
- **Remediation:** Removed fallback database connection strings and default passwords. Converted variables to mandatory Docker compose syntax:
  ```yaml
  DATABASE_URL: ${DATABASE_URL:?DATABASE_URL environment variable is required}
  MONGODB_URI: ${MONGODB_URI:?MONGODB_URI environment variable is required}
  POSTGRES_USER: ${POSTGRES_USER:?POSTGRES_USER environment variable is required}
  POSTGRES_PASSWORD: ${POSTGRES_PASSWORD:?POSTGRES_PASSWORD environment variable is required}
  POSTGRES_DB: ${POSTGRES_DB:?POSTGRES_DB environment variable is required}
  ```

### 2.4 Phase 5.4A Automated Verification Results
- **Test Script:** `scratch/test_phase5_4a_tenant_isolation.js`
- **Result:** **11 / 11 Passed (0 Failed)**
  ```
  === RUNNING PHASE 5.4A TENANT ISOLATION TEST SUITE ===
    [PASS] Ambulance: Staff in Hospital A cannot create ambulance in Hospital B
    [PASS] Ambulance: Staff in Hospital A cannot access ambulance in Hospital B by ID
    [PASS] Ambulance: Super Admin can create ambulance for any hospital
    [PASS] Documents: Staff in Hospital A cannot create document for Hospital B patient
    [PASS] Documents: Staff in Hospital A cannot supply another hospitalId
    [PASS] Documents: Staff in Hospital A cannot read document in Hospital B
    [PASS] Documents: Staff in Hospital A cannot delete document in Hospital B
    [PASS] Insurance: Staff in Hospital A cannot create claim for Hospital B patient
    [PASS] Insurance: Staff in Hospital A cannot supply another hospitalId
    [PASS] Insurance: Staff in Hospital A cannot read claim in Hospital B
    [PASS] Appointments: Staff in Hospital A cannot pass hospitalId of Hospital B

  === RESULTS: 11 passed, 0 failed ===
  ```

---

## 3. PHASE 5.4B: INFRASTRUCTURE HARDENING

### 3.1 Loopback Host Port Binding
- **Issue:** `docker-compose.yml` exposed PostgreSQL on `5432:5432` and MongoDB on `27017:27017` across all network interfaces (`0.0.0.0`), allowing external ingress if hosted on a non-firewalled machine.
- **Remediation:**
  - Bound PostgreSQL port explicitly to loopback: `127.0.0.1:5432:5432`.
  - Bound MongoDB port explicitly to loopback: `127.0.0.1:27017:27017`.
  - In `docker-compose.prod.yml`: Kept internal service network isolation; host ports are never exposed externally.

### 3.2 Phase 5.4B Automated Verification Results
- **Test Script:** `scratch/test_phase5_4b_infrastructure.js`
- **Result:** **6 / 6 Passed (0 Failed)**
  ```
  === RUNNING PHASE 5.4B INFRASTRUCTURE VALIDATION ===
    [PASS] docker-compose.yml: Postgres port is bound to loopback 127.0.0.1
    [PASS] docker-compose.yml: MongoDB port is bound to loopback 127.0.0.1
    [PASS] docker-compose.prod.yml: DATABASE_URL has no default fallback password
    [PASS] docker-compose.prod.yml: POSTGRES_PASSWORD is mandatory without fallback
    [PASS] docker-compose.prod.yml: Production databases do not expose host ports
    [PASS] docker-compose.role-test.yml: Bound to loopback 127.0.0.1

  === RESULTS: 6 passed, 0 failed ===
  ```

---

## 4. PHASE 5.4C: DEPENDENCIES & UPLOAD LIMITS

### 4.1 Explicit Multer Multipart Size Limits
- **Module:** `backend/src/documents/documents.module.ts`
- **Configuration:** Registered `MulterModule` with strict HTTP multipart constraints:
  ```typescript
  MulterModule.register({
    limits: {
      fileSize: 15 * 1024 * 1024, // 15 MB max per file
      files: 5,                   // Maximum 5 files per request
      fields: 20,                 // Maximum 20 non-file fields
      fieldNameSize: 100,         // Maximum field name length
    },
  })
  ```
- **Service Validation:** In `backend/src/documents/documents.service.ts`:
  - Rejects parsed size > 15 MB with `BadRequestException`.
  - Rejects empty/zero-byte payloads (`parsedSize <= 0`) with `BadRequestException`.

### 4.2 Safe Dependency Overrides
- **File:** `backend/package.json`
- **Overrides Registered:**
  ```json
  "overrides": {
    "tar": ">=7.5.21",
    "lodash": "^4.17.23",
    "braces": ">=3.0.4",
    "picomatch": ">=4.0.4",
    "tmp": ">=0.2.6",
    "glob": ">=10.5.0"
  }
  ```
- These overrides remediate High and Moderate vulnerabilities in transitive build/utility tools without disrupting runtime NestJS 10 framework packages.

### 4.3 Phase 5.4C Automated Verification Results
- **Test Script:** `scratch/test_phase5_4c_upload_limits.js`
- **Result:** **4 / 4 Passed (0 Failed)**
  ```
  === RUNNING PHASE 5.4C UPLOAD LIMITS TEST SUITE ===
    [PASS] Upload: Reject file size exceeding 15 MB limit (numeric bytes)
    [PASS] Upload: Reject file size exceeding 15 MB limit (string notation "50 MB")
    [PASS] Upload: Reject zero byte file (0 bytes)
    [PASS] Upload: Accept valid file within 15 MB limit (5 MB)

  === RESULTS: 4 passed, 0 failed ===
  ```

---

## 5. PHASE 5.4D: CRYPTOGRAPHIC IDENTIFIERS

### 5.1 Replacement of Predictable Pseudo-Random Generators
All instances of pseudo-random ID generation using `Math.random()` across clinical and financial modules have been replaced with cryptographically secure random primitives from Node.js `node:crypto` (`randomInt` and `randomBytes`).

| Service | Identifier | Legacy Generator | Remediated CSPRNG Implementation | Exact Pattern |
| :--- | :--- | :--- | :--- | :--- |
| **Billing** | Invoice `customId` | `Math.floor(100 + Math.random() * 900)` | `randomInt(100, 1000)` | `INV-###-######` |
| **Billing** | Payment `receiptNumber` | `Math.floor(1000 + Math.random() * 9000)` | `randomInt(1000, 10000)` | `REC-YYYYMMDD-####` |
| **Emergency** | Case `customId` | `Math.floor(1000 + Math.random() * 9000)` | `randomInt(1000, 10000)` | `EMG-####-####` |
| **IPD** | Admission / Bed / Room / Discharge | `Math.floor(100 + Math.random() * 900)` | `randomInt(100, 1000)` | `PREFIX-######-###` |
| **Consultations** | Consultation `customId` | `Math.floor(Math.random() * 900 + 100)` | `randomInt(100, 1000)` | `CNS-######-###` |
| **Ambulance** | Collision suffix | `Math.random().toString(36).slice(2, 6)` | `randomBytes(3).toString('hex').slice(0, 4)` | `AMB-...-####-XXXX` |
| **Insurance** | Claim & Patient suffix | `Math.random().toString(36).slice(2, 6)` | `randomBytes(3).toString('hex').slice(0, 4)` | `CLM-...-####-XXXX` |

### 5.2 Phase 5.4D Automated Verification Results
- **Test Script:** `scratch/test_phase5_4d_identifiers.js`
- **Result:** **5 / 5 Passed (0 Failed)**
  ```
  === RUNNING PHASE 5.4D CRYPTOGRAPHIC IDENTIFIER TEST SUITE ===
    [PASS] Billing: Generated invoice customId matches ^INV-\d{3,4}-\d{6}$
    [PASS] Emergency: Generated case customId matches ^EMG-\d{4}-\d{4}$
    [PASS] Billing: Generated payment receipt matches ^REC-\d{8}-\d{4}$
    [PASS] IPD: generateCustomId matches ^[A-Z]+-\d{6}-\d{3}$
    [PASS] Static audit: Verify no Math.random() in target dist services

  === RESULTS: 5 passed, 0 failed ===
  ```

---

## 6. FULL SYSTEM REGRESSION & BUILD VERIFICATION

To verify that the hardening changes introduced zero regressions into existing security subsystems, the entire suite of architectural, authentication, and RLS test suites was executed:

| Test Suite | Scope | Command | Assertions | Result |
| :--- | :--- | :--- | :---: | :---: |
| **Phase 5.4A Suite** | Multi-tenant patient/service isolation | `node scratch/test_phase5_4a_tenant_isolation.js` | 11 | **11/11 PASSED** |
| **Phase 5.4B Suite** | Infrastructure port bindings & env vars | `node scratch/test_phase5_4b_infrastructure.js` | 6 | **6/6 PASSED** |
| **Phase 5.4C Suite** | Multer upload limits & size bounds | `node scratch/test_phase5_4c_upload_limits.js` | 4 | **4/4 PASSED** |
| **Phase 5.4D Suite** | CSPRNG identifier generation & formats | `node scratch/test_phase5_4d_identifiers.js` | 5 | **5/5 PASSED** |
| **Phase 3.4 Pre-Auth** | Secure function `fn_auth_lookup_user` & anti-injection | `node scratch/test_preauth_lookup.js` | 23 | **23/23 PASSED** |
| **Phase 5.3 RLS Staging** | 45 RLS tables, 48 policies on `inbox_health_hms_test` | `node scratch/test_phase5_3_rls_integration.js` | 53 | **53/53 PASSED** |
| **Tenant Context ALS** | AsyncLocalStorage isolation & zero-trust invariants | `node scratch/test_tenant_context.js` | 28 | **28/28 PASSED** |
| **Backend Build** | NestJS 10 TypeScript compilation | `npm run build` (backend) | N/A | **0 ERRORS** |
| **Frontend Build** | Vite 8 production client bundle | `npm run build` (frontend) | N/A | **0 ERRORS** |

---

## 7. ADMINISTRATIVE DECISIONS & ROLLBACK PROCEDURES

### 7.1 Decision on Historical Git Commits
> [!IMPORTANT]
> **Git History Purging Requires Explicit Administrative Signoff:**
> - Running `git rm --cached` has untracked all sensitive dumps from the working tree and future commits.
> - However, Git commit history retains historical references to commit `0ed77e3`.
> - Completely removing historical commit blobs requires running `git-filter-repo` or BFG Repo-Cleaner, which will **rewrite all commit hashes** across the repository and invalidate existing commit IDs.
> - In accordance with the mandatory safety rules, **history rewriting was NOT performed**. An administrative decision on whether to rewrite history or keep the current clean commits is submitted for user review.

### 7.2 Rollback Instructions
If any Phase 5.4 change needs to be rolled back:
1. **Tenant Enforcement & Identifiers:**
   ```bash
   git checkout HEAD -- backend/src/ambulance backend/src/appointments backend/src/billing backend/src/consultations backend/src/documents backend/src/emergency backend/src/insurance backend/src/ipd
   cd backend && npm run build
   ```
2. **Infrastructure Configurations:**
   ```bash
   git checkout HEAD -- docker-compose.yml docker-compose.prod.yml
   ```
3. **Dependencies:**
   ```bash
   git checkout HEAD -- backend/package.json
   ```
4. **Tracked Backups (if re-tracking required):**
   ```bash
   git add scratch/backups
   ```

---

## 8. CONCLUSION & NEXT STEPS

Phases 5.4A, 5.4B, 5.4C, and 5.4D are **100% complete, fully verified, and regression-free**.
The system is ready for the next scheduled deployment phase or administrative review.


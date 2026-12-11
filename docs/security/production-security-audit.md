# PHASE 17 — PRODUCTION READINESS SECURITY AUDIT REPORT
**Healthcare Management System (HMS)**  
**Audit Status:** COMPLETE (READ-ONLY)  
**Date of Audit:** October 13, 2026  
**Auditor:** Senior Application Security Auditor & Full-Stack Security Specialist  
**Deliverable File:** `docs/cleanup-audit/22-production-security-audit.md`

---

## 1. Executive Summary & Audit Scope

This report presents the findings of an independent, comprehensive, read-only production security audit conducted on the Healthcare Management System (HMS) codebase. The audit evaluated the application against healthcare compliance and industry application security standards (HIPAA Security Rule, OWASP Top 10, NIST SP 800-53, CIS Benchmarks).

### 1.1 Evaluated Architecture
- **Backend Framework:** NestJS 10 (Node.js 24 / Express platform)
- **Primary Relational Store:** PostgreSQL with Prisma ORM and Row-Level Security (RLS)
- **Secondary Document Store:** MongoDB with Mongoose ODM (Dual-write / fallback data store)
- **Frontend Framework:** React 18 / TypeScript / Vite / Tailwind CSS
- **Authentication Model:** JWT (Paired short-lived Access Tokens + long-lived Refresh Tokens with SHA-256 session rotation)
- **Authorization Model:** 9 Canonical RBAC roles with hospital tenant scoping and ownership-level enforcement

### 1.2 Inspection Methodology
The audit was conducted strictly in **READ-ONLY** mode without modifying source code, altering configurations, executing intrusive attack scripts, or mutating database records. Every finding documented below is grounded in direct static analysis, configuration inspection, and dependency auditing.

---

## 2. Table of Findings Matrix

| Finding ID | Severity | Category | Description | Primary File Reference | Production Blocker? |
| :--- | :--- | :--- | :--- | :--- | :---: |
| **SEC-01** | **CRITICAL** | Authentication | Hardcoded Insecure Fallback JWT Secrets | `backend/src/config/configuration.ts#L34-L42` | **YES** |
| **SEC-02** | **CRITICAL** | Authorization / Tenancy | Unauthenticated First-Arrival Super Admin Bootstrapping | `backend/src/auth/auth.service.ts#L224-L280` | **YES** |
| **SEC-03** | **HIGH** | Authentication | Missing Rate Limiting / Brute-Force Throttling on Login | `backend/src/auth/auth.service.ts#L347-L415` | **YES** |
| **SEC-04** | **HIGH** | Data Privacy (PHI) | Client-Side JWT Storage in Browser `localStorage` (XSS Exposure) | `frontend/src/context/AuthContext.tsx#L471-L474` | **YES** |
| **SEC-05** | **HIGH** | Network Security | Missing Essential HTTP Security Headers (No Helmet / CSP / HSTS) | `backend/src/main.ts#L121-L126` | **YES** |
| **SEC-06** | **HIGH** | Tenancy / Isolation | Multi-Tenant & Patient Record Isolation Bypass in MongoDB Fallback | `backend/src/documents/documents.service.ts#L346-L351` | **YES** |
| **SEC-07** | **HIGH** | Data Durability / Architecture | Ephemeral `MongoMemoryServer` Fallback Risk in Production | `backend/src/main.ts#L18-L41` | **YES** |
| **SEC-08** | **HIGH** | Dependencies | High-Severity Denial of Service Flaws in `multer` Multipart Engine | `backend/package.json` (`multer` transitive) | **YES** |
| **SEC-09** | **MEDIUM** | Database / RLS | PostgreSQL Row-Level Security Superuser Bypass | `backend/src/database/prisma.service.ts#L90-L105` | **YES** |
| **SEC-10** | **MEDIUM** | Network Security | Database Transit Lacks Enforced TLS/SSL Encryption | `backend/.env.example` / `backend/.env` | **YES** |
| **SEC-11** | **MEDIUM** | Observability | Incomplete Health Check (`/api/health` Ignores PostgreSQL) | `backend/src/app.service.ts#L29-L52` | NO |
| **SEC-12** | **MEDIUM** | Network Security | Missing Express Reverse Proxy IP Trust (`trust proxy`) | `backend/src/main.ts#L110-L165` | NO |
| **SEC-13** | **MEDIUM** | Authentication | Client-Side Incomplete Refresh Token Integration | `frontend/src/context/AuthContext.tsx#L397-L474` | NO |
| **SEC-14** | **LOW** | Authentication | Legacy Plaintext Password Fallback Verification | `backend/src/auth/auth.service.ts#L399-L408` | NO |
| **SEC-15** | **LOW** | Architecture / Idempotency | Database Modification Side-Effects in Read Query (`GET /api/documents`) | `backend/src/documents/documents.service.ts#L187-L235` | NO |
| **SEC-16** | **LOW** | Dependencies | Transitive Critical/High Vulnerabilities in CLI/Build Tools | `backend/package.json` (via `@nestjs/cli`) | NO |
| **SEC-17** | **LOW** | Data Privacy (PHI) | Unencrypted PHI Details Stored in Audit Trail Logs | `backend/src/audit/audit.service.ts` | NO |

---

## 3. Detailed Audit Findings by Security Domain

### DOMAIN 1: Authentication & Token Lifecycle Management

#### Finding SEC-01: Hardcoded Insecure Fallback JWT Secrets
- **Severity:** CRITICAL
- **CWE:** CWE-798: Use of Hard-coded Credentials
- **Evidence / File Paths:**
  - `backend/src/config/configuration.ts#L34-L42`
  - `backend/src/auth/strategies/jwt.strategy.ts#L19-L20`
  - `backend/src/auth/auth.service.ts#L83-L91`
  - `backend/src/auth/auth.service.ts#L553-L555`
- **Observed Implementation:**
  The configuration service and JWT strategy declare static fallback secrets when `JWT_ACCESS_SECRET` or `JWT_REFRESH_SECRET` environment variables are undefined:
  ```typescript
  // backend/src/config/configuration.ts
  jwt: {
    secret: process.env.JWT_ACCESS_SECRET || 'dev-inbox-health-hms-access-secret-change-in-prod',
    refreshSecret: process.env.JWT_REFRESH_SECRET || 'dev-inbox-health-hms-refresh-secret-change-in-prod',
    ...
  }
  ```
- **Potential Impact:**
  If an operator deploys the application without setting `JWT_ACCESS_SECRET` or `JWT_REFRESH_SECRET` in the production environment, the server silently falls back to known strings committed to version control. An attacker can forge arbitrary JWT access tokens with `role: "super_admin"`, obtaining full unauthorized administrative control over all hospital records without authenticating.
- **Recommended Remediation:**
  1. Implement fail-fast startup assertion in `backend/src/main.ts` or `configuration.ts`.
  2. Throw a fatal error on server startup if `NODE_ENV === 'production'` and `JWT_ACCESS_SECRET` or `JWT_REFRESH_SECRET` is missing, shorter than 32 characters, or matches default development values.
- **Verification Steps:**
  1. Unset `JWT_ACCESS_SECRET` in `.env` and launch with `NODE_ENV=production`. Verify application immediately crashes and logs an explicit configuration failure before listening on any port.

---

#### Finding SEC-02: Unauthenticated First-Arrival Super Admin Bootstrapping
- **Severity:** CRITICAL
- **CWE:** CWE-306: Missing Authentication for Critical Function
- **Evidence / File Paths:**
  - `backend/src/auth/auth.service.ts#L224-L280`
  - `backend/src/auth/auth.controller.ts#L43-L47`
- **Observed Implementation:**
  `POST /api/auth/bootstrap/super-admin` is completely public and unauthenticated. The method checks `getBootstrapStatus()`:
  ```typescript
  pgSuperAdmin = await this.prisma.user.findFirst({
    where: {
      role: 'super_admin',
      status: 'Active',
      NOT: { email: { endsWith: '@demo.com' } },
    },
  });
  ```
  If no non-demo Super Admin exists in PostgreSQL or MongoDB, `status.hasSuperAdmin` returns `false`, allowing anyone who reaches the endpoint to register the institutional Super Admin account.
- **Potential Impact:**
  If a production database is seeded with demo accounts (which are blocked in production via `@demo.com` checks) or starts empty, the bootstrap endpoint remains open to the public internet. An external attacker scanning the API can claim root ownership of the hospital system before legitimate staff complete initial configuration.
- **Recommended Remediation:**
  1. Guard the bootstrap endpoint with an initialization secret token (e.g. `BOOTSTRAP_INITIAL_TOKEN`) passed in a header (`X-Bootstrap-Token`).
  2. Alternatively, require Super Admin provisioning via CLI script (`npm run seed:admin`) rather than an open HTTP route, or disable the route entirely when `NODE_ENV === 'production'`.
- **Verification Steps:**
  1. Call `POST /api/auth/bootstrap/super-admin` without a token. Verify it returns `403 Forbidden` or `404 Not Found` when deployed in production mode.

---

#### Finding SEC-03: Missing Rate Limiting / Brute-Force Throttling on Login
- **Severity:** HIGH
- **CWE:** CWE-307: Improper Restriction of Excessive Authentication Attempts
- **Evidence / File Paths:**
  - `backend/src/auth/auth.service.ts#L347-L415`
  - `backend/src/auth/auth.controller.ts#L80-L86`
- **Observed Implementation:**
  The `AuthService` implements IP/email based rate-limiting (`checkRateLimit`) for `forgotPassword()`, `verifyResetToken()`, and `resetPassword()`. However, `login()` contains no call to `checkRateLimit` or throttler guard.
- **Potential Impact:**
  Attackers can execute high-volume dictionary attacks, credential stuffing, and brute-force password guessing against physician, nurse, and administrator accounts without experiencing delays, lockouts, or rate limits.
- **Recommended Remediation:**
  1. Integrate `@nestjs/throttler` globally and apply strict throttler guards to `POST /api/auth/login` (e.g., maximum 5 failed attempts per IP/account window of 15 minutes).
  2. Implement progressive exponential backoff or temporary account locking upon consecutive failed authentications.
- **Verification Steps:**
  1. Send 10 rapid incorrect login requests to `/api/auth/login`. Verify the server responds with `429 Too Many Requests` after threshold is exceeded.

---

#### Finding SEC-04: Client-Side JWT Storage in Browser `localStorage`
- **Severity:** HIGH
- **CWE:** CWE-922: Insecure Storage of Sensitive Information
- **Evidence / File Paths:**
  - `frontend/src/context/AuthContext.tsx#L218-L220`
  - `frontend/src/context/AuthContext.tsx#L395-L399`
  - `frontend/src/context/AuthContext.tsx#L471-L474`
- **Observed Implementation:**
  Both JWT access tokens (`inbox_hms_access_token`) and refresh tokens (`inbox_hms_refresh_token`) are stored in browser `localStorage`.
- **Potential Impact:**
  Any Cross-Site Scripting (XSS) vulnerability in frontend components or third-party dependencies can read `localStorage` synchronously, exfiltrating patient/physician session credentials directly to an attacker-controlled endpoint. Under HIPAA, patient session exfiltration represents a serious security incident.
- **Recommended Remediation:**
  1. Transition refresh token handling to `HttpOnly`, `Secure`, `SameSite=Strict` cookies issued by the backend.
  2. Maintain access tokens strictly in JavaScript memory (`AuthContext` state), using the HttpOnly cookie to automatically fetch new access tokens upon page reload or expiration.
- **Verification Steps:**
  1. Inspect browser storage after login. Verify that `localStorage` contains no JWT credentials and cookies carry `HttpOnly; Secure; SameSite=Strict`.

---

#### Finding SEC-05: Client-Side Incomplete Refresh Token Integration
- **Severity:** MEDIUM
- **CWE:** CWE-613: Insufficient Session Expiration Handling
- **Evidence / File Paths:**
  - `frontend/src/context/AuthContext.tsx#L397-L474`
  - `backend/src/auth/auth.controller.ts#L89-L101`
- **Observed Implementation:**
  While the backend implements full refresh token rotation (`POST /api/auth/refresh`), the frontend saves `inbox_hms_refresh_token` to `localStorage` but never issues a request to `/api/auth/refresh`. When the 15-minute access token expires, API requests fail with 401 without an automatic background refresh.
- **Potential Impact:**
  Degraded user experience and potential clinical workflow disruption: clinicians completing charting or reviewing emergency cases will face abrupt session termination after 15 minutes, risking unsaved clinical notes.
- **Recommended Remediation:**
  1. Implement an HTTP request interceptor on the frontend (in `api.ts` or fetch wrapper) that catches 401 responses, executes a silent `/api/auth/refresh`, updates the in-memory access token, and transparently retries the original request.
- **Verification Steps:**
  1. Simulate an expired access token and verify that subsequent API calls succeed seamlessly via background token refresh.

---

#### Finding SEC-06: Legacy Plaintext Password Fallback Verification
- **Severity:** LOW
- **CWE:** CWE-256: Plaintext Storage of a Password
- **Evidence / File Paths:**
  - `backend/src/auth/auth.service.ts#L399-L408`
  - `backend/src/auth/auth.service.ts#L1131-L1138`
- **Observed Implementation:**
  During login and password changes, if `passwordHash` does not start with `$2`, the code falls back to direct plaintext string comparison before hashing:
  ```typescript
  if (pgUser.passwordHash.startsWith('$2')) {
    isPasswordValid = await bcrypt.compare(dto.password, pgUser.passwordHash);
  } else {
    isPasswordValid = dto.password === pgUser.passwordHash;
    if (isPasswordValid) {
      // Re-hash and save
    }
  }
  ```
- **Potential Impact:**
  While designed as a migration bridge to upgrade legacy database records, supporting plaintext passwords in authentication code creates a risk if unhashed passwords ever enter the database through manual DB updates or migration errors.
- **Recommended Remediation:**
  1. Remove plaintext comparison logic once initial migration is verified.
  2. Mandate that all records in `User` table strictly contain valid bcrypt hashes (`$2a$` or `$2b$`).
- **Verification Steps:**
  1. Run query `SELECT count(*) FROM "User" WHERE NOT "passwordHash" LIKE '$2%';`. Verify count is 0.

---

### DOMAIN 2: Multi-Tenancy, RBAC & Data Isolation

#### Finding SEC-07: Multi-Tenant & Patient Record Isolation Bypass in MongoDB Fallback
- **Severity:** HIGH
- **CWE:** CWE-639: Authorization Bypass Through User-Controlled Key
- **Evidence / File Paths:**
  - `backend/src/documents/documents.service.ts#L346-L351`
  - `backend/src/emergency/emergency.service.ts#L178-L183`
- **Observed Implementation:**
  While the PostgreSQL/Prisma query paths strictly enforce hospital tenant checks (`doc.hospitalId !== user.hospitalId`) and patient checks (`doc.patientId !== patientId`), the MongoDB fallback code branches omit these validations in individual record lookups:
  ```typescript
  // backend/src/documents/documents.service.ts
  if (this.docModel) {
    const doc = await this.docModel.findById(id).exec();
    if (!doc) {
      throw new NotFoundException(`Document '${id}' not found`);
    }
    return this.formatDocument(doc); // NO hospitalId or patientId check!
  }
  ```
- **Potential Impact:**
  If PostgreSQL experiences downtime or a service falls back to MongoDB, any authenticated user (including a patient or rival hospital staff) can query `GET /api/documents/:id` or `GET /api/emergency/:id` and access medical records belonging to other patients and other hospital tenants.
- **Recommended Remediation:**
  1. Add identical tenant and patient ownership validation guards in the Mongoose retrieval block before returning document objects.
- **Verification Steps:**
  1. Disable PostgreSQL connection and attempt to fetch another tenant's document ID using a different tenant's credentials. Verify request returns `403 Forbidden`.

---

#### Finding SEC-08: PostgreSQL Row-Level Security Superuser Bypass
- **Severity:** MEDIUM
- **CWE:** CWE-250: Execution with Unnecessary Privileges
- **Evidence / File Paths:**
  - `backend/src/database/prisma.service.ts#L90-L105`
  - `backend/prisma/apply_rls.sql`
- **Observed Implementation:**
  In `backend/src/database/prisma.service.ts`, `withTenantContext` sets `SET LOCAL ROLE app_user;`. However, the code wraps the role switch in a silent try/catch block:
  ```typescript
  try {
    await prisma.$executeRawUnsafe(`SET LOCAL ROLE app_user;`);
  } catch (roleError: any) {
    // If app_user role does not exist, proceed without failing
  }
  ```
  Furthermore, Prisma connects using the `DATABASE_URL` credentials, which in standard installations is the superuser `postgres`. PostgreSQL natively bypasses Row Level Security for superusers unless `FORCE ROW LEVEL SECURITY` is applied to every table.
- **Potential Impact:**
  If an application bug or unauthenticated raw SQL query bypasses application-level filtering, PostgreSQL RLS will not prevent cross-tenant data leakage because the connection is running as superuser or role switching silently failed.
- **Recommended Remediation:**
  1. Ensure a dedicated non-superuser database role (`hms_app`) is created and assigned as owner of the tables.
  2. Apply `ALTER TABLE "<TableName>" FORCE ROW LEVEL SECURITY;` to all tenant-scoped tables.
  3. Ensure `withTenantContext` throws an unhandled error if `SET LOCAL ROLE` fails rather than silently proceeding.
- **Verification Steps:**
  1. Connect with the production application DB user and execute `SELECT * FROM "Patient";` without setting `app.current_hospital_id`. Verify 0 rows are returned.

---

#### Finding SEC-09: Database Modification Side-Effects in Read Query (`GET /api/documents`)
- **Severity:** LOW
- **CWE:** CWE-400: Uncontrolled Resource Consumption / State Modification on GET
- **Evidence / File Paths:**
  - `backend/src/documents/documents.service.ts#L187-L235`
  - `backend/src/documents/documents.service.ts#L244`
- **Observed Implementation:**
  In `listDocuments()`, line 244 calls `await this.ensureDefaultDocuments(hospitalId);`. This method queries whether documents exist for the hospital, and if zero exist, it writes a new synthetic patient record into the database:
  ```typescript
  if (count === 0) {
    patient = await this.prisma.patient.create({ ... });
    await this.prisma.hospitalDocumentMeta.create({ ... });
  }
  ```
- **Potential Impact:**
  HTTP `GET` requests must be safe and idempotent according to RFC 7231. Performing database writes during a `GET` request can create unexpected database transactions, trigger audit log noise, and cause race conditions if multiple concurrent read requests arrive simultaneously for a newly created hospital.
- **Recommended Remediation:**
  1. Remove `ensureDefaultDocuments` from the `listDocuments` read query path.
  2. Move default document seeding exclusively to explicit database migration/seed scripts or hospital onboarding services.
- **Verification Steps:**
  1. Issue `GET /api/documents` on an empty hospital tenant. Verify no records are inserted into `Patient` or `HospitalDocumentMeta`.

---

### DOMAIN 3: Network Security, Security Headers & Reverse Proxy Configuration

#### Finding SEC-10: Missing Essential HTTP Security Headers (No Helmet / CSP / HSTS)
- **Severity:** HIGH
- **CWE:** CWE-1021: Improper Restriction of Rendered UI Layers or Frames / CWE-693: Protection Mechanism Failure
- **Evidence / File Paths:**
  - `backend/src/main.ts#L121-L126`
- **Observed Implementation:**
  The backend server relies on a minimal manual middleware function for headers:
  ```typescript
  app.use((_req: any, res: any, next: any) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-XSS-Protection', '1; mode=block');
    next();
  });
  ```
  The application does NOT install or utilize `helmet`. The following industry-standard protective headers are absent:
  - `Content-Security-Policy` (CSP)
  - `Strict-Transport-Security` (HSTS)
  - `X-Frame-Options` (Clickjacking protection)
  - `Referrer-Policy`
  - `Permissions-Policy`
- **Potential Impact:**
  1. Clickjacking attacks: Malicious sites can embed the HMS portal in transparent `<iframe>` layers and trick hospital administrators into executing actions.
  2. Protocol downgrade attacks: Without HSTS, initial HTTP requests are vulnerable to SSL-stripping man-in-the-middle attacks.
  3. XSS amplification: Without a strict CSP, injected inline scripts or external resource loads cannot be restricted by browser security policies.
- **Recommended Remediation:**
  1. Install and register `helmet`: `app.use(helmet({ contentSecurityPolicy: false }))` (or configure appropriate CSP for API/frontend).
  2. Set `X-Frame-Options: DENY` or `SAMEORIGIN`.
  3. Set `Strict-Transport-Security: max-age=31536000; includeSubDomains; preload`.
- **Verification Steps:**
  1. Issue a `curl -I http://localhost:5000/api/health` request and verify that `X-Frame-Options`, `Strict-Transport-Security`, and `Referrer-Policy` headers are returned.

---

#### Finding SEC-11: Database Transit Lacks Enforced TLS/SSL Encryption
- **Severity:** MEDIUM
- **CWE:** CWE-319: Cleartext Transmission of Sensitive Information
- **Evidence / File Paths:**
  - `backend/.env.example`
  - `backend/.env`
- **Observed Implementation:**
  The `DATABASE_URL` configuration strings in `.env` and `.env.example` connect via cleartext TCP without SSL mode:
  ```env
  DATABASE_URL="postgresql://postgres:postgres@127.0.0.1:5432/inbox_health_hms?schema=public"
  ```
  Similarly, `MONGODB_URI` defaults to unencrypted `mongodb://localhost:27017/inbox_health_hms`.
- **Potential Impact:**
  When deployed in multi-node cloud environments (AWS ECS, Kubernetes, GCP Cloud Run) where database engines run on separate VMs or managed database clusters (AWS RDS, Supabase, Neon), unencrypted database connections expose patient health data (ePHI), credentials, and medical notes to internal network sniffers and packet captures.
- **Recommended Remediation:**
  1. Append `?sslmode=require` (or `sslmode=verify-full`) to PostgreSQL connection strings in production.
  2. Require `tls=true` for production MongoDB connection strings.
- **Verification Steps:**
  1. Attempt connection using unencrypted protocol against an SSL-enforced database cluster and verify connection is rejected unless TLS is active.

---

#### Finding SEC-12: Missing Express Reverse Proxy IP Trust (`trust proxy`)
- **Severity:** MEDIUM
- **CWE:** CWE-350: Reliance on Reverse DNS Resolution or Unverified IP Headers
- **Evidence / File Paths:**
  - `backend/src/main.ts#L110-L165`
- **Observed Implementation:**
  The Express underlying application does not call `app.set('trust proxy', 1)`.
- **Potential Impact:**
  When running behind production reverse proxies, load balancers, or Cloudflare/AWS ALB:
  1. `req.ip` returns the load balancer's private IP rather than the true client IP.
  2. Rate limiting mechanisms in `auth.service.ts` will group all hospital users into a single IP bucket, causing unexpected lockouts or permitting malicious IP spoofing via crafted headers.
- **Recommended Remediation:**
  1. Add `(app.getHttpAdapter().getInstance()).set('trust proxy', 1);` in `backend/src/main.ts`.
- **Verification Steps:**
  1. Inspect incoming request IP behind a test proxy sending `X-Forwarded-For: 203.0.113.195`. Verify the controller receives `203.0.113.195` as `req.ip`.

---

### DOMAIN 4: Infrastructure, Database Durability & Operations

#### Finding SEC-13: Ephemeral `MongoMemoryServer` Fallback Risk in Production
- **Severity:** HIGH
- **CWE:** CWE-703: Improper Check or Handling of Exceptional Conditions
- **Evidence / File Paths:**
  - `backend/src/main.ts#L18-L41`
- **Observed Implementation:**
  On startup, `ensureMongoRunning()` tests whether port 27017 is open. If unreachable, it boots an in-memory database:
  ```typescript
  if (!isPortOpen) {
    const { MongoMemoryServer } = await import('mongodb-memory-server');
    logger.log('Starting local MongoMemoryServer on port 27017...');
    await MongoMemoryServer.create({ ... });
  }
  ```
  There is no check evaluating `process.env.NODE_ENV !== 'production'`.
- **Potential Impact:**
  If a production MongoDB cluster experiences network partition or configuration error during deployment, the production backend will automatically boot an ephemeral in-memory database. The backend will appear operational, but any consultation, patient intake, or IPD vital recorded will be stored in process RAM and permanently lost upon container restart.
- **Recommended Remediation:**
  1. Restrict `MongoMemoryServer` strictly to `NODE_ENV === 'development'` or `test`.
  2. In production, fail immediately with an unhandled rejection if the configured database cluster cannot be reached.
- **Verification Steps:**
  1. Set `NODE_ENV=production` with MongoDB unreachable. Verify application exits with code 1 rather than starting `MongoMemoryServer`.

---

#### Finding SEC-14: Incomplete Health Check (`/api/health` Ignores PostgreSQL)
- **Severity:** MEDIUM
- **CWE:** CWE-754: Improper Check for Unusual or Exceptional Conditions
- **Evidence / File Paths:**
  - `backend/src/app.service.ts#L29-L52`
- **Observed Implementation:**
  The health check endpoint queries Mongoose connection state:
  ```typescript
  const mongoStatus = this.mongoConnection?.readyState === 1 ? 'connected' : 'disconnected';
  ```
  The method completely ignores `PrismaService` and PostgreSQL status.
- **Potential Impact:**
  Because PostgreSQL is the primary transactional store for user credentials, patients, appointments, billing, and prescriptions, a total PostgreSQL outage will go undetected by container orchestrators (Kubernetes liveness/readiness probes, AWS target group health checks). Traffic will continue to be routed to unhealthy containers.
- **Recommended Remediation:**
  1. Add a lightweight query in `getHealth()`: `await this.prisma.$queryRaw\`SELECT 1\`;`.
  2. Mark health check status as `degraded` or `error` with HTTP status `503 Service Unavailable` if PostgreSQL fails.
- **Verification Steps:**
  1. Stop PostgreSQL service while backend is running. Query `GET /api/health`. Verify it returns `503 Service Unavailable`.

---

### DOMAIN 5: Dependency Vulnerability Audit

#### Finding SEC-15: High Severity Denial of Service Flaws in `multer` Multipart Engine
- **Severity:** HIGH
- **CWE:** CWE-400: Uncontrolled Resource Consumption / CWE-248: Uncaught Exception
- **Evidence / File Paths:**
  - `backend/package.json`
  - Transitive dependency under `@nestjs/platform-express` (`node_modules/multer`)
- **Observed Implementation:**
  `npm audit` identified 8 advisories in installed version of `multer` (`<=2.2.0`), including:
  - GHSA-wc9g-mqfw-jrwm (DoS via crafted multipart field names, CVSS 7.5)
  - GHSA-535w-7cp7-47q4 (DoS via oversized array index in field names, CVSS 7.5)
  - GHSA-72gw-mp4g-v24j (DoS via deeply nested field names, CVSS 7.5)
  - GHSA-v52c-386h-88mc (Resource exhaustion via incomplete cleanup)
- **Potential Impact:**
  An attacker can send malicious multipart requests to document upload endpoints, causing Node.js event loop starvation, unhandled process crashes, or memory exhaustion on the backend server.
- **Recommended Remediation:**
  1. Update `@nestjs/platform-express` and multer dependencies to patched releases or implement explicit file size and field limit options in file upload interceptors.
- **Verification Steps:**
  1. Run `npm audit` in `backend/` after package updates and confirm 0 high-severity vulnerabilities in `multer`.

---

#### Finding SEC-16: Transitive Critical/High Vulnerabilities in CLI/Build Tools
- **Severity:** LOW
- **CWE:** CWE-770: Allocation of Resources Without Limits
- **Evidence / File Paths:**
  - `backend/package.json` (devDependencies)
  - `node-tar` vulnerabilities via `@nestjs/cli` -> `@angular-devkit/schematics-cli`
- **Observed Implementation:**
  `npm audit` reports 1 Critical and multiple High advisories on `tar` (`<=7.5.20`).
- **Potential Impact:**
  Because these dependencies reside within development tooling (`@nestjs/cli`), they do not execute in the production runtime if production builds are executed in isolated build stages and deployed with `npm ci --omit=dev`. However, local development environments or CI pipelines un-tarring untrusted archives remain vulnerable.
- **Recommended Remediation:**
  1. Upgrade `@nestjs/cli` to the latest version.
  2. In production Dockerfiles, ensure `NODE_ENV=production npm ci --omit=dev` is used to prevent shipping dev dependencies into production images.
- **Verification Steps:**
  1. Inspect production deployment container image. Verify `@nestjs/cli` and `tar` are absent from `node_modules`.

---

### DOMAIN 6: Information Disclosure & Logging

#### Finding SEC-17: Plaintext Protected Health Information (PHI) in Audit Trail Logs
- **Severity:** LOW
- **CWE:** CWE-532: Insertion of Sensitive Information into Log File
- **Evidence / File Paths:**
  - `backend/src/emergency/emergency.service.ts#L48-L54`
  - `backend/src/documents/documents.service.ts#L101-L105`
  - `backend/src/database/schema.prisma#L240-L260`
- **Observed Implementation:**
  The application successfully excludes passwords, tokens, and secret keys from logs. Stack traces are properly withheld from clients via `HttpExceptionFilter`. However, the `AuditLog` table stores full patient names, triage complaints, and clinical document titles in cleartext `details` column:
  ```typescript
  details: `Uploaded '${created.title}' (${category}) for patient ${patientFullName}`,
  ```
- **Potential Impact:**
  Under HIPAA § 164.312(a)(2)(iv), audit logs containing identifiable electronic Protected Health Information (ePHI) require rigorous encryption at rest and strict role-based access control. Unrestricted database access to audit logs could leak patient medical conditions.
- **Recommended Remediation:**
  1. Ensure the PostgreSQL volume and audit log tables are encrypted at rest.
  2. Reference anonymized patient identifiers (e.g. `Patient ID: P001`) in audit logs rather than full patient names and clinical complaint summaries where possible.
- **Verification Steps:**
  1. Verify audit log database columns use storage-level encryption (e.g., AWS RDS KMS encryption).

---

## 4. Production Blockers

The following items **MUST** be resolved prior to deploying this Healthcare Management System to a staging or production environment with real clinical users or patient data:

1. **[BLOCKER 1 - SEC-01] Remove Insecure Default Fallback JWT Secrets**:
   The application must abort startup immediately if production environment variables for JWT secrets are not provided. Hardcoded strings must be removed from code.
2. **[BLOCKER 2 - SEC-02] Secure Initial Super Admin Bootstrapping**:
   The unauthenticated `POST /api/auth/bootstrap/super-admin` route must be protected by a one-time bootstrap token or moved to an administrative CLI task.
3. **[BLOCKER 3 - SEC-03] Implement Rate Limiting on `POST /api/auth/login`**:
   Brute-force protection must be enforced on user authentication endpoints.
4. **[BLOCKER 4 - SEC-04] Secure Client-Side Session Storage**:
   JWT tokens must be removed from `localStorage`. Transition refresh token handling to HttpOnly cookies to protect clinical accounts from XSS credential theft.
5. **[BLOCKER 5 - SEC-05] Install and Configure Helmet Security Headers**:
   Configure HSTS, Clickjacking protection (`X-Frame-Options: SAMEORIGIN`), and Content Security Policy headers.
6. **[BLOCKER 6 - SEC-07] Disable `MongoMemoryServer` in Production**:
   Prevent volatile in-memory fallback instances from starting during production database connection disruptions.
7. **[BLOCKER 7 - SEC-06] Enforce Tenant Isolation in MongoDB Fallback Lookups**:
   Add tenant and patient ownership validation to Mongoose `findById` queries in emergency and documents services.
8. **[BLOCKER 8 - SEC-10] Enforce Database TLS/SSL Mode**:
   Configure production `DATABASE_URL` with `sslmode=require` to prevent unencrypted transmission of healthcare records.

---

## 5. Items Requiring Manual Operational Confirmation

The following security controls rely on deployment infrastructure and cannot be verified solely from code repository inspection:

1. **PostgreSQL Database Server-Side TLS Configuration**:
   Confirm that the production PostgreSQL instance enforces SSL connections (`ssl = on` in `postgresql.conf` and `hostssl` in `pg_hba.conf`).
2. **Database Storage Encryption at Rest**:
   Confirm that underlying block storage (AWS EBS, RDS KMS, GCP Persistent Disk) is encrypted with AES-256 for all PostgreSQL and MongoDB volumes.
3. **Environment Secrets Management**:
   Confirm that production environment variables are injected via secure secret managers (AWS Secrets Manager, HashiCorp Vault, Kubernetes Secrets) rather than plaintext `.env` files on disk.
4. **WAF & Reverse Proxy Configuration**:
   Confirm that an edge Web Application Firewall (AWS WAF, Cloudflare) is active in front of the application domain to mitigate distributed DDoS and Layer 7 attacks.
5. **DNS & SSL/TLS Certificates**:
   Confirm that valid TLS 1.3 certificates are provisioned for all production domain endpoints with automated ACME renewal.

---

## 6. Prioritized Remediation Roadmap

### Phase 1: Immediate Critical Fixes (Pre-Deployment)
- Implement environment startup validation in `backend/src/main.ts` ensuring secrets are present and meet complexity thresholds.
- Protect `/api/auth/bootstrap/super-admin` with a mandatory pre-shared bootstrap secret.
- Apply `@nestjs/throttler` rate limiting to `POST /api/auth/login`.
- Restrict `MongoMemoryServer` execution strictly to `NODE_ENV !== 'production'`.
- Install `helmet` and configure HSTS and clickjacking protection headers.

### Phase 2: High & Medium Fixes (Hardening Sprint)
- Refactor frontend authentication to use `HttpOnly; Secure; SameSite=Strict` cookies for refresh tokens.
- Add automatic silent token refresh interceptor on frontend 401 responses.
- Add tenant and patient checks to MongoDB fallback methods in `emergency.service.ts` and `documents.service.ts`.
- Expand `/api/health` to execute a live query against PostgreSQL via Prisma.
- Configure `trust proxy` in Express.

### Phase 3: Operational Hardening & Dependency Upgrades
- Update `@nestjs/platform-express` and `multer` to resolve multipart upload DoS vulnerabilities.
- Configure dedicated non-superuser PostgreSQL role (`hms_app`) and enforce `FORCE ROW LEVEL SECURITY`.
- Remove legacy plaintext password verification fallback from `auth.service.ts`.
- Relocate default document creation out of `GET /api/documents` into migration scripts.

---

## 7. Audit Conclusion

The Healthcare Management System demonstrates strong foundational security architecture in its primary PostgreSQL / Prisma pipeline, featuring role-based access control (RBAC) across 9 canonical roles, fine-grained patient data isolation, and comprehensive audit logging.

However, several high-impact configuration, credential management, and error fallback gaps—most notably hardcoded fallback JWT secrets, unauthenticated Super Admin bootstrapping, absence of login rate limiting, and unvalidated MongoDB fallback paths—must be remediated before the platform is approved for production deployment with real patient Protected Health Information (PHI).

Execution of the Phase 1 and Phase 2 remediation plan detailed above will bring the platform into alignment with production healthcare security standards.


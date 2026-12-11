# PHASE 18 — PRODUCTION SECURITY BLOCKER REMEDIATION PLAN
**Healthcare Management System (HMS)**  
**Document ID:** `docs/cleanup-audit/23-phase18-remediation-plan.md`  
**Status:** APPROVED FOR IMPLEMENTATION  
**Date:** October 13, 2026  
**Auditor & Implementation Lead:** Senior Full-Stack Security Engineer & Production Architect  

---

## 1. Executive Summary & Remediation Scope

Based on the independent security audit documented in [`docs/cleanup-audit/22-production-security-audit.md`](file:///c:/Users/MEET%20PATEL/OneDrive/Desktop/Healthcare-Management-Latest-Phase-5-Full/docs/cleanup-audit/22-production-security-audit.md), eight (8) high-priority production blockers were identified across authentication, authorization, multi-tenant isolation, network transport, and infrastructure reliability.

This document establishes the formal **Remediation Plan** for Phase 18. Each blocker has been independently inspected in the live codebase, its blast radius evaluated, and its exact code-change specification designed to prevent regressions across the 686 automated assertions and 14 clinical frontend modules.

### Scope of Remediated Production Blockers

| Blocker ID | Severity | Category | Target Component | Core Security Vulnerability |
| :--- | :--- | :--- | :--- | :--- |
| **SEC-01** | **CRITICAL** | Authentication | `configuration.ts`, `jwt.strategy.ts`, `auth.service.ts` | Insecure hardcoded fallback JWT secrets permit arbitrary token forgery |
| **SEC-02** | **CRITICAL** | Authorization | `auth.controller.ts`, `auth.service.ts` | Public unauthenticated first-arrival root Super Admin account creation |
| **SEC-03** | **HIGH** | Authentication | `auth.service.ts`, `auth.controller.ts` | Lack of rate limiting on `POST /api/auth/login` allows brute-force attacks |
| **SEC-04** | **HIGH** | Session Security | `AuthContext.tsx`, `apiClient.ts`, `auth.service.ts` | Token storage in `localStorage` vulnerable to XSS exfiltration; missing renewal |
| **SEC-05** | **HIGH** | Network Security | `main.ts` | Absence of Helmet security headers (missing CSP, HSTS, X-Frame-Options) |
| **SEC-06** | **HIGH** | Multi-Tenancy | `documents.service.ts`, `emergency.service.ts` | Mongoose fallback paths lack hospital tenant and patient isolation checks |
| **SEC-07** | **HIGH** | Data Durability | `main.ts` (`ensureMongoRunning`) | In-memory `MongoMemoryServer` boot in production masks database outages |
| **SEC-10** | **MEDIUM** | Network Security | `prisma.service.ts`, `.env.example`, `.env` | Cleartext PostgreSQL database transit without enforced TLS/SSL mode |

---

## 2. In-Depth Blocker Analysis & Remediation Specifications

---

### SEC-01 — Hardcoded Fallback JWT Secrets & Production Validation

#### 1. Code Verification Status
- **Status:** **CONFIRMED PRESENT**
- **Inspected Files:**
  - `backend/src/config/configuration.ts` (lines 33–42)
  - `backend/src/auth/strategies/jwt.strategy.ts` (lines 18–21)
  - `backend/src/auth/auth.service.ts` (lines 88–91, lines 553–556)
- **Vulnerability Manifestation:**
  In all three locations, when `JWT_ACCESS_SECRET` or `JWT_REFRESH_SECRET` is undefined, the application silently defaults to `'dev-inbox-health-hms-access-secret-change-in-prod'` and `'dev-inbox-health-hms-refresh-secret-change-in-prod'`.

#### 2. Affected Callers, Modules & Environments
- **Modules:** `AuthModule`, `JwtStrategy`, `AuthService`, `ConfigModule`.
- **Environments:** Critical in `NODE_ENV=production`; tolerated with warning in `development`/`test`.
- **Existing Tests:** All authentication suites (`test_bug02_profile_auth.js`, priority integration suites) depend on JWT issuance and signature validation.

#### 3. Security & Operational Implications
- **Token Invalidation Risk:** Changing secrets invalidates all previously issued active JWT tokens.
- **Lockout Prevention:** In development and test runs, fallback secrets must remain functional unless explicit environment variables are passed. In production, startup must fail immediately if secrets are absent, default, or shorter than 32 characters.
- **Log Hygiene:** Secret values must never be logged or echoed during validation checks.

#### 4. Technical Implementation Specification
1. In `backend/src/config/configuration.ts`:
   - Create a helper `validateJwtSecret(envKey, secret, isProd)`:
     - If `isProd`: throw a `FatalConfigurationError` if `secret` is undefined, matches the dev fallback string, or is less than 32 characters (`secret.length < 32`).
     - If non-prod: use default dev secret if missing, emitting a console warning.
2. In `backend/src/auth/strategies/jwt.strategy.ts`:
   - Eliminate hardcoded string fallback. Read `configService.getOrThrow<string>('jwt.accessSecret')`.
3. In `backend/src/auth/auth.service.ts`:
   - Eliminate hardcoded string fallbacks in `generateTokens()` and `refresh()`. Read `this.configService.getOrThrow<string>('jwt.refreshSecret')`.

#### 5. Verification & Regression Test Plan
- **Test 1.1 (Production Crash on Default):** Set `NODE_ENV=production` without secrets. Verify server throws fatal configuration exception and terminates with exit code 1.
- **Test 1.2 (Production Crash on Weak Secret):** Set `NODE_ENV=production` and `JWT_ACCESS_SECRET="short-secret"`. Verify server rejects startup due to `< 32` characters.
- **Test 1.3 (Production Success on Strong Secret):** Set 64-character high-entropy secret. Verify server starts and issues valid signed tokens.
- **Test 1.4 (Development Backward Compatibility):** Run in development mode without secrets. Verify normal operation is preserved.

---

### SEC-02 — Unauthenticated First-Arrival Super Admin Bootstrapping

#### 1. Code Verification Status
- **Status:** **CONFIRMED PRESENT**
- **Inspected Files:**
  - `backend/src/auth/auth.controller.ts` (lines 42–53)
  - `backend/src/auth/auth.service.ts` (lines 224–280, 290–340)
  - `frontend/src/components/auth/FirstTimeSetupPage.tsx` (lines 106–125)
- **Vulnerability Manifestation:**
  `POST /api/auth/bootstrap/super-admin` is completely open without an authorization header or token. If `hasSuperAdmin` evaluates to `false` (which occurs if only `@demo.com` accounts exist or the database is unseeded), any arbitrary caller can provision root institutional Super Admin access.

#### 2. Affected Callers, Modules & Environments
- **Modules:** `AuthModule`, `AuthController`, `AuthService`.
- **Frontend Caller:** `FirstTimeSetupPage.tsx`, `AuthContext.tsx` (`checkBootstrapStatus`).
- **Existing Tests:** Phase 2 and regression suites test public authentication paths (`test_bug03_routes.js`).

#### 3. Security & Operational Implications
- **Race Condition:** Two concurrent requests could check `getBootstrapStatus()` simultaneously and both attempt to register accounts.
- **Single-Use Guard:** The bootstrapping capability must be strictly one-time, atomic, and guarded by an administrative secret token (`BOOTSTRAP_TOKEN`).
- **Token Hygiene:** The token must never be logged or echoed in HTTP responses.

#### 4. Technical Implementation Specification
1. In `backend/src/auth/dto/auth.dto.ts`:
   - Add optional `@IsOptional() @IsString() bootstrapToken?: string;` to `BootstrapSuperAdminDto`.
2. In `backend/src/auth/auth.controller.ts` & `backend/src/auth/auth.service.ts`:
   - Require `BOOTSTRAP_TOKEN` validation when configured in environment or in `NODE_ENV=production`:
     - Inspect `req.headers['x-bootstrap-token'] || dto.bootstrapToken`.
     - Reject with `403 Forbidden` if missing or non-matching.
   - Enforce **Atomic Concurrency Protection**:
     - Wrap Super Admin creation inside a serializable Prisma transaction (`prisma.$transaction(async (tx) => { ... })`).
     - Re-query existing Super Admin accounts inside the transaction with a row lock (`SELECT id FROM "User" WHERE role = 'super_admin' AND "isActive" = true FOR UPDATE`).
     - If any non-demo active Super Admin already exists, immediately throw `ForbiddenException('Super Admin already configured. Setup has already been completed.')`.
   - Provide an administrative CLI command (`npm --prefix backend run bootstrap:admin`) allowing server administrators to initialize root accounts directly from the server shell without exposing endpoints to the internet.
3. In `frontend/src/components/auth/FirstTimeSetupPage.tsx`:
   - Provide an optional `Setup Authorization Key` input field that passes `x-bootstrap-token` when required.

#### 5. Verification & Regression Test Plan
- **Test 2.1 (Unauthorized Rejection in Prod):** Call `POST /api/auth/bootstrap/super-admin` without token when `BOOTSTRAP_TOKEN` is set. Verify `403 Forbidden`.
- **Test 2.2 (Invalid Token Rejection):** Call with invalid token. Verify `403 Forbidden`.
- **Test 2.3 (Atomic Concurrent Execution):** Execute 5 simultaneous requests with valid tokens and different emails. Verify exactly 1 succeeds and 4 receive `403 Forbidden` / `409 Conflict`.
- **Test 2.4 (Repeated Call Rejection):** Attempt second bootstrap call after initial setup. Verify strict `403 Forbidden`.

---

### SEC-03 — Authentication Throttling & Brute-Force Protection

#### 1. Code Verification Status
- **Status:** **CONFIRMED PRESENT**
- **Inspected Files:**
  - `backend/src/auth/auth.service.ts` (lines 347–415, lines 718–734)
  - `backend/src/auth/auth.controller.ts` (lines 78–86)
- **Vulnerability Manifestation:**
  `AuthService` has a sliding-window `checkRateLimit` method for password reset endpoints, but `login()` contains zero rate limiting or throttling checks.

#### 2. Affected Callers, Modules & Environments
- **Modules:** `AuthModule`, `AuthController`, `AuthService`.
- **Frontend Caller:** `AuthContext.tsx` (`login()` function), `LoginPage.tsx`.
- **Existing Tests:** API test scripts, `test_bug02_profile_auth.js`.

#### 3. Security & Operational Implications
- **Legitimate Lockout Avoidance:** Do NOT lock user accounts permanently. Use progressive IP + Email sliding window rate limiting.
- **IP Spoofing Defense:** Do not rely solely on `X-Forwarded-For`. Combine client IP with normalized email account tracking.
- **Success Reset:** On successful credential verification, reset the failure counter for that specific email address to prevent lockouts for users who made minor typos.

#### 4. Technical Implementation Specification
1. In `backend/src/auth/auth.service.ts`:
   - Extend `rateLimitMap` to support dedicated login throttling.
   - Define thresholds:
     - Max 5 failed attempts per account (`login-email:${email}`) per 15-minute window.
     - Max 20 failed attempts per IP (`login-ip:${ip}`) per 15-minute window.
   - At the beginning of `login()`:
     - Check if the key has exceeded threshold; if so, throw `HttpException('Too many failed login attempts. Please wait X minute(s) before trying again.', HttpStatus.TOO_MANY_REQUESTS)`.
   - On password comparison failure:
     - Increment both IP and account counters before throwing `UnauthorizedException`.
   - On password comparison success:
     - Delete the failure counter for `login-email:${email}`.
   - Expose `resetLoginRateLimit(key: string)` to allow test fixtures to reset limiter state without restarting the server.

#### 5. Verification & Regression Test Plan
- **Test 3.1 (Threshold Enforcement):** Execute 5 consecutive failed logins for `doctor@demo.com`. Verify the 6th attempt returns `429 Too Many Requests`.
- **Test 3.2 (Account Isolation):** Verify failed logins for Account A do not throttle valid logins for Account B from another IP.
- **Test 3.3 (Success Counter Reset):** Execute 2 failed attempts, 1 successful attempt, then 4 failed attempts. Verify 429 only triggers after 5 consecutive failures following success.

---

### SEC-04 — Session Security & Token Storage Migration

#### 1. Code Verification Status
- **Status:** **CONFIRMED PRESENT**
- **Inspected Files:**
  - `frontend/src/context/AuthContext.tsx` (lines 218–220, 395–399, 471–474)
  - `frontend/src/services/apiClient.ts` (lines 18–60)
  - `backend/src/auth/auth.controller.ts` (lines 80–105)
  - `backend/src/auth/auth.service.ts` (lines 545–620)
- **Vulnerability Manifestation:**
  JWT access and refresh tokens are stored in browser `localStorage`. Frontend never invokes `/api/auth/refresh` on token expiration.

#### 2. Affected Callers, Modules & Environments
- **Modules:** Entire frontend application (14 modules depend on `AuthContext` and `apiClient.ts`).
- **Backend:** `AuthController` (`login`, `refresh`, `logout`).

#### 3. Security & Operational Implications
- **High Regression Risk:** Replacing token transport from `Authorization: Bearer` to pure cookies across all 50+ API endpoints in a single step without testing could break all existing API tests and frontend communication.
- **Architectural Solution (Dual-Transport Migration):**
  - Backend issues tokens via **BOTH** response body (backward compatibility with existing Bearer headers and tests) **AND** `HttpOnly; Secure; SameSite=Strict` cookies.
  - Backend `JwtStrategy` accepts tokens from **EITHER** `Authorization: Bearer` **OR** `inbox_hms_access_token` cookie.
  - Implement frontend automatic silent token refresh: on HTTP 401, automatically call `POST /api/auth/refresh`, renew session, and retry the request transparently.
  - Document the staged roadmap toward full `localStorage` deprecation.

#### 4. Technical Implementation Specification
1. In `backend/src/main.ts`:
   - Register cookie extraction support so requests can pass cookies cleanly.
2. In `backend/src/auth/auth.controller.ts`:
   - In `login` and `refresh`: attach `res.cookie('inbox_hms_refresh_token', tokens.refreshToken, { httpOnly: true, secure: isProd, sameSite: 'strict', path: '/api/auth' })`.
   - In `logout`: clear the cookie via `res.clearCookie('inbox_hms_refresh_token')`.
3. In `frontend/src/context/AuthContext.tsx` & `apiClient.ts`:
   - Implement background 401 interception:
     - When an API call receives 401, trigger `refreshSession()`.
     - Call `/api/auth/refresh` with the refresh token.
     - Update in-memory token state and retry pending requests.

#### 5. Verification & Regression Test Plan
- **Test 4.1 (Dual Token Delivery):** Execute login. Verify JSON body returns `{ accessToken, refreshToken }` AND `Set-Cookie` header is attached with `HttpOnly; SameSite=Strict`.
- **Test 4.2 (Cookie Logout Clearance):** Execute logout. Verify cookie is expired with `Max-Age=0`.
- **Test 4.3 (Automatic Refresh on 401):** Simulate expired access token. Verify client successfully refreshes token and completes subsequent authenticated request.

---

### SEC-05 — Security Headers & Helmet Integration

#### 1. Code Verification Status
- **Status:** **CONFIRMED PRESENT**
- **Inspected Files:**
  - `backend/src/main.ts` (lines 121–126)
- **Vulnerability Manifestation:**
  `main.ts` sets only `X-Content-Type-Options: nosniff` and `X-XSS-Protection: 1; mode=block`. Missing Helmet, Clickjacking protection (`X-Frame-Options`), Content-Security-Policy (CSP), and HTTP Strict Transport Security (HSTS).

#### 2. Affected Callers, Modules & Environments
- **Modules:** `main.ts` (Global NestJS bootstrap).
- **Frontend Impact:** A misconfigured CSP could block Vite scripts, Tailwind styles, SVG icons, or WebSocket connections.

#### 3. Technical Implementation Specification
1. Install `helmet` in `backend/package.json` (`npm --prefix backend install helmet`).
2. In `backend/src/main.ts`:
   - Import `helmet from 'helmet'`.
   - Configure Helmet with:
     - `frameguard: { action: 'sameorigin' }` (Prevents clickjacking while allowing institutional same-origin framing if needed).
     - `hsts: isProduction ? { maxAge: 31536000, includeSubDomains: true, preload: true } : false` (Enforces HTTPS in production; disabled in local HTTP development to prevent broken local environments).
     - `noSniff: true` (`X-Content-Type-Options: nosniff`).
     - `referrerPolicy: { policy: 'strict-origin-when-cross-origin' }`.
     - `contentSecurityPolicy`: Configure compatible directives for Vite SPA:
       - `defaultSrc: ["'self'"]`
       - `scriptSrc: ["'self'", "'unsafe-inline'", "'unsafe-eval'"]` (Needed for Vite dev/client bundles)
       - `styleSrc: ["'self'", "'unsafe-inline'"]` (Needed for Tailwind dynamic styles)
       - `imgSrc: ["'self'", "data:", "blob:"]`
       - `connectSrc: ["'self'", "http://localhost:*", "ws://localhost:*", "https:"]`

#### 4. Verification & Regression Test Plan
- **Test 5.1 (Header Presence):** Issue `GET /api/health`. Verify `X-Frame-Options: SAMEORIGIN`, `X-Content-Type-Options: nosniff`, and `Referrer-Policy: strict-origin-when-cross-origin` are returned.
- **Test 5.2 (HSTS Environment Gating):** Verify HSTS header is present in `NODE_ENV=production` and absent in `development`.
- **Test 5.3 (Frontend Compatibility):** Verify frontend loads, renders dashboard, charts, icons, and API queries without CSP violation console errors.

---

### SEC-06 — MongoDB Fallback Isolation & Authorization Hardening

#### 1. Code Verification Status
- **Status:** **CONFIRMED PRESENT**
- **Inspected Files:**
  - `backend/src/documents/documents.service.ts` (lines 288–305, 346–351, 463–490)
  - `backend/src/emergency/emergency.service.ts` (lines 178–183, 300–306, 355–360, 420–425)
- **Vulnerability Manifestation:**
  In `documents.service.ts`:
  - `listDocuments` Mongoose fallback does not enforce `user.patientId` when `user.role === 'patient'`.
  - `getDocumentById` Mongoose fallback does not check `hospitalId` or `patientId`.
  In `emergency.service.ts`:
  - `getCaseById`, `updateStatus`, `triageCase`, and `transferCase` Mongoose fallbacks perform direct ID lookups without validating that `doc.hospitalId === user.hospitalId` or checking patient ownership.

#### 2. Affected Callers, Modules & Environments
- **Modules:** `DocumentsModule`, `EmergencyModule`.
- **Existing Tests:** Priority 2 (Emergency) and Priority 8 (Documents) suites.

#### 3. Technical Implementation Specification
1. In `backend/src/documents/documents.service.ts`:
   - In `listDocuments()` Mongo fallback:
     - When `user?.role === 'patient'`, resolve patient ID and enforce `filter.patientId = patientObjectId`.
   - In `getDocumentById()` Mongo fallback:
     - Check: If `user?.role !== 'super_admin' && user?.hospitalId && doc.hospitalId && doc.hospitalId.toString() !== user.hospitalId.toString()`, throw `ForbiddenException('Access denied to document outside your hospital tenant')`.
     - Check: If `user?.role === 'patient'` and `doc.patientId && doc.patientId.toString() !== patientId`, throw `ForbiddenException('Access denied: You may only view your own medical documents')`.
2. In `backend/src/emergency/emergency.service.ts`:
   - In `getCaseById()` Mongo fallback:
     - Add hospital tenant check: throw `ForbiddenException('Access denied: cross-hospital emergency case access')`.
     - Add patient check: throw `ForbiddenException('Access denied: patients cannot view other emergency cases')`.
   - In `updateStatus()`, `triageCase()`, and `transferCase()` Mongo fallbacks:
     - Prior to update, fetch existing case using `getCaseById(user, id)`. If tenant validation fails, `getCaseById` immediately throws `ForbiddenException`.

#### 4. Verification & Regression Test Plan
- **Test 6.1 (Negative Mongo Document Cross-Tenant):** Simulate Mongoose query for Hospital B document using Hospital A staff user. Verify `403 Forbidden`.
- **Test 6.2 (Negative Mongo Document Cross-Patient):** Simulate Mongoose query for Patient B document using Patient A user. Verify `403 Forbidden`.
- **Test 6.3 (Negative Mongo Emergency Cross-Tenant):** Query Hospital B emergency case with Hospital A staff. Verify `403 Forbidden`.
- **Test 6.4 (Priority 2 & 8 Suite Integrity):** Re-run `test-priority2-emergency.cjs` (28/28) and `test-priority8-documents.cjs` (31/31). Verify 100% pass rate.

---

### SEC-07 — Production MongoDB Configuration & Durability Guard

#### 1. Code Verification Status
- **Status:** **CONFIRMED PRESENT**
- **Inspected Files:**
  - `backend/src/main.ts` (lines 18–41)
- **Vulnerability Manifestation:**
  `ensureMongoRunning()` automatically imports and launches `MongoMemoryServer` on port 27017 whenever port 27017 is closed, without checking `NODE_ENV`.

#### 2. Affected Callers, Modules & Environments
- **Modules:** `main.ts` bootstrap lifecycle.
- **Environments:** Critical risk in `production`.

#### 3. Technical Implementation Specification
1. In `backend/src/main.ts`:
   - In `ensureMongoRunning(logger: Logger)`:
     - Check environment:
       ```typescript
       const isProduction = process.env.NODE_ENV === 'production';
       if (!isPortOpen) {
         if (isProduction) {
           logger.error('CRITICAL: Persistent MongoDB service is unreachable on port 27017 in production mode.');
           logger.error('Production startup aborted. Ephemeral MongoMemoryServer is prohibited in production.');
           process.exit(1);
         }
         // Start MongoMemoryServer ONLY in development/test
         ...
       }
       ```

#### 4. Verification & Regression Test Plan
- **Test 7.1 (Production Abort on Missing DB):** Launch `main.ts` with `NODE_ENV=production` and port 27017 closed. Verify process logs fatal error and exits with code 1.
- **Test 7.2 (Development In-Memory Startup):** Launch with `NODE_ENV=development` and port 27017 closed. Verify `MongoMemoryServer` starts successfully for local dev convenience.

---

### SEC-10 — PostgreSQL Transport TLS/SSL Enforcement

#### 1. Code Verification Status
- **Status:** **CONFIRMED PRESENT**
- **Inspected Files:**
  - `backend/src/database/prisma.service.ts` (lines 16–43)
  - `backend/.env.example`
  - `backend/.env`
- **Vulnerability Manifestation:**
  Connection strings in configuration files lack `sslmode` parameters. `PrismaService` connects without enforcing SSL validation in production.

#### 2. Affected Callers, Modules & Environments
- **Modules:** `DatabaseModule`, `PrismaService`.
- **Environments:** Critical for cloud PostgreSQL deployments (AWS RDS, Neon, Supabase, Azure).

#### 3. Driver & Prisma Compatibility Verification
- Prisma's underlying PostgreSQL driver supports the following query parameters:
  - `sslmode=require` (Requires SSL, standard for cloud-managed PostgreSQL)
  - `sslmode=verify-full` (Requires SSL and verifies host certificate)
  - `sslidentity=path` & `sslcert=path` (Client certificate authentication)
- Local loopback connections (`localhost`, `127.0.0.1`) typically run without TLS during local development.

#### 4. Technical Implementation Specification
1. In `backend/src/database/prisma.service.ts`:
   - In `constructor()`:
     - If `isProd`:
       - Inspect database URL host. If host is remote (not `localhost` or `127.0.0.1`), verify `url.includes('sslmode=')`. If missing or set to `sslmode=disable`, append or enforce `sslmode=require`.
       - If URL contains invalid SSL configuration, log a warning and apply secure transport settings.
2. In `backend/.env.example`:
   - Update `DATABASE_URL` documentation to provide production reference:
     ```env
     # Local development (cleartext loopback):
     DATABASE_URL="postgresql://postgres:postgres@127.0.0.1:5432/inbox_health_hms?schema=public"
     # Production cloud deployment (TLS required):
     # DATABASE_URL="postgresql://user:password@db.cloud-provider.com:5432/inbox_health_hms?schema=public&sslmode=require"
     ```

#### 5. Verification & Regression Test Plan
- **Test 10.1 (Production Remote Host SSL Enforcement):** Pass remote URL without `sslmode` under `NODE_ENV=production`. Verify Prisma config enforces `sslmode=require`.
- **Test 10.2 (Localhost Loopback Compatibility):** Verify local loopback connection succeeds without errors during development and test suites.

---

## 3. Cross-Cutting Dependencies & Implementation Sequence

To minimize risk and avoid intermediate build breakages, fixes will be applied in the following sequence:

```mermaid
flowchart TD
    Step1["Step 1: Core Startup & Config Guards<br/>(SEC-01 JWT Validation + SEC-07 MongoDB Memory Guard)"]
    Step2["Step 2: Database Transport & Security Headers<br/>(SEC-10 PostgreSQL TLS + SEC-05 Helmet & CORS)"]
    Step3["Step 3: Authentication & Bootstrap Hardening<br/>(SEC-02 Bootstrap Guard + SEC-03 Login Rate Limiter)"]
    Step4["Step 4: Multi-Tenant Fallback Hardening<br/>(SEC-06 Documents & Emergency MongoDB Isolation)"]
    Step5["Step 5: Session Lifecycle & Cookie Support<br/>(SEC-04 Dual Token Cookies & Refresh Interceptor)"]
    Step6["Step 6: Comprehensive Regression Verification<br/>(11 Priority Suites + 3 Bug Suites + Builds)"]

    Step1 --> Step2
    Step2 --> Step3
    Step3 --> Step4
    Step4 --> Step5
    Step5 --> Step6
```

---

## 4. Deliverables & Documentation Register

Upon completion of Phase B and Phase C, the following artifacts will be created:
1. `docs/cleanup-audit/23-phase18-remediation-plan.md` *(This Document)*
2. `docs/cleanup-audit/24-phase18-fix-results.md` *(Detailed fix log for all 8 blockers with before/after diffs and unit test evidence)*
3. `docs/cleanup-audit/25-phase18-regression-results.md` *(Complete test assertion counts, regression analysis, and build verification)*

**Proceed to Phase B: Implementation.**


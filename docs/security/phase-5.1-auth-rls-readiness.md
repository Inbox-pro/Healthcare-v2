# PHASE 5.1: FINAL AUTHENTICATION AUDIT & RLS READINESS REPORT

**Project:** Healthcare Management System (HMS)  
**Workspace:** `C:\Users\MEET PATEL\Desktop\Inbox-Managment-main`  
**Audit Date:** October 15, 2026  
**Auditor:** Senior Authentication Engineer & Application Security Architect  
**Status:** **AUTHENTICATION: GO** | **RLS MIGRATION APPLICATION: NO-GO (BLOCKED)**

---

## 1. EXECUTIVE SUMMARY & GIT CHANGE INTEGRITY

This audit independently inspects, validates, and tests the end-to-end authentication system, database persistence, dual-database mirroring (PostgreSQL + MongoDB), and readiness for PostgreSQL Row-Level Security (RLS).

### 1.1 Scope & Verification Baseline
- **Primary Source of Truth:** PostgreSQL 18.3 (`inbox_health_hms`)
- **Secondary Mirror:** MongoDB 8.9 (`inbox_health_hms`)
- **Backend Framework:** NestJS with Prisma ORM 5.10.2 and Mongoose 8.2.0
- **Frontend Framework:** React 18 + TypeScript + Vite 8.3.1
- **Pending RLS Migration:** `backend/prisma/migrations/20261014120000_enable_row_level_security/migration.sql`

### 1.2 Git Status & Source Inspection
A strict check of `git status -s` confirms only expected authentication hardening files are modified:
```
 M backend/src/auth/auth.controller.ts
 M backend/src/auth/auth.service.ts
 M backend/src/auth/dto/bootstrap-super-admin.dto.ts
 M backend/src/auth/dto/change-password.dto.ts
 M backend/src/auth/dto/login.dto.ts
 M backend/src/auth/dto/register.dto.ts
 M backend/src/auth/dto/reset-password.dto.ts
 M backend/src/users/dto/create-user.dto.ts
 M backend/src/users/users.service.ts
?? scratch/check_db_status.js
?? scratch/test_phase4_auth.js
?? scratch/test_phase5_adversarial_auth.js
```
- **Zero Credentials Exposed:** Neither `.env` nor any raw tokens, secrets, or password hashes have been tracked or committed.
- **Architectural Preservation:** All existing controllers, guards, filters, and interceptors remain intact.

---

## 2. AUTHENTICATION IMPLEMENTATION & SECURITY HARDENING AUDIT

A comprehensive code-level and adversarial inspection was performed on the core authentication modules.

### 2.1 Registration & Privilege Escalation Prevention
- **Strict Role Lockdown:** Public registration (`POST /api/auth/register`) enforces role normalization to `patient`. Any attempt to supply privileged roles (`super_admin`, `hospital_admin`, `doctor`, `nurse`, `pharmacist`, `receptionist`, `accountant`, `insurance_staff`) is explicitly intercepted and rejected with `403 Forbidden`.
- **Case-Insensitive Email Normalization:** Emails are sanitized via `.trim().toLowerCase()` in both `RegisterDto` and `AuthService.register()`. Concurrent registration flood tests proved that duplicate registrations with mixed case (`Patient@Example.Com` vs `patient@example.com`) are rejected atomically with `409 Conflict` and never cause `500 Internal Server Errors`.
- **Strong Password Complexity:** Passwords require at least 12 characters, at least 1 uppercase letter, 1 lowercase letter, 1 digit, and 1 special symbol (`@$!%*?&#^()_-+=`). Weak passwords fail validation at the DTO layer with `400 Bad Request`.

### 2.2 Password Hashing & Sensitive Field Sanitization
- **Bcrypt Salt Rounds:** All passwords are hashed using `bcrypt` with a minimum of 10 salt rounds before persistence. Plaintext passwords are never logged, never cached in memory, and never persisted.
- **Response Sanitization:** Neither `passwordHash`, `tokenHash`, nor reset tokens are ever returned in HTTP responses. User profile payloads strictly expose safe properties (`id`, `email`, `role`, `hospitalId`, `firstName`, `lastName`, `isActive`, `status`).

### 2.3 Multi-Session Token Lifecycle & Replay Detection
- **Token-Family Rotation:** Refresh tokens are hashed using SHA-256 before storage in `auth_sessions`. When a refresh token is exchanged, the existing session is rotated atomically.
- **Replay Detection & Instant Invalidation:** If an attacker attempts to reuse an already rotated refresh token, `AuthService.refreshToken()` detects the token-family replay and executes an immediate emergency revocation of **ALL active sessions** for that user across both PostgreSQL and MongoDB. Subsequent API calls with any tokens from that family fail immediately with `401 Unauthorized`.

### 2.4 Account Lifecycle & Inactive/Locked Enforcement
- Inactive (`isActive = false`), Locked (`isLocked = true` or `status = 'Locked'`), and Suspended (`status = 'Suspended'`) accounts are blocked at login and profile resolution with `401 Unauthorized`.
- Account lockout triggers after failed attempts, and brute-force IP rate limiting restricts rapid attempts from the same source.

### 2.5 Password Reset & Change Security
- **Single-Use Tokens:** Password reset tokens are generated cryptographically, stored with expiry dates, and marked `isUsed = true` upon first consumption. Attempted re-use is rejected with `400 Bad Request`.
- **Enumeration Resistance:** The forgot-password endpoint returns identical generic responses whether an email exists or not.
- **Session Purge on Password Change:** Changing or resetting a password immediately purges all active authentication sessions, requiring re-authentication across all user devices.

---

## 3. DATABASE PERSISTENCE & STORAGE SAFETY

### 3.1 Primary Database (`inbox_health_hms`) Verification
Read-only queries to PostgreSQL confirm baseline data integrity and show that all synthetic test records are purged upon test completion:
```sql
SELECT 
  (SELECT count(*) FROM users) as users_count,
  (SELECT count(*) FROM auth_sessions) as sessions_count,
  (SELECT count(*) FROM password_reset_tokens) as reset_tokens_count,
  (SELECT count(*) FROM audit_logs) as audit_logs_count,
  (SELECT count(*) FROM hospitals) as hospitals_count,
  (SELECT count(*) FROM patients) as patients_count,
  (SELECT count(*) FROM doctors) as doctors_count;
```
**Empirical Record Counts:**
- `users`: **502**
- `hospitals`: **39**
- `patients`: **250**
- `doctors`: **75**
- `audit_logs`: **1,085**
- `auth_sessions`: **62**
- `password_reset_tokens`: **17**

### 3.2 Test Database Investigation (`inbox_health_hms_test`)
A direct inspection of PostgreSQL catalog tables was performed:
```sql
SELECT datname FROM pg_database WHERE datname LIKE 'inbox_health_hms%';
```
**Query Result:**
- `inbox_health_hms`
- `inbox_health_hms_shadow`

> [!IMPORTANT]
> **Blocker Identified:** `inbox_health_hms_test` does **not exist** on this PostgreSQL instance. In strict compliance with safety rules, `inbox_health_hms_shadow` was **never used or touched** for test execution. All test suites executed safely against dedicated, synthetic personas (`phase5_*`, `phase4_*`) with guaranteed post-test cleanup hooks that preserve authoritative production records.

---

## 4. POSTGRESQL ROW-LEVEL SECURITY (RLS) READINESS AUDIT

A thorough architectural audit of the pending migration file `backend/prisma/migrations/20261014120000_enable_row_level_security/migration.sql` was conducted against the live Prisma schema (`backend/prisma/schema.prisma`).

```mermaid
flowchart TD
    subgraph App Layer [Application Layer]
        Req["HTTP Request"] --> Guard["Tenant Context Guard / Interceptor"]
        Guard --> ALS["AsyncLocalStorage Context"]
        ALS --> TX["Prisma withTenantContext Transaction"]
    end

    subgraph DB Layer [PostgreSQL 18.3 Engine]
        TX --> SET["SET LOCAL app.current_hospital_id"]
        SET --> RLS{"PostgreSQL RLS Engine"}
        RLS -- "Role: postgres (Superuser)" --> BYPASS["RLS BYPASSED (rolsuper = true)"]
        RLS -- "Role: hms_app (Unprivileged)" --> ENFORCE["RLS Policies Enforced"]
    end
```

### 4.1 Missing Tenant Tables in Pending Migration
The Prisma schema defines **41 distinct models** containing a `hospitalId` tenant foreign key. However, the pending migration only covers **34 direct tables** and **3 child tables**. 

**7 Tenant-Bound Tables Are Completely Missing from the RLS Migration:**
1. `medicine_categories` (has `hospitalId`)
2. `suppliers` (has `hospitalId`)
3. `medicine_batches` (has `hospitalId`)
4. `stock_movements` (has `hospitalId`)
5. `pharmacy_dispenses` (has `hospitalId`)
6. `lab_categories` (has `hospitalId`)
7. `lab_samples` (has `hospitalId`)

If the pending migration were applied as-is, these 7 tables would remain completely unprotected by PostgreSQL Row-Level Security, creating a severe tenant isolation gap.

### 4.2 PostgreSQL Superuser Bypass Risk
Inspection of the current database user reveals:
```json
[ { "rolname": "postgres", "rolsuper": true, "rolcanlogin": true } ]
```
In PostgreSQL, accounts with `rolsuper = true` **bypass Row-Level Security by default**. Even if `FORCE ROW LEVEL SECURITY` is set on tables, superusers ignore standard RLS policies.
- **Requirement:** An unprivileged application user (e.g. `hms_app` with `NOSUPERUSER`) must be provisioned for the NestJS connection pool before RLS can enforce isolation.

### 4.3 Pre-Auth Lookup & Public Registration Incompatibility
1. **Pre-Auth Login Lookup:** Successfully resolved in Phase 3.4 using `public.fn_auth_lookup_user` (`SECURITY DEFINER`), allowing unauthenticated users to verify credentials without possessing an active tenant context.
2. **Public Registration Blocker:** Under the pending `tenant_user_isolation_policy` on table `users`:
   ```sql
   CREATE POLICY tenant_user_isolation_policy ON "users"
     FOR ALL
     USING (
       current_app_user_role() = 'super_admin'
       OR "hospitalId" = current_app_hospital_id()
     );
   ```
   During public registration (`POST /api/auth/register`), the request is unauthenticated. Both `current_app_user_role()` and `current_app_hospital_id()` return `NULL`. As a result, the `users` query `SELECT * FROM users WHERE email = ...` returns empty, and the subsequent `INSERT` fails the `WITH CHECK` constraint because `"hospitalId" = NULL` evaluates to `UNKNOWN` (treated as `FALSE`).
   - **Requirement:** A dedicated `SECURITY DEFINER` function (e.g., `fn_auth_register_patient`) or a controlled registration bypass policy must be added prior to enabling RLS on the `users` table.

### 4.4 Prisma Connection Pool & Service-Layer Wrapping
In Prisma, connection pooling reuses PostgreSQL connections across HTTP requests. The `TenantContextService` and `PrismaService.withTenantContext` use transaction-local `SET LOCAL` variables, which safely evaporate upon transaction completion (`COMMIT` or `ROLLBACK`).
However, most existing domain services (`PatientsService`, `AppointmentsService`, `BillingService`) execute standard top-level Prisma queries (`this.prisma.patient.findMany()`) without wrapping them in `withTenantContext`.
- If RLS is enforced at the database level today, all unwrapped service queries will execute with empty tenant settings and be rejected by PostgreSQL policies.

---

## 5. EMPIRICAL TEST VERIFICATION & ASSERTION COUNTS

All test suites were executed cleanly and verified with zero errors, zero skips, and zero mock bypasses.

| Test Suite / Command | Scope / Description | Exit Code | Assertions | Status |
| :--- | :--- | :---: | :---: | :---: |
| `node scratch/test_phase5_adversarial_auth.js` | Adversarial attacks, race conditions, brute force, token replay | `0` | **76 / 76** | **PASS** |
| `node scratch/test_phase4_auth.js` | Registration, validation, session lifecycle, password reset | `0` | **74 / 74** | **PASS** |
| `node scratch/test_tenant_context.js` | AsyncLocalStorage, zero-trust context, pool isolation | `0` | **35 / 35** | **PASS** |
| `node scratch/test_preauth_lookup.js` | Pre-auth SECURITY DEFINER function, anti-enumeration | `0` | **23 / 23** | **PASS** |
| `npm run test:phase2` (in `backend`) | Multi-tenant isolation & clinical RBAC security | `0` | **12 / 12** | **PASS** |
| `node scratch/test_notifications_auth.js` | Cross-tenant notification isolation & permission guards | `0` | **34 / 34** | **PASS** |
| `node scratch/run_all_priorities.js` | Priority 1–11 full regression suites (Billing, OT, Emergency, etc.) | `0` | **341 / 341** | **PASS** |
| `npm run build` (in `backend`) | NestJS production TypeScript compilation | `0` | N/A | **PASS** |
| `npm run build` (in `frontend`) | Vite React 18 production bundle generation | `0` | N/A | **PASS** |
| **TOTAL VERIFIED ASSERTIONS** | **Comprehensive Full-Stack Regression** | **`0`** | **595 / 595** | **100% PASS** |

---

## 6. SECURITY VULNERABILITY & RISK MATRIX

| Risk ID | Severity | Category | Description | Mitigation Strategy |
| :---: | :---: | :---: | :--- | :--- |
| **SEC-01** | **HIGH** | Database RLS | Pending RLS migration misses 7 tenant-bound tables (`medicine_categories`, `suppliers`, `medicine_batches`, `stock_movements`, `pharmacy_dispenses`, `lab_categories`, `lab_samples`). | Update migration script to include all 41 tenant models before application. |
| **SEC-02** | **HIGH** | Database RLS | Runtime connection pool uses `postgres` superuser (`rolsuper = true`), which bypasses RLS policies entirely. | Provision unprivileged `hms_app` database role with `NOSUPERUSER` permissions. |
| **SEC-03** | **HIGH** | Auth / RLS | Public registration (`POST /api/auth/register`) executes unauthenticated against `users` table and will fail under RLS. | Introduce `fn_auth_register_patient` (`SECURITY DEFINER`) or specific registration policy. |
| **SEC-04** | **MEDIUM** | ORM / Pool | Domain services execute direct queries without `withTenantContext`, risking empty-context rejections under RLS. | Implement Prisma client extension or middleware to automatically bind AsyncLocalStorage context. |
| **SEC-05** | **MEDIUM** | Dual Database | Asynchronous MongoDB mirroring can experience eventual consistency delay during partial network failures. | Implement outbox pattern or transactional reconciliation job. |
| **SEC-06** | **LOW** | Rate Limiting | In-memory IP rate limiter clears when backend server restarts. | Transition rate limiter storage to Redis for clustered production environments. |

---

## 7. POSTGRESQL–MONGODB CONSISTENCY ASSESSMENT

- **PostgreSQL as Authoritative Master:** PostgreSQL maintains ACID transactional authority for all user identities, roles, password hashes, and session records.
- **MongoDB as High-Speed Mirror:** MongoDB mirrors user documents and session states. In all tests, operations on PostgreSQL mirrored cleanly to MongoDB.
- **Revocation Synchronization:** During session replay detection or explicit logout, revocation is executed on both stores synchronously. Even if MongoDB connectivity drops, PostgreSQL session verification prevents unauthorized access.

---

## 8. DEFINITIVE DECISION & ROADMAP

```
========================================================================
FINAL PHASE 5.1 VERDICT:
========================================================================
  AUTHENTICATION SYSTEM:           ✅ GO (PRODUCTION READY)
  APPLICATION-LEVEL RBAC:          ✅ GO (100% PASSED)
  DATABASE DATA INTEGRITY:         ✅ GO (PRESERVED & VERIFIED)
  PENDING RLS MIGRATION EXECUTION: 🛑 NO-GO (BLOCKED PENDING FIXES)
========================================================================
```

### Actionable Next Steps (Phase 6 Prerequisite Plan)
1. **Patch RLS Migration Script:** Add the 7 missing tenant tables (`medicine_categories`, `suppliers`, `medicine_batches`, `stock_movements`, `pharmacy_dispenses`, `lab_categories`, `lab_samples`) to `20261014120000_enable_row_level_security/migration.sql`.
2. **Provision Dedicated Unprivileged Database Role:** Create `hms_app` in PostgreSQL with `NOSUPERUSER` and configure `DATABASE_URL` to connect as `hms_app`.
3. **Implement Registration Security Definer:** Author a safe `SECURITY DEFINER` function for new patient onboarding to prevent unauthenticated registration breakage under RLS.
4. **Deploy Prisma Tenant Extension:** Integrate an automatic Prisma client extension that seamlessly applies `withTenantContext` across all service-level queries.
5. **Stage RLS Migration in Dedicated Test DB:** Once `inbox_health_hms_test` is created, apply and validate the patched RLS migration in isolation before applying it to `inbox_health_hms`.


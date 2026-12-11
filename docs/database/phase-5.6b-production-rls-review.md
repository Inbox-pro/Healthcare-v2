# PHASE 5.6B — PRODUCTION RLS DEPLOYMENT REVIEW REPORT

**Project:** Healthcare Management System (HMS)  
**Primary Database (Authoritative):** `inbox_health_hms`  
**Staging Database (Tested):** `inbox_health_hms_test`  
**Date:** October 16, 2026  
**Auditor:** Senior Application Security Engineer, Database Architect & PostgreSQL Specialist  
**Status:** **REVIEW COMPLETE — AWAITING EXPLICIT USER APPROVAL (ZERO PRODUCTION SQL EXECUTED)**

---

## EXECUTIVE SUMMARY

Phase 5.6B provides an exhaustive technical and architectural review of the production Row-Level Security (RLS) deployment for the Healthcare Management System.
- **Zero SQL statements, zero role creations, zero credential modifications, and zero schema migrations have been executed on the primary database `inbox_health_hms`.**
- The authoritative primary database remains at its baseline of **522 user records**.
- Both SQL scripts ([`backend/prisma/setup_roles.sql`](file:///c:/Users/MEET%20PATEL/Desktop/Inbox-Managment-main/backend/prisma/setup_roles.sql) and [`scratch/production_ready_rls_patch.sql`](file:///c:/Users/MEET%20PATEL/Desktop/Inbox-Managment-main/scratch/production_ready_rls_patch.sql)) have been reconciled, validated on staging, and confirmed passing all 36 native unprivileged test assertions under role `app_user` (`NOSUPERUSER`, `NOBYPASSRLS`).
- All 14 legacy policies have been identified and targeted for safe deletion, preventing permissive `OR` policy bypasses.
- A fully transactional migration runbook, preflight verification checks, and emergency rollback procedures are documented.

```mermaid
flowchart TD
    subgraph Primary_Production_Target ["Primary Database: inbox_health_hms"]
        direction TB
        baseline["Authoritative Baseline: 522 Users\nZERO Mutations Executed"]
        setup["1. setup_roles.sql\nCreates unprivileged app_user\n(NOSUPERUSER, NOBYPASSRLS)"]
        drop_legacy["2. Drop 14 Legacy Policies\n(Eliminates uppercase SUPER_ADMIN & unauth users bypass)"]
        patch["3. production_ready_rls_patch.sql\nApplies 46 Consolidated Policies\nFORCE RLS on 45 Tables"]
        fn["4. fn_auth_lookup_user\nSECURITY DEFINER, Fixed search_path\nMatches 18 users table columns"]
    end

    baseline --> setup
    setup --> drop_legacy
    drop_legacy --> patch
    patch --> fn
    fn --> Hold["STOP: Awaiting User Approval Checklist B"]
```

---

## 1. LEGACY POLICY AUDIT & DROP VERIFICATION

A comprehensive inspection of `pg_policies` on `inbox_health_hms` identified **14 legacy policies** created in early phases:

| Relation | Existing Legacy Policy | Current Legacy QUAL Definition | Vulnerability / Defect in Legacy Policy |
| :--- | :--- | :--- | :--- |
| `appointments` | `tenant_isolation_appointments` | `((current_app_user_role() = 'SUPER_ADMIN'::text) OR ("hospitalId" = current_app_hospital_id()))` | Uses uppercase `'SUPER_ADMIN'` (JWTs use `'super_admin'`). Lacks patient clinical privacy. |
| `departments` | `tenant_isolation_departments` | `((current_app_user_role() = 'SUPER_ADMIN'::text) OR ("hospitalId" = current_app_hospital_id()))` | Uses uppercase `'SUPER_ADMIN'`. |
| `doctor_availabilities` | `tenant_isolation_doctor_availabilities` | `((current_app_user_role() = 'SUPER_ADMIN'::text) OR ("hospitalId" = current_app_hospital_id()))` | Uses uppercase `'SUPER_ADMIN'`. |
| `doctors` | `tenant_isolation_doctors` | `((current_app_user_role() = 'SUPER_ADMIN'::text) OR ("hospitalId" = current_app_hospital_id()))` | Uses uppercase `'SUPER_ADMIN'`. |
| `lab_orders` | `tenant_isolation_lab_orders` | `((current_app_user_role() = 'SUPER_ADMIN'::text) OR ("hospitalId" = current_app_hospital_id()))` | Uses uppercase `'SUPER_ADMIN'`. Lacks patient clinical privacy. |
| `lab_results` | `tenant_isolation_lab_results` | `((current_app_user_role() = 'SUPER_ADMIN'::text) OR ("hospitalId" = current_app_hospital_id()))` | Uses uppercase `'SUPER_ADMIN'`. Lacks patient clinical privacy. |
| `lab_tests` | `tenant_isolation_lab_tests` | `((current_app_user_role() = 'SUPER_ADMIN'::text) OR ("hospitalId" = current_app_hospital_id()))` | Uses uppercase `'SUPER_ADMIN'`. |
| `medicines` | `tenant_isolation_medicines` | `((current_app_user_role() = 'SUPER_ADMIN'::text) OR ("hospitalId" = current_app_hospital_id()))` | Uses uppercase `'SUPER_ADMIN'`. |
| `patients` | `tenant_isolation_patients` | `((current_app_user_role() = 'SUPER_ADMIN'::text) OR ("hospitalId" = current_app_hospital_id()))` | Uses uppercase `'SUPER_ADMIN'`. Lacks patient clinical privacy. |
| `pharmacy_dispenses` | `tenant_isolation_pharmacy_dispenses` | `((current_app_user_role() = 'SUPER_ADMIN'::text) OR ("hospitalId" = current_app_hospital_id()))` | Uses uppercase `'SUPER_ADMIN'`. Lacks patient clinical privacy. |
| `pharmacy_transactions` | `tenant_isolation_pharmacy_transactions` | `((current_app_user_role() = 'SUPER_ADMIN'::text) OR ("hospitalId" = current_app_hospital_id()))` | Uses uppercase `'SUPER_ADMIN'`. |
| `prescriptions` | `tenant_isolation_prescriptions` | `((current_app_user_role() = 'SUPER_ADMIN'::text) OR ("hospitalId" = current_app_hospital_id()))` | Uses uppercase `'SUPER_ADMIN'`. Lacks patient clinical privacy. |
| `stock_movements` | `tenant_isolation_stock_movements` | `((current_app_user_role() = 'SUPER_ADMIN'::text) OR ("hospitalId" = current_app_hospital_id()))` | Uses uppercase `'SUPER_ADMIN'`. |
| `users` | `tenant_isolation_users` | `((current_app_user_role() = 'SUPER_ADMIN'::text) OR ("hospitalId" = current_app_hospital_id()) OR ((current_app_user_role() IS NULL) AND (current_app_hospital_id() IS NULL)))` | **CRITICAL SECURITY FLAW:** Allows unauthenticated `SELECT` on all users when context is NULL. |

### Why Explicit `DROP POLICY` is Mandatory
Under PostgreSQL architecture, multiple permissive policies on the same table are combined using logical **OR**. If the new policies were created without dropping the legacy policies, PostgreSQL would evaluate:
`legacy_policy_condition OR new_policy_condition`.
This would permanently leave the unauthenticated read vulnerability on `users` active.

In [`scratch/production_ready_rls_patch.sql`](file:///c:/Users/MEET%20PATEL/Desktop/Inbox-Managment-main/scratch/production_ready_rls_patch.sql#L106-L119), all 14 legacy policies are explicitly dropped before applying the consolidated policies:
```sql
DROP POLICY IF EXISTS tenant_isolation_appointments ON "appointments";
DROP POLICY IF EXISTS tenant_isolation_departments ON "departments";
DROP POLICY IF EXISTS tenant_isolation_doctor_availabilities ON "doctor_availabilities";
DROP POLICY IF EXISTS tenant_isolation_doctors ON "doctors";
DROP POLICY IF EXISTS tenant_isolation_lab_orders ON "lab_orders";
DROP POLICY IF EXISTS tenant_isolation_lab_results ON "lab_results";
DROP POLICY IF EXISTS tenant_isolation_lab_tests ON "lab_tests";
DROP POLICY IF EXISTS tenant_isolation_medicines ON "medicines";
DROP POLICY IF EXISTS tenant_isolation_patients ON "patients";
DROP POLICY IF EXISTS tenant_isolation_pharmacy_dispenses ON "pharmacy_dispenses";
DROP POLICY IF EXISTS tenant_isolation_pharmacy_transactions ON "pharmacy_transactions";
DROP POLICY IF EXISTS tenant_isolation_prescriptions ON "prescriptions";
DROP POLICY IF EXISTS tenant_isolation_stock_movements ON "stock_movements";
DROP POLICY IF EXISTS tenant_isolation_users ON "users";
```

---

## 2. CONSOLIDATED POLICY CATALOG VERIFICATION (46 POLICIES)

The production consolidated patch configures **46 policies across 45 tables**, providing 100% coverage across all tenant-bound data:

```mermaid
classDiagram
    class FacilityTables {
        <<22 Tables>>
        departments, doctors, rooms, beds...
        +tenant_isolation_policy
    }
    class ClinicalTables {
        <<17 Tables>>
        appointments, prescriptions, lab_orders...
        +tenant_clinical_isolation_policy
    }
    class PatientMaster {
        <<1 Table>>
        patients
        +tenant_patient_master_policy
    }
    class UsersTable {
        <<1 Table>>
        users
        +tenant_user_isolation_policy
        +user_public_registration_policy
    }
    class ChildTables {
        <<4 Tables>>
        invoice_items, prescription_items...
        +cascading_subquery_policy
    }
```

### 2.1 Standard Facility Isolation Policies (22 Tables)
- **Policy Name:** `tenant_isolation_policy` (FOR ALL, USING + WITH CHECK)
- **Tables (22):** `departments`, `doctors`, `doctor_availabilities`, `nurses`, `staff`, `medicines`, `pharmacy_transactions`, `inventories`, `emergencies`, `rooms`, `beds`, `lab_tests`, `imaging_tests`, `blood_banks`, `ambulances`, `notifications`, `audit_logs`, `medicine_categories`, `suppliers`, `medicine_batches`, `stock_movements`, `lab_categories`.
- **Condition:**
  ```sql
  current_app_user_role() = 'super_admin' OR "hospitalId" = current_app_hospital_id()
  ```

### 2.2 Clinical Patient Privacy Policies (17 Tables)
- **Policy Name:** `tenant_clinical_isolation_policy` (FOR ALL, USING + WITH CHECK)
- **Tables (17):** `appointments`, `vitals`, `consultations`, `prescriptions`, `pharmacy_dispenses`, `ipd_admissions`, `discharge_summaries`, `lab_orders`, `lab_samples`, `lab_results`, `radiology_orders`, `radiology_reports`, `ot_records`, `invoices`, `payments`, `insurance_claims`, `hospital_documents`.
- **Condition:**
  ```sql
  current_app_user_role() = 'super_admin'
  OR (
    "hospitalId" = current_app_hospital_id()
    AND (
      current_app_user_role() IS NULL
      OR current_app_user_role() != 'patient'
      OR "patientId" = current_app_patient_id()
    )
  )
  ```
- **Reconciliation Note:** Table names `ot_records` and `hospital_documents` match the exact authoritative schema in `inbox_health_hms` (correcting draft placeholders `ot_schedules` and `medical_certificates`).

### 2.3 Patient Master Table Policy (`patients`)
- **Policy Name:** `tenant_patient_master_policy` (FOR ALL, USING + WITH CHECK)
- **Condition:**
  ```sql
  current_app_user_role() = 'super_admin'
  OR (
    "hospitalId" = current_app_hospital_id()
    AND (
      current_app_user_role() IS NULL
      OR current_app_user_role() != 'patient'
      OR "id" = current_app_patient_id()
      OR "customId" = current_app_patient_id()
    )
  )
  ```

### 2.4 Users Table Policies (2 Policies)
- **Policy 1:** `tenant_user_isolation_policy` (FOR ALL)
  - Allows `super_admin` OR `"hospitalId" = current_app_hospital_id()`.
- **Policy 2:** `user_public_registration_policy` (FOR INSERT)
  - Condition: `role = 'patient' AND current_app_user_role() IS NULL`.
  - Blocks public privilege escalation to `doctor`, `hospital_admin`, or `super_admin`.

### 2.5 Child Cascade Policies (4 Tables)
Child tables lacking a direct `"hospitalId"` cascade isolation through their parent relation via `EXISTS` subqueries:
- `invoice_items` &rarr; joins `invoices`
- `prescription_items` &rarr; joins `prescriptions`
- `lab_order_items` &rarr; joins `lab_orders`
- `lab_result_items` &rarr; joins `lab_results` &rarr; `lab_orders`

---

## 3. PRE-AUTH LOOKUP FUNCTION SECURITY REVIEW (`fn_auth_lookup_user`)

### 3.1 SQL Definition & Security Controls
```sql
DROP FUNCTION IF EXISTS public.fn_auth_lookup_user(TEXT);
CREATE OR REPLACE FUNCTION public.fn_auth_lookup_user(lookup_email text)
RETURNS TABLE(
    id text,
    "customId" text,
    name text,
    email text,
    "passwordHash" text,
    role text,
    "hospitalId" text,
    "doctorId" text,
    "patientId" text,
    "doctorCode" text,
    "patientCode" text,
    department text,
    phone text,
    avatar text,
    status text,
    "isLocked" boolean,
    "isActive" boolean,
    "lastActivity" bigint
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
    clean_email text;
BEGIN
    clean_email := lower(trim(lookup_email));
    IF clean_email IS NULL OR clean_email = '' THEN
        RETURN;
    END IF;

    RETURN QUERY
    SELECT 
        u."id"::text,
        u."customId"::text,
        u."name"::text,
        u."email"::text,
        u."passwordHash"::text,
        u."role"::text,
        u."hospitalId"::text,
        u."doctorId"::text,
        u."patientId"::text,
        u."doctorCode"::text,
        u."patientCode"::text,
        u."department"::text,
        u."phone"::text,
        u."avatar"::text,
        u."status"::text,
        u."isLocked",
        u."isActive",
        u."lastActivity"
    FROM public.users u
    WHERE lower(trim(u."email")) = clean_email
    LIMIT 1;
END;
$$;

REVOKE ALL ON FUNCTION public.fn_auth_lookup_user(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.fn_auth_lookup_user(TEXT) TO app_user, postgres;
```

### 3.2 Security Verification Checklist
- [x] **SECURITY DEFINER:** Function executes with the privileges of its creator (`postgres`), safely bypassing table RLS without exposing bypass privileges to `app_user`.
- [x] **Fixed `search_path`:** Explicitly pinned to `pg_catalog, public, pg_temp` to defeat schema search-path hijacking attacks.
- [x] **Input Sanitization:** Normalizes whitespace and casing (`lower(trim(lookup_email))`). Null or empty strings return immediately without query execution.
- [x] **Anti-Enumeration & SQLi Resistance:** Unknown emails, wildcard queries (`%`), or SQL injection payloads (`' OR 1=1 --`) return 0 rows.
- [x] **Schema Alignment:** Exactly matches the 18 columns in the authoritative `users` table in `inbox_health_hms`.
- [x] **Least Privilege Execution:** Execution revoked from `PUBLIC` and granted strictly to `app_user` and `postgres`.

---

## 4. RUNTIME APPLICATION ROLE POSTURE (`app_user`)

### 4.1 Privilege Matrix
| PostgreSQL Attribute | Configured Value | Verification Status | Rationale |
| :--- | :---: | :---: | :--- |
| `rolsuper` | `false` | Verified (`inspect_pg_roles.js`) | Cannot bypass RLS policies or PostgreSQL permission checks. |
| `rolbypassrls` | `false` | Verified (`inspect_pg_roles.js`) | Enforces all `pg_policies` natively on every query. |
| `rolcanlogin` | `true` | Verified | Can establish backend connection pool. |
| `rolcreatedb` | `false` | Verified | Cannot create or alter databases. |
| `rolcreaterole` | `false` | Verified | Cannot create or alter roles. |
| `rolinherit` | `false` | Verified | Does not inherit elevated cluster permissions. |
| Schema DDL | `REVOKED` | Verified (Test 2.1 passed) | `CREATE TABLE` rejected with `42501 permission denied`. |
| Destructive DML | `REVOKED` | Verified (Test 2.2 passed) | `TRUNCATE TABLE` rejected with `42501 permission denied`. |
| Table DML | `GRANTED` | Verified | `SELECT`, `INSERT`, `UPDATE`, `DELETE` permitted subject to RLS. |

### 4.2 Lifecycle Flow Verification Under `app_user`
- **Login Flow:** Pre-auth lookup executes via `fn_auth_lookup_user`. Verified functional under unauthenticated `app_user`.
- **Public Registration:** Unauthenticated `INSERT` on `users` with `role = 'patient'` allowed by `user_public_registration_policy`. Rogue registration with `doctor` or `hospital_admin` blocked by RLS `WITH CHECK` constraint.
- **Interactive Queries:** `TenantContextInterceptor` sets `SET LOCAL app.current_hospital_id` within interactive Prisma transactions. Cross-tenant reads return 0 rows; cross-tenant writes throw RLS violation errors.
- **Patient Privacy:** Context sets `SET LOCAL app.current_patient_id`. Patient sees only their own clinical records; other patients in same hospital return 0 rows.
- **Background Jobs:** Tasks running outside HTTP requests execute with `SET LOCAL app.current_user_role = 'super_admin'` inside `prisma.$transaction`. Unauthenticated jobs fail-closed safely.
- **Transaction Reset:** Verified that `app.current_hospital_id` and `app.current_user_role` reset to null immediately upon transaction commit or rollback, preventing connection pool contamination.

---

## 5. PRODUCTION ROLLOUT RUNBOOK & EMERGENCY ROLLBACK

### 5.1 Pre-Rollout Snapshot Procedure (Mandatory)
Before applying any DDL to `inbox_health_hms`:
```powershell
# 1. Create full binary custom-format snapshot of inbox_health_hms
pg_dump -h localhost -p 5432 -U postgres -d inbox_health_hms -Fc -f "scratch/backups/inbox_health_hms_pre_rls_rollout.dump"

# 2. Verify snapshot integrity and size
Get-Item "scratch/backups/inbox_health_hms_pre_rls_rollout.dump" | Select-Object Name, Length, LastWriteTime
```

### 5.2 Step 1: Role Creation & Privilege Setup
```powershell
# Execute setup_roles.sql on primary database
psql -h localhost -p 5432 -U postgres -d inbox_health_hms -v ON_ERROR_STOP=1 -f "backend/prisma/setup_roles.sql"

# Set a strong, randomly generated CSPRNG password for app_user
psql -h localhost -p 5432 -U postgres -d inbox_health_hms -c "ALTER ROLE app_user WITH PASSWORD '[REDACTED_STRONG_PASSWORD]';"
```

### 5.3 Step 2: Apply Production Consolidated RLS Patch
The patch is wrapped in an atomic `BEGIN ... COMMIT` block. If any error occurs, PostgreSQL automatically rolls back the entire patch:
```powershell
psql -h localhost -p 5432 -U postgres -d inbox_health_hms -v ON_ERROR_STOP=1 -f "scratch/production_ready_rls_patch.sql"
```

### 5.4 Step 3: Runtime Application Credential Cutover
Update `backend/.env` to switch from superuser `postgres` to least-privilege `app_user`:
```env
# Before:
# DATABASE_URL="postgresql://postgres:[REDACTED]@localhost:5432/inbox_health_hms?schema=public"

# After:
DATABASE_URL="postgresql://app_user:[REDACTED_STRONG_PASSWORD]@localhost:5432/inbox_health_hms?schema=public"
```

### 5.5 Step 4: Verification & Smoke Testing
```powershell
# 1. Verify 46 policies registered on inbox_health_hms
psql -h localhost -p 5432 -U postgres -d inbox_health_hms -t -c "SELECT count(*) FROM pg_policies WHERE schemaname = 'public';"
# Expected output: 46

# 2. Verify all 45 tables have RLS enabled and forced
psql -h localhost -p 5432 -U postgres -d inbox_health_hms -t -c "SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND c.relkind = 'r' AND c.relrowsecurity = true AND c.relforcerowsecurity = true;"
# Expected output: 45

# 3. Test pre-auth lookup function as app_user
psql -h localhost -p 5432 -U app_user -d inbox_health_hms -c "SELECT id, email, role, \"hospitalId\" FROM fn_auth_lookup_user('admin@hospital.com');"

# 4. Start backend and probe health endpoint
npm --prefix backend run start:prod
# curl -I http://localhost:5000/api/v1/health
```

### 5.6 Emergency Rollback Runbook
If any application error or unexpected failure occurs after cutover:

```powershell
# Rollback Step 1: Immediately revert backend/.env to postgres superuser and restart backend
# DATABASE_URL="postgresql://postgres:[REDACTED]@localhost:5432/inbox_health_hms?schema=public"

# Rollback Step 2: Disable and unforce RLS across all tables instantly
psql -h localhost -p 5432 -U postgres -d inbox_health_hms -v ON_ERROR_STOP=1 -f "scratch/rollback_rls_patch.sql"

# Rollback Step 3 (Catastrophic Recovery Only): Restore pre-rollout snapshot
# dropdb -h localhost -p 5432 -U postgres inbox_health_hms
# createdb -h localhost -p 5432 -U postgres -O postgres inbox_health_hms
# pg_restore -h localhost -p 5432 -U postgres -d inbox_health_hms "scratch/backups/inbox_health_hms_pre_rls_rollout.dump"
```

---

## 6. PRODUCTION DEPLOYMENT APPROVAL CHECKLIST

> [!CAUTION]
> **GATE STATUS: STOPPED — AWAITING EXPLICIT USER APPROVAL**  
> No production database changes have been performed. Execution will commence only upon your explicit authorization of the checklist below.

Please review and confirm:
- [ ] Confirmed that `inbox_health_hms_pre_rls_rollout.dump` binary snapshot will be taken first.
- [ ] Reviewed and approved dropping the 14 legacy `tenant_isolation_*` policies to eliminate permissive `OR` bypasses.
- [ ] Reviewed and approved the 46 consolidated policies in `scratch/production_ready_rls_patch.sql`.
- [ ] Reviewed and approved the 18-column signature and security definer posture of `fn_auth_lookup_user`.
- [ ] Approved creating role `app_user` (`NOSUPERUSER`, `NOBYPASSRLS`) via `backend/prisma/setup_roles.sql`.
- [ ] Approved updating `backend/.env` `DATABASE_URL` to connect as `app_user`.
- [ ] Confirmed emergency rollback script `scratch/rollback_rls_patch.sql` is ready on standby.


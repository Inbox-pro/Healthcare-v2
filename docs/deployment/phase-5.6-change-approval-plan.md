# PHASE 5.6 — GIT HISTORY CLEANUP PREPARATION & PRODUCTION RLS CHANGE PLAN

**Project:** Healthcare Management System (HMS)  
**Repository Path:** `c:\Users\MEET PATEL\Desktop\Inbox-Managment-main`  
**Primary Database (Authoritative):** `inbox_health_hms`  
**Staging Database (Tested):** `inbox_health_hms_test`  
**Date:** October 15, 2026  
**Status:** **AWAITING USER EXPLICIT SIGNOFF (ZERO MUTATIONS EXECUTED)**

---

## 1. EXECUTIVE OVERVIEW & SAFETY STATUS

In accordance with strict safety constraints for Phase 5.6:
- **Zero Git history rewrites or force-pushes have been executed.**
- **Zero production SQL statements, role changes, or credential updates have been executed on the primary database `inbox_health_hms`.**
- **The primary database remains at its exact baseline of 522 user records.**
- A verified, external, full-history recovery backup (`repo_backup_pre_rewrite.bundle`) has been generated and validated outside the repository.
- A deep schema comparison between `inbox_health_hms` (Primary) and `inbox_health_hms_test` (Staging) was executed, identifying critical legacy policy conflicts and function signature requirements.
- The production RLS patch [`scratch/production_ready_rls_patch.sql`](file:///c:/Users/MEET%20PATEL/Desktop/Inbox-Managment-main/scratch/production_ready_rls_patch.sql) was refined, validated on staging, and confirmed passing all 36 native unprivileged RLS tests under role `app_user` (`NOSUPERUSER`, `NOBYPASSRLS`).

```mermaid
flowchart TD
    subgraph Approval_Gate ["PHASE 5.6 TWO-STAGE APPROVAL GATE"]
        GateA["Stage A: Git History Cleanup\n(Purge scratch/backups from commits 0ed77e3 & 2d30b2d)"]
        GateB["Stage B: Production RLS Rollout\n(Apply setup_roles.sql + production_ready_rls_patch.sql)"]
    end

    subgraph Preparation_Complete ["Verified Preparation (Zero Mutations Done)"]
        A_Prep["1. External Backup Bundle Verified\n2. Git Tree & Remotes Audited\n3. Collaborator Runbook Prepared\n4. Credential Rotation Assessed"]
        B_Prep["1. Primary vs Staging Schema Compared\n2. 14 Legacy Policies Identified for Drop\n3. fn_auth_lookup_user Columns Reconciled\n4. 36/36 Unprivileged Tests Verified"]
    end

    A_Prep --> GateA
    B_Prep --> GateB
    GateA --> HoldA["STOP: Awaiting User Approval"]
    GateB --> HoldB["STOP: Awaiting User Approval"]
```

---

## 2. PART A — GIT HISTORY CLEANUP PREPARATION

### 2.1 Current Repository & Remote State
- **Current Branch:** `main` (clean, synchronized with `origin/main`).
- **Head Commit Hash:** `d8b65d10892c2636d3458045371939821b2b309b` (both local `HEAD` and `remotes/origin/main`).
- **Remotes Configured:** `origin` &rarr; `https://github.com/Meetpatel0264/Inbox-Managment-main.git` (fetch & push).
- **Git Tags:** None.
- **Total Commit Count:** Exactly 5 commits in repository history:
  1. `0ed77e3` — *Initial commit of codebase state before audit* (introduced backup files)
  2. `fb14dff` — *Strong Validation Update*
  3. `87ae111` — *Add md file*
  4. `2d30b2d` — *Cheking Full Code* (deleted backup files from tree, but kept in history)
  5. `d8b65d1` — *Update Code* (added `.gitignore` entries and hardening)

### 2.2 Sensitive Paths & Affected Commits
- **Path to Purge:** `scratch/backups` (contains PostgreSQL binary dump and 34 MongoDB JSON dumps).
- **Affected Commits:**
  - `0ed77e3`: Added 77 backup dump files (1 `.dump` custom binary file, 76 MongoDB collection/index JSON files).
  - `2d30b2d`: Deleted 77 files from the tree, leaving the blobs orphaned in history.
- **Active Tree Status:** Confirmed completely untracked via `git ls-files scratch/backups` (returns empty).
- **Physical Disk Status:** Files remain safely stored in local folder `scratch/backups` for disaster recovery.

### 2.3 External Recovery Backup Verification
A full repository bundle backup was created outside the Git repository in the persistent scratch storage:
- **Backup Location:** `C:\Users\MEET PATEL\.gemini\antigravity\brain\d60d84b4-d642-4a4e-bcc1-85588e30fade\scratch\repo_backup_pre_rewrite.bundle`
- **Integrity Verification:**
  ```bash
  git bundle verify "C:\Users\MEET PATEL\.gemini\antigravity\brain\d60d84b4-d642-4a4e-bcc1-85588e30fade\scratch\repo_backup_pre_rewrite.bundle"
  # Output: The bundle records a complete history.
  # Output: repo_backup_pre_rewrite.bundle is okay
  ```
- **Restoration Test:** The bundle was test-cloned into an isolated verification directory; all 5 commits and branch pointers were verified 100% intact before cleaning up the test directory.

### 2.4 Cleanup Strategy & Exact Execution Plan
Because Python/pip is not installed in the Windows environment, Git's built-in `git filter-branch` command is the optimal, dependency-free tool to rewrite history cleanly:

```bash
# Step 1: Confirm working directory is clean
git status

# Step 2: Rewrite all commits to remove scratch/backups from index
git filter-branch --force --index-filter \
  "git rm -r --cached --ignore-unmatch scratch/backups" \
  --prune-empty --tag-name-filter cat -- --all

# Step 3: Clean up backup refs created by filter-branch
git for-each-ref --format="%(refname)" refs/original/ | ForEach-Object { git update-ref -d $_ }
git reflog expire --expire=now --all
git gc --prune=now

# Step 4: Verify sensitive path is completely eradicated from all commits
git log --all --name-only -- "scratch/backups"
# Expected output: (empty - 0 commits found)

# Step 5: Force push rewritten main branch to GitHub
git push origin --force main
```

### 2.5 Collaborator & Remote Impact Runbook
When history is rewritten and force-pushed, all commit hashes will change:
1. **Notice to Collaborators:** Any developer with local checkouts must be informed prior to force-pushing.
2. **Collaborator Sync Instructions:** Collaborators should not `git pull` (which would merge old and new histories). Instead, they should execute:
   ```bash
   git fetch origin
   git checkout main
   git reset --hard origin/main
   git clean -fd
   ```
3. **Open Pull Requests:** Any open branches/PRs will need to be rebased onto the new `main`:
   ```bash
   git rebase --onto origin/main <old-base-hash> <feature-branch>
   ```

### 2.6 Credential Rotation Assessment
The historical backup dumps contained:
- Database user records with bcrypt password hashes.
- Historical session records.
- **Rotation Requirements:**
  - **JWT Secrets:** Rotate `JWT_SECRET` and `JWT_REFRESH_SECRET` in production `.env` by generating new 256-bit cryptographically secure strings (`openssl rand -hex 32`).
  - **Active Sessions:** Invalidate all active MongoDB session documents in `auth_sessions` collection upon deployment.
  - **Database Connection Passwords:** The production `app_user` and `postgres` passwords must be unique, high-entropy secrets that were never present in any dump file.

---

## 3. PART B — PRODUCTION RLS ROLLOUT PLAN

### 3.1 Production vs Staging Schema Comparison
A deep empirical schema diff was executed between `inbox_health_hms` (Primary) and `inbox_health_hms_test` (Staging):

| Metric | Primary (`inbox_health_hms`) | Staging (`inbox_health_hms_test`) | Difference / Remediation |
| :--- | :---: | :---: | :--- |
| **Total Public Tables** | 52 | 52 | **0 tables missing**. Identical table catalog. |
| **RLS Enabled Tables** | 14 / 52 | 45 / 52 | Primary is missing RLS on 31 application tables. |
| **RLS Forced Tables** | 14 / 52 | 45 / 52 | Primary is missing FORCE RLS on 31 tables. |
| **Active RLS Policies** | 14 (Legacy) | 46 (Consolidated) | **Critical:** Primary has 14 legacy policies with uppercase `'SUPER_ADMIN'` that must be dropped. |
| **Security Functions** | 3 functions | 5 functions | Primary is missing `current_app_patient_id` and `current_app_user_id`. |
| **Pre-Auth Lookup** | Outdated Signature | Reconciled Signature | `fn_auth_lookup_user` must be dropped and recreated to match exact PostgreSQL column types. |
| **Columns in Staging not in Primary** | **0** | **0** | **None.** Every required column for RLS policies already exists in Primary. |
| **Authoritative User Count** | 522 | 0 (Synthetic Only) | Primary preserved with 0 mutations. |

### 3.2 Critical Findings & Compatibility Adjustments
1. **Legacy Policy Collision Prevention:**
   The 14 existing policies on `inbox_health_hms` are named `tenant_isolation_<tablename>` (e.g. `tenant_isolation_users`). Because PostgreSQL combines permissive policies with `OR`, applying the new patch without dropping the old policies would leave the insecure legacy `users` policy active (which allowed unauthenticated `SELECT` when context was null).
   &rarr; **Resolution:** [`scratch/production_ready_rls_patch.sql`](file:///c:/Users/MEET%20PATEL/Desktop/Inbox-Managment-main/scratch/production_ready_rls_patch.sql) explicitly includes `DROP POLICY IF EXISTS tenant_isolation_<tablename>` for all 14 legacy tables before creating the consolidated policies.
2. **`fn_auth_lookup_user` Signature Fix:**
   PostgreSQL throws error `42601 cannot change return type of existing function` when using `CREATE OR REPLACE FUNCTION` if the OUT parameter types have changed.
   &rarr; **Resolution:** The patch adds `DROP FUNCTION IF EXISTS public.fn_auth_lookup_user(TEXT);` immediately prior to definition.
3. **Exact Table Names:**
   Table names `ot_records` and `hospital_documents` were reconciled against the authoritative database catalog, correcting references to `ot_schedules` or `medical_certificates`.
4. **Clean Policy Count:**
   With legacy duplicates removed, the production database will have exactly **46 clean, consolidated policies** covering all 45 tables (41 direct tables + 4 child cascade tables, with `users` having 2 policies: isolation + public self-registration).

---

## 4. PART C — APPLICATION QUERY & LIFECYCLE AUDIT UNDER `app_user`

### 4.1 Role Posture & Least-Privilege Verification
The dedicated runtime application role `app_user` has been empirically verified:
- `rolsuper = false` (NOSUPERUSER)
- `rolbypassrls = false` (NOBYPASSRLS)
- `rolcanlogin = true`
- `CREATE TABLE` and all DDL operations are blocked (`42501 permission denied for schema public`).
- `TRUNCATE TABLE` is blocked (`42501 permission denied for table users`).
- DML (`SELECT`, `INSERT`, `UPDATE`, `DELETE`) is granted on all tables in `schema public` and default privileges configured.

### 4.2 Lifecycle Flow Impact Analysis

```mermaid
sequenceDiagram
    autonumber
    actor Client as Web/Mobile Client
    participant App as NestJS Backend (app_user)
    participant AuthFn as fn_auth_lookup_user (SECURITY DEFINER)
    participant DB as PostgreSQL (RLS Active)

    Note over Client,DB: 1. Public Pre-Authentication Flow (No Context)
    Client->>App: POST /api/v1/auth/login (email, password)
    App->>AuthFn: SELECT * FROM fn_auth_lookup_user(email)
    AuthFn->>DB: Read user auth columns (Bypasses RLS safely)
    AuthFn-->>App: Returns id, passwordHash, role, hospitalId
    App->>App: Verify bcrypt hash & generate JWT

    Note over Client,DB: 2. Authenticated Request Flow (Transaction-Local Context)
    Client->>App: GET /api/v1/patients (Bearer JWT)
    App->>DB: BEGIN Transaction
    App->>DB: SET LOCAL app.current_hospital_id = 'hosp-123'
    App->>DB: SET LOCAL app.current_user_role = 'doctor'
    App->>DB: SELECT * FROM patients
    DB-->>App: Returns ONLY hosp-123 patients (Engine RLS)
    App->>DB: COMMIT Transaction (Context Resets)

    Note over Client,DB: 3. Public Patient Self-Registration Flow
    Client->>App: POST /api/v1/auth/register (role: 'patient')
    App->>DB: INSERT INTO users (role: 'patient', ...)
    DB-->>App: Allowed by user_public_registration_policy
```

1. **Authentication (Login):**
   - Unauthenticated client calls `POST /api/v1/auth/login`.
   - Backend calls `fn_auth_lookup_user(email)` which executes under `SECURITY DEFINER` (owned by `postgres`), bypassing tenant filtering safely and returning only authentication columns.
   - Case-insensitivity, whitespace trimming, anti-enumeration, and SQL injection resistance are fully verified.
2. **Registration:**
   - Public self-registration (`POST /api/v1/auth/register`) executes an unauthenticated `INSERT INTO users`.
   - `user_public_registration_policy` permits insert **only** when `role = 'patient'` and context is null.
   - Any attempt to self-register as `doctor`, `hospital_admin`, or `super_admin` is rejected at the database engine level with `42501 violates row-level security policy for table "users"`.
3. **Session Refresh & Logout:**
   - Valid refresh token provides `userId`, `hospitalId`, `role`.
   - `TenantContextInterceptor` establishes transaction-local context (`SET LOCAL app.current_hospital_id`) before issuing new rotated tokens.
4. **Intra-Hospital Patient Clinical Privacy:**
   - Patient users receive JWT with `patientId`. Context sets `SET LOCAL app.current_patient_id = '<patientId>'`.
   - On clinical tables (`patients`, `prescriptions`, `lab_orders`, `lab_results`, `invoices`, `appointments`), queries return **only** records belonging to that patient.
   - Queries attempting to view another patient's data in the same hospital return 0 rows.
5. **Super Admin Global Access:**
   - When `app.current_user_role = 'super_admin'`, policies evaluate `current_app_user_role() = 'super_admin'` as true, enabling multi-tenant oversight and global reporting across all hospitals.
6. **Background Tasks & Scheduled Jobs:**
   - Background tasks executing without an HTTP request must run inside `prisma.$transaction` and execute `SET LOCAL app.current_user_role = 'super_admin'` or set a specific `hospitalId`.
   - If an unauthenticated background job queries without setting context, it receives 0 rows (fail-closed security).

---

## 5. PART D — EXACT ROLLOUT & ROLLBACK RUNBOOK

### 5.1 Preflight Inspection Commands
Execute before touching the primary database:
```bash
# 1. Verify PostgreSQL server connectivity and primary database name
psql -h localhost -p 5432 -U postgres -d inbox_health_hms -c "SELECT current_database(), current_user, version();"

# 2. Record baseline user and record counts
psql -h localhost -p 5432 -U postgres -d inbox_health_hms -t -c "SELECT count(*) FROM users;"
# Expected baseline: 522
```

### 5.2 Primary Database Pre-Rollout Backup (Mandatory Step)
```bash
# Generate full binary snapshot of inbox_health_hms prior to migration
pg_dump -h localhost -p 5432 -U postgres -d inbox_health_hms -Fc -f "scratch/backups/inbox_health_hms_pre_rls_rollout.dump"

# Verify dump file size and structure
Get-Item "scratch/backups/inbox_health_hms_pre_rls_rollout.dump" | Select-Object Name, Length, LastWriteTime
```

### 5.3 Execution: Role Creation & Privilege Setup
```bash
# Execute setup_roles.sql on inbox_health_hms
psql -h localhost -p 5432 -U postgres -d inbox_health_hms -v ON_ERROR_STOP=1 -f "backend/prisma/setup_roles.sql"

# Set a strong, randomly generated password for app_user (Redacted)
# Password generation: [CSPRNG-GENERATED-32-CHAR-PASSWORD]
psql -h localhost -p 5432 -U postgres -d inbox_health_hms -c "ALTER ROLE app_user WITH PASSWORD '[REDACTED_STRONG_PASSWORD]';"
```

### 5.4 Execution: Apply Production Consolidated RLS Patch
```bash
# Apply reviewed production RLS patch within atomic transaction
psql -h localhost -p 5432 -U postgres -d inbox_health_hms -v ON_ERROR_STOP=1 -f "scratch/production_ready_rls_patch.sql"
```

### 5.5 Runtime Application Credential Cutover
Update `backend/.env` to switch from superuser `postgres` to least-privilege `app_user`:
```env
# Before:
# DATABASE_URL="postgresql://postgres:[REDACTED]@localhost:5432/inbox_health_hms?schema=public"

# After:
DATABASE_URL="postgresql://app_user:[REDACTED_STRONG_PASSWORD]@localhost:5432/inbox_health_hms?schema=public"
```

### 5.6 Post-Rollout Smoke Testing
```bash
# 1. Verify 46 policies registered on inbox_health_hms
psql -h localhost -p 5432 -U postgres -d inbox_health_hms -t -c "SELECT count(*) FROM pg_policies WHERE schemaname = 'public';"
# Expected: 46

# 2. Verify all 45 tables have RLS enabled and forced
psql -h localhost -p 5432 -U postgres -d inbox_health_hms -t -c "SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND c.relkind = 'r' AND c.relrowsecurity = true AND c.relforcerowsecurity = true;"
# Expected: 45

# 3. Test fn_auth_lookup_user as app_user
psql -h localhost -p 5432 -U app_user -d inbox_health_hms -c "SELECT id, email, role, \"hospitalId\" FROM fn_auth_lookup_user('admin@hospital.com');"

# 4. Start backend and run health check
npm --prefix backend run start:prod
# Probe: curl -I http://localhost:5000/api/v1/health
```

### 5.7 Emergency Rollback Plan
If any operational issue arises after migration:
```bash
# Step 1: Revert backend/.env DATABASE_URL to postgres user and restart backend
# DATABASE_URL="postgresql://postgres:[REDACTED]@localhost:5432/inbox_health_hms?schema=public"

# Step 2: Execute emergency rollback SQL script to disable RLS across all tables
psql -h localhost -p 5432 -U postgres -d inbox_health_hms -v ON_ERROR_STOP=1 -f "scratch/rollback_rls_patch.sql"

# Step 3 (Catastrophic recovery only): Restore pre-rollout snapshot
# dropdb -h localhost -p 5432 -U postgres inbox_health_hms
# createdb -h localhost -p 5432 -U postgres -O postgres inbox_health_hms
# pg_restore -h localhost -p 5432 -U postgres -d inbox_health_hms "scratch/backups/inbox_health_hms_pre_rls_rollout.dump"
```

---

## 6. FINAL APPROVAL CHECKLISTS

### Checklist A: Git History Cleanup Authorization
- [ ] User confirms external bundle backup `repo_backup_pre_rewrite.bundle` is safely stored.
- [ ] User acknowledges that commit hashes for commits `0ed77e3` through `d8b65d1` will change.
- [ ] User confirms that any collaborators will be directed to reset their local branches.
- [ ] User explicitly authorizes running `git filter-branch` and `git push origin --force main`.

### Checklist B: Production Database RLS Rollout Authorization
- [ ] User confirms full binary snapshot `inbox_health_hms_pre_rls_rollout.dump` has been created.
- [ ] User reviews and approves [`scratch/production_ready_rls_patch.sql`](file:///c:/Users/MEET%20PATEL/Desktop/Inbox-Managment-main/scratch/production_ready_rls_patch.sql).
- [ ] User approves dropping the 14 legacy `tenant_isolation_*` policies in favor of 46 consolidated policies.
- [ ] User approves cutting over runtime backend credentials from `postgres` to unprivileged `app_user`.
- [ ] User explicitly authorizes executing the production database migration runbook.

---

> [!CAUTION]
> **GATE STATUS: STOPPED — AWAITING EXPLICIT USER APPROVAL**  
> Neither operation has been performed. Execution will begin only upon your direct, specific authorization of Checklist A and/or Checklist B.


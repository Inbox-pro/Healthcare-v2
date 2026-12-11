-- ============================================================================
-- POSTGRESQL ROW-LEVEL SECURITY (RLS): canonical policy set
-- Multi-tenant hospital isolation, patient privacy, and per-command write rights.
--
-- This file is the single source of the RLS policies. The same content is the newest RLS
-- migration, prisma/migrations/20261210120000_rls_write_policies/migration.sql (what
-- deployments apply), and prisma/apply_rls.sql (kept for the existing runbooks). Keep the
-- three identical. The older migration 20261209150000_rls_hardening is history: this script
-- drops and recreates every policy on the tables it manages, so it applies cleanly whether
-- or not that one ran first.
--
-- Safe to run at any time and any number of times:
--   * tables that do not exist yet are skipped (e.g. docker-entrypoint-initdb.d, which runs
--     before migrations);
--   * every existing policy on a managed table is dropped first. Permissive policies are
--     OR-ed together by PostgreSQL, so a single leftover permissive policy from an older
--     script (e.g. one with "OR hospitalId IS NULL") would silently widen access.
--
-- Session settings are written per transaction by the API (PrismaService.scopeTransaction):
--   app.current_hospital_id, app.current_user_role, app.current_user_id, app.current_patient_id
-- Server-internal work with no signed-in user (login, refresh, registration lookups, demo
-- seeding) runs with role 'super_admin' (TenantContextService.runSystemContext or
-- withTenantContext({ role: 'super_admin' })). No policy grants anything to a missing role.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Context readers. Unset and empty settings both read as NULL.
-- ----------------------------------------------------------------------------
-- A transaction-local set_config leaves the setting as '' (not NULL) on a pooled connection
-- after commit, so without NULLIF an empty role was a "known, non-patient" role.
CREATE OR REPLACE FUNCTION current_app_hospital_id() RETURNS TEXT AS $$
BEGIN
  RETURN NULLIF(current_setting('app.current_hospital_id', true), '');
END;
$$ LANGUAGE plpgsql STABLE;

CREATE OR REPLACE FUNCTION current_app_user_role() RETURNS TEXT AS $$
BEGIN
  RETURN NULLIF(current_setting('app.current_user_role', true), '');
END;
$$ LANGUAGE plpgsql STABLE;

CREATE OR REPLACE FUNCTION current_app_patient_id() RETURNS TEXT AS $$
BEGIN
  RETURN NULLIF(current_setting('app.current_patient_id', true), '');
END;
$$ LANGUAGE plpgsql STABLE;

CREATE OR REPLACE FUNCTION current_app_user_id() RETURNS TEXT AS $$
BEGIN
  RETURN NULLIF(current_setting('app.current_user_id', true), '');
END;
$$ LANGUAGE plpgsql STABLE;

-- ----------------------------------------------------------------------------
-- 2. Guard on users: RLS cannot compare old and new values, so a trigger stops an
--    application role from changing an account's role or hospital unless it is a
--    super_admin, or a hospital_admin acting inside its own hospital (and never granting
--    super_admin). Roles that bypass RLS (table owner, migrations, seed) are not limited.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION users_guard_privileged_columns() RETURNS TRIGGER AS $$
DECLARE
  actor_role TEXT := current_app_user_role();
  bypasses BOOLEAN;
BEGIN
  SELECT (rolsuper OR rolbypassrls) INTO bypasses FROM pg_roles WHERE rolname = current_user;
  IF COALESCE(bypasses, false) THEN
    RETURN NEW;
  END IF;
  IF NEW."role"::text IS DISTINCT FROM OLD."role"::text
     OR NEW."hospitalId" IS DISTINCT FROM OLD."hospitalId" THEN
    IF actor_role = 'super_admin' THEN
      RETURN NEW;
    END IF;
    IF actor_role = 'hospital_admin'
       AND OLD."hospitalId" = current_app_hospital_id()
       AND NEW."hospitalId" = current_app_hospital_id()
       AND NEW."role"::text <> 'super_admin' THEN
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'Only an administrator may change an account''s role or hospital'
      USING ERRCODE = 'insufficient_privilege';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DO $$
BEGIN
  IF to_regclass('public.users') IS NOT NULL THEN
    DROP TRIGGER IF EXISTS users_guard_privileged_columns ON "users";
    CREATE TRIGGER users_guard_privileged_columns
      BEFORE UPDATE ON "users"
      FOR EACH ROW EXECUTE FUNCTION users_guard_privileged_columns();
  END IF;
END;
$$;

-- ----------------------------------------------------------------------------
-- 3. Policies
-- ----------------------------------------------------------------------------
-- Building blocks (all fail closed: a NULL comparison is never true):
--   tenant  : current_app_user_role() = 'super_admin' OR "hospitalId" = current_app_hospital_id()
--   staff   : current_app_user_role() IS NOT NULL AND current_app_user_role() <> 'patient'
--             (an unknown or empty role is NOT treated as staff)
--   own(col): col = current_app_patient_id()
-- Reading and writing are separate policies: a patient may read their own clinical records
-- but write only what the patient portal offers (booking and changing their own
-- appointments, uploading their own documents, editing their own patient record).
-- Rows with a NULL hospitalId are never writable by tenant users. Read-only exceptions:
-- the shared catalogues (medicines, imaging_tests) and a user's own system-wide notifications.
DO $$
DECLARE
  t TEXT;
  p RECORD;
  cmd TEXT;
  tenant_expr CONSTANT TEXT :=
    $q$current_app_user_role() = 'super_admin' OR "hospitalId" = current_app_hospital_id()$q$;
  staff_expr CONSTANT TEXT :=
    $q$(current_app_user_role() IS NOT NULL AND current_app_user_role() <> 'patient')$q$;
  -- Staff writes: super_admin, or staff of the row's hospital.
  staff_write_expr CONSTANT TEXT :=
    $q$current_app_user_role() = 'super_admin'
       OR ("hospitalId" = current_app_hospital_id()
           AND current_app_user_role() IS NOT NULL AND current_app_user_role() <> 'patient')$q$;
  -- A patient's own row in their hospital.
  patient_own_expr CONSTANT TEXT :=
    $q$(current_app_user_role() = 'patient'
        AND "hospitalId" = current_app_hospital_id()
        AND "patientId" = current_app_patient_id())$q$;

  -- Tables with a hospitalId and no patient-owned rows.
  tenant_tables TEXT[] := ARRAY[
    'departments', 'doctors', 'doctor_availabilities', 'nurses', 'staff',
    'medicines', 'medicine_categories', 'suppliers', 'medicine_batches', 'stock_movements',
    'inventories', 'rooms', 'lab_categories', 'lab_tests', 'imaging_tests',
    'blood_banks', 'ambulances'
  ];
  -- Tables with a hospitalId and a patientId: tenant isolation plus own-data privacy.
  clinical_tables TEXT[] := ARRAY[
    'appointments', 'vitals', 'consultations', 'prescriptions',
    'pharmacy_transactions', 'pharmacy_dispenses', 'emergencies',
    'ipd_admissions', 'discharge_summaries',
    'lab_orders', 'lab_samples', 'lab_results',
    'radiology_orders', 'radiology_reports', 'ot_records',
    'invoices', 'payments', 'insurance_claims', 'hospital_documents'
  ];
  -- Patient self-service writes on clinical tables: table, command.
  patient_writes TEXT[][] := ARRAY[
    ['appointments',       'INSERT'],
    ['appointments',       'UPDATE'],
    ['hospital_documents', 'INSERT']
  ];
  -- Child tables isolated through their parent: child, parent, FK column.
  child_tables TEXT[][] := ARRAY[
    ['invoice_items',      'invoices',      'invoiceId'],
    ['prescription_items', 'prescriptions', 'prescriptionId'],
    ['lab_order_items',    'lab_orders',    'labOrderId'],
    ['lab_result_items',   'lab_results',   'labResultId']
  ];
  -- Global tables without a hospitalId.
  global_tables TEXT[] := ARRAY[
    'hospitals', 'roles', 'permissions', 'role_permissions', 'auth_sessions', 'password_reset_tokens'
  ];
  managed TEXT[];
  pair TEXT[];
BEGIN
  managed := tenant_tables || clinical_tables || global_tables
    || ARRAY['patients', 'users', 'notifications', 'beds', 'audit_logs',
             'invoice_items', 'prescription_items', 'lab_order_items', 'lab_result_items'];

  -- Enable + force RLS and drop every existing policy on the managed tables.
  FOREACH t IN ARRAY managed LOOP
    CONTINUE WHEN to_regclass(format('public.%I', t)) IS NULL;
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    FOR p IN SELECT policyname FROM pg_policies WHERE schemaname = 'public' AND tablename = t LOOP
      EXECUTE format('DROP POLICY %I ON %I', p.policyname, t);
    END LOOP;
  END LOOP;

  -- Hospital isolation.
  FOREACH t IN ARRAY tenant_tables LOOP
    CONTINUE WHEN to_regclass(format('public.%I', t)) IS NULL;
    EXECUTE format(
      'CREATE POLICY tenant_isolation_policy ON %I FOR ALL USING (%s) WITH CHECK (%s)',
      t, tenant_expr, tenant_expr);
  END LOOP;

  -- Clinical tables. Read: hospital isolation, and a patient sees only their own rows.
  -- Write: staff of the hospital (plus the patient self-service writes below).
  FOREACH t IN ARRAY clinical_tables LOOP
    CONTINUE WHEN to_regclass(format('public.%I', t)) IS NULL;
    EXECUTE format(
      'CREATE POLICY clinical_read_policy ON %I FOR SELECT
         USING (current_app_user_role() = ''super_admin''
                OR ("hospitalId" = current_app_hospital_id()
                    AND (%2$s OR "patientId" = current_app_patient_id())))',
      t, staff_expr);
    EXECUTE format('CREATE POLICY clinical_staff_insert_policy ON %I FOR INSERT WITH CHECK (%s)',
      t, staff_write_expr);
    EXECUTE format('CREATE POLICY clinical_staff_update_policy ON %I FOR UPDATE USING (%s) WITH CHECK (%s)',
      t, staff_write_expr, staff_write_expr);
    EXECUTE format('CREATE POLICY clinical_staff_delete_policy ON %I FOR DELETE USING (%s)',
      t, staff_write_expr);
  END LOOP;

  FOREACH pair SLICE 1 IN ARRAY patient_writes LOOP
    CONTINUE WHEN to_regclass(format('public.%I', pair[1])) IS NULL;
    cmd := pair[2];
    IF cmd = 'INSERT' THEN
      EXECUTE format('CREATE POLICY patient_self_insert_policy ON %I FOR INSERT WITH CHECK (%s)',
        pair[1], patient_own_expr);
    ELSIF cmd = 'UPDATE' THEN
      EXECUTE format('CREATE POLICY patient_self_update_policy ON %I FOR UPDATE USING (%s) WITH CHECK (%s)',
        pair[1], patient_own_expr, patient_own_expr);
    END IF;
  END LOOP;

  -- Patient master records: a patient sees and edits only their own record; staff create,
  -- edit and delete within their hospital.
  IF to_regclass('public.patients') IS NOT NULL THEN
    EXECUTE format(
      'CREATE POLICY patient_master_read_policy ON "patients" FOR SELECT
         USING (current_app_user_role() = ''super_admin''
                OR ("hospitalId" = current_app_hospital_id()
                    AND (%1$s OR "id" = current_app_patient_id() OR "customId" = current_app_patient_id())))',
      staff_expr);
    EXECUTE format('CREATE POLICY patient_master_staff_insert_policy ON "patients" FOR INSERT WITH CHECK (%s)',
      staff_write_expr);
    EXECUTE format(
      'CREATE POLICY patient_master_update_policy ON "patients" FOR UPDATE
         USING (%1$s OR (current_app_user_role() = ''patient'' AND "hospitalId" = current_app_hospital_id()
                         AND ("id" = current_app_patient_id() OR "customId" = current_app_patient_id())))
         WITH CHECK (%1$s OR (current_app_user_role() = ''patient'' AND "hospitalId" = current_app_hospital_id()
                         AND ("id" = current_app_patient_id() OR "customId" = current_app_patient_id())))',
      staff_write_expr);
    EXECUTE format('CREATE POLICY patient_master_staff_delete_policy ON "patients" FOR DELETE USING (%s)',
      staff_write_expr);
  END IF;

  -- Users. Read: staff see their hospital's accounts; anyone sees their own.
  -- Create: hospital_admin; other staff only patient (portal) accounts; registration creates
  -- the caller's own account with the caller's role. Edit: hospital_admin; other staff only
  -- patient accounts; anyone their own account (the trigger above keeps role and hospital
  -- out of reach). Delete: hospital_admin. All within the caller's hospital.
  IF to_regclass('public.users') IS NOT NULL THEN
    EXECUTE format(
      'CREATE POLICY user_read_policy ON "users" FOR SELECT
         USING (current_app_user_role() = ''super_admin''
                OR ("hospitalId" = current_app_hospital_id() AND %1$s)
                OR "id" = current_app_user_id())',
      staff_expr);
    EXECUTE format(
      'CREATE POLICY user_insert_policy ON "users" FOR INSERT
         WITH CHECK (current_app_user_role() = ''super_admin''
                OR ("hospitalId" = current_app_hospital_id()
                    AND (current_app_user_role() = ''hospital_admin''
                         OR (%1$s AND "role"::text = ''patient'')
                         OR ("id" = current_app_user_id() AND "role"::text = current_app_user_role()))))',
      staff_expr);
    EXECUTE format(
      'CREATE POLICY user_update_policy ON "users" FOR UPDATE
         USING (current_app_user_role() = ''super_admin''
                OR ("hospitalId" = current_app_hospital_id()
                    AND (current_app_user_role() = ''hospital_admin'' OR (%1$s AND "role"::text = ''patient'')))
                OR "id" = current_app_user_id())
         WITH CHECK (current_app_user_role() = ''super_admin''
                OR ("hospitalId" = current_app_hospital_id()
                    AND (current_app_user_role() = ''hospital_admin'' OR (%1$s AND "role"::text = ''patient'')))
                OR "id" = current_app_user_id())',
      staff_expr);
    EXECUTE
      'CREATE POLICY user_delete_policy ON "users" FOR DELETE
         USING (current_app_user_role() = ''super_admin''
                OR ("hospitalId" = current_app_hospital_id() AND current_app_user_role() = ''hospital_admin''))';
  END IF;

  -- Audit trail: anyone in a hospital records events there; staff read them; entries are
  -- never changed or removed, except by super_admin.
  IF to_regclass('public.audit_logs') IS NOT NULL THEN
    EXECUTE format(
      'CREATE POLICY audit_read_policy ON "audit_logs" FOR SELECT
         USING (current_app_user_role() = ''super_admin''
                OR ("hospitalId" = current_app_hospital_id() AND %s))',
      staff_expr);
    EXECUTE format('CREATE POLICY audit_insert_policy ON "audit_logs" FOR INSERT WITH CHECK (%s)', tenant_expr);
    EXECUTE 'CREATE POLICY audit_super_admin_update_policy ON "audit_logs" FOR UPDATE
               USING (current_app_user_role() = ''super_admin'') WITH CHECK (current_app_user_role() = ''super_admin'')';
    EXECUTE 'CREATE POLICY audit_super_admin_delete_policy ON "audit_logs" FOR DELETE
               USING (current_app_user_role() = ''super_admin'')';
  END IF;

  -- Notifications: hospital isolation, plus the user's own system-wide (hospitalId NULL) ones.
  IF to_regclass('public.notifications') IS NOT NULL THEN
    EXECUTE format(
      'CREATE POLICY tenant_notification_policy ON "notifications" FOR ALL
         USING (%1$s OR ("hospitalId" IS NULL AND "userId" = current_app_user_id()))
         WITH CHECK (%1$s OR ("hospitalId" IS NULL AND "userId" = current_app_user_id()))',
      tenant_expr);
  END IF;

  -- Beds: staff see their hospital's beds. Patients (who may view the bed board) see free
  -- beds and their own bed, never who occupies the others, and cannot change beds.
  IF to_regclass('public.beds') IS NOT NULL THEN
    EXECUTE format(
      'CREATE POLICY tenant_bed_policy ON "beds" FOR ALL
         USING (current_app_user_role() = ''super_admin''
                OR ("hospitalId" = current_app_hospital_id()
                    AND (%1$s OR "patientId" IS NULL OR "patientId" = current_app_patient_id())))
         WITH CHECK (current_app_user_role() = ''super_admin''
                OR ("hospitalId" = current_app_hospital_id() AND %1$s))',
      staff_expr);
  END IF;

  -- Shared catalogues (hospitalId NULL): readable by authenticated users, never writable.
  FOREACH t IN ARRAY ARRAY['medicines', 'imaging_tests'] LOOP
    CONTINUE WHEN to_regclass(format('public.%I', t)) IS NULL;
    EXECUTE format(
      'CREATE POLICY shared_catalogue_read_policy ON %I FOR SELECT
         USING ("hospitalId" IS NULL AND current_app_user_role() IS NOT NULL)',
      t);
  END LOOP;

  -- Child tables: readable through a readable parent, writable through a parent the caller
  -- may write (so a patient can read their invoice items but not change them).
  FOREACH pair SLICE 1 IN ARRAY child_tables LOOP
    CONTINUE WHEN to_regclass(format('public.%I', pair[1])) IS NULL;
    EXECUTE format(
      'CREATE POLICY child_read_policy ON %1$I FOR SELECT
         USING (current_app_user_role() = ''super_admin'' OR EXISTS (
           SELECT 1 FROM %2$I parent
            WHERE parent.id = %1$I.%3$I
              AND parent."hospitalId" = current_app_hospital_id()
              AND (%4$s OR parent."patientId" = current_app_patient_id())))',
      pair[1], pair[2], pair[3], staff_expr);
    EXECUTE format(
      'CREATE POLICY child_staff_write_policy ON %1$I FOR ALL
         USING (current_app_user_role() = ''super_admin'' OR EXISTS (
           SELECT 1 FROM %2$I parent
            WHERE parent.id = %1$I.%3$I
              AND parent."hospitalId" = current_app_hospital_id()
              AND %4$s))
         WITH CHECK (current_app_user_role() = ''super_admin'' OR EXISTS (
           SELECT 1 FROM %2$I parent
            WHERE parent.id = %1$I.%3$I
              AND parent."hospitalId" = current_app_hospital_id()
              AND %4$s))',
      pair[1], pair[2], pair[3], staff_expr);
  END LOOP;

  -- Hospitals: a hospital's own users read it and its hospital_admin edits it; creating and
  -- deleting hospitals is for super_admin.
  IF to_regclass('public.hospitals') IS NOT NULL THEN
    EXECUTE 'CREATE POLICY hospital_read_policy ON "hospitals" FOR SELECT
               USING (current_app_user_role() = ''super_admin'' OR "id" = current_app_hospital_id())';
    EXECUTE 'CREATE POLICY hospital_admin_update_policy ON "hospitals" FOR UPDATE
               USING (current_app_user_role() = ''super_admin''
                      OR ("id" = current_app_hospital_id() AND current_app_user_role() = ''hospital_admin''))
               WITH CHECK (current_app_user_role() = ''super_admin''
                      OR ("id" = current_app_hospital_id() AND current_app_user_role() = ''hospital_admin''))';
    EXECUTE 'CREATE POLICY hospital_super_admin_insert_policy ON "hospitals" FOR INSERT
               WITH CHECK (current_app_user_role() = ''super_admin'')';
    EXECUTE 'CREATE POLICY hospital_super_admin_delete_policy ON "hospitals" FOR DELETE
               USING (current_app_user_role() = ''super_admin'')';
  END IF;

  -- RBAC reference data: readable by any signed-in role, changed by super_admin only.
  FOREACH t IN ARRAY ARRAY['roles', 'permissions', 'role_permissions'] LOOP
    CONTINUE WHEN to_regclass(format('public.%I', t)) IS NULL;
    EXECUTE format('CREATE POLICY rbac_read_policy ON %I FOR SELECT USING (current_app_user_role() IS NOT NULL)', t);
    EXECUTE format(
      'CREATE POLICY rbac_super_admin_write_policy ON %I FOR ALL
         USING (current_app_user_role() = ''super_admin'') WITH CHECK (current_app_user_role() = ''super_admin'')',
      t);
  END LOOP;

  -- Sessions: a user's own; a hospital_admin may end the sessions of their hospital's users
  -- (locking, suspending or deactivating an account).
  IF to_regclass('public.auth_sessions') IS NOT NULL THEN
    EXECUTE 'CREATE POLICY session_owner_policy ON "auth_sessions" FOR ALL
               USING (current_app_user_role() = ''super_admin''
                      OR "userId" = current_app_user_id()
                      OR (current_app_user_role() = ''hospital_admin'' AND EXISTS (
                            SELECT 1 FROM "users" u
                             WHERE u."id" = "auth_sessions"."userId"
                               AND u."hospitalId" = current_app_hospital_id())))
               WITH CHECK (current_app_user_role() = ''super_admin'' OR "userId" = current_app_user_id())';
  END IF;

  -- Password reset tokens: only the account's own (reset flows run in that user's context).
  IF to_regclass('public.password_reset_tokens') IS NOT NULL THEN
    EXECUTE 'CREATE POLICY reset_token_owner_policy ON "password_reset_tokens" FOR ALL
               USING (current_app_user_role() = ''super_admin'' OR "userId" = current_app_user_id())
               WITH CHECK (current_app_user_role() = ''super_admin'' OR "userId" = current_app_user_id())';
  END IF;
END;
$$;

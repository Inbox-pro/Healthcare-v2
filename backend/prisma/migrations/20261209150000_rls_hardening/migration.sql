-- ============================================================================
-- POSTGRESQL ROW-LEVEL SECURITY (RLS): canonical policy set
-- Multi-tenant hospital isolation and patient privacy.
--
-- This file is the single source of the RLS policies. The same content is the migration
-- prisma/migrations/20261209150000_rls_hardening/migration.sql (what deployments apply) and
-- prisma/apply_rls.sql (kept for the existing runbooks). Keep the three identical.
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
-- 2. Policies
-- ----------------------------------------------------------------------------
-- Building blocks (all fail closed: a NULL comparison is never true):
--   tenant  : current_app_user_role() = 'super_admin' OR "hospitalId" = current_app_hospital_id()
--   staff   : current_app_user_role() IS NOT NULL AND current_app_user_role() <> 'patient'
--             (an unknown or empty role is NOT treated as staff)
--   own(col): col = current_app_patient_id()
-- Rows with a NULL hospitalId are never writable by tenant users. Read-only exceptions:
-- the shared catalogues (medicines, imaging_tests) and a user's own system-wide notifications.
DO $$
DECLARE
  t TEXT;
  p RECORD;
  tenant_expr CONSTANT TEXT :=
    $q$current_app_user_role() = 'super_admin' OR "hospitalId" = current_app_hospital_id()$q$;
  staff_expr CONSTANT TEXT :=
    $q$(current_app_user_role() IS NOT NULL AND current_app_user_role() <> 'patient')$q$;

  -- Tables with a hospitalId and no patient-owned rows.
  tenant_tables TEXT[] := ARRAY[
    'departments', 'doctors', 'doctor_availabilities', 'nurses', 'staff',
    'medicines', 'medicine_categories', 'suppliers', 'medicine_batches', 'stock_movements',
    'inventories', 'rooms', 'lab_categories', 'lab_tests', 'imaging_tests',
    'blood_banks', 'ambulances', 'audit_logs'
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
  -- Child tables isolated through their parent: child, parent, FK column.
  child_tables TEXT[][] := ARRAY[
    ['invoice_items',      'invoices',      'invoiceId'],
    ['prescription_items', 'prescriptions', 'prescriptionId'],
    ['lab_order_items',    'lab_orders',    'labOrderId'],
    ['lab_result_items',   'lab_results',   'labResultId']
  ];
  managed TEXT[];
  child TEXT[];
BEGIN
  managed := tenant_tables || clinical_tables || ARRAY['patients', 'users', 'notifications', 'beds',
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

  -- Hospital isolation + patients only see and write their own rows.
  FOREACH t IN ARRAY clinical_tables LOOP
    CONTINUE WHEN to_regclass(format('public.%I', t)) IS NULL;
    EXECUTE format(
      'CREATE POLICY tenant_clinical_isolation_policy ON %I FOR ALL
         USING (current_app_user_role() = ''super_admin''
                OR ("hospitalId" = current_app_hospital_id()
                    AND (%2$s OR "patientId" = current_app_patient_id())))
         WITH CHECK (current_app_user_role() = ''super_admin''
                OR ("hospitalId" = current_app_hospital_id()
                    AND (%2$s OR "patientId" = current_app_patient_id())))',
      t, staff_expr);
  END LOOP;

  -- Patient master records: a patient sees only their own record.
  IF to_regclass('public.patients') IS NOT NULL THEN
    EXECUTE format(
      'CREATE POLICY tenant_patient_master_policy ON "patients" FOR ALL
         USING (current_app_user_role() = ''super_admin''
                OR ("hospitalId" = current_app_hospital_id()
                    AND (%1$s OR "id" = current_app_patient_id() OR "customId" = current_app_patient_id())))
         WITH CHECK (current_app_user_role() = ''super_admin''
                OR ("hospitalId" = current_app_hospital_id()
                    AND (%1$s OR "id" = current_app_patient_id() OR "customId" = current_app_patient_id())))',
      staff_expr);
  END IF;

  -- Users: hospital isolation (users without a hospital are visible to super_admin only).
  IF to_regclass('public.users') IS NOT NULL THEN
    EXECUTE format(
      'CREATE POLICY tenant_user_isolation_policy ON "users" FOR ALL USING (%s) WITH CHECK (%s)',
      tenant_expr, tenant_expr);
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

  -- Child tables: visible and writable only through a visible parent.
  FOREACH child SLICE 1 IN ARRAY child_tables LOOP
    CONTINUE WHEN to_regclass(format('public.%I', child[1])) IS NULL;
    EXECUTE format(
      'CREATE POLICY tenant_child_isolation_policy ON %1$I FOR ALL
         USING (current_app_user_role() = ''super_admin'' OR EXISTS (
           SELECT 1 FROM %2$I parent
            WHERE parent.id = %1$I.%3$I
              AND parent."hospitalId" = current_app_hospital_id()
              AND (%4$s OR parent."patientId" = current_app_patient_id())))
         WITH CHECK (current_app_user_role() = ''super_admin'' OR EXISTS (
           SELECT 1 FROM %2$I parent
            WHERE parent.id = %1$I.%3$I
              AND parent."hospitalId" = current_app_hospital_id()
              AND (%4$s OR parent."patientId" = current_app_patient_id())))',
      child[1], child[2], child[3], staff_expr);
  END LOOP;
END;
$$;

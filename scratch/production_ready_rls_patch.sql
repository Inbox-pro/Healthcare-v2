-- ==============================================================================
-- Production Row-Level Security (RLS) Consolidation Patch
-- Target Database: inbox_health_hms (Authoritative Primary Database)
-- Execution Prerequisite: Full binary backup (pg_dump -Fc) must be verified first.
-- ==============================================================================

BEGIN;

-- ------------------------------------------------------------------------------
-- 1. Helper Functions for Transaction-Local Session Context (GUC)
-- ------------------------------------------------------------------------------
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

CREATE OR REPLACE FUNCTION current_app_user_id() RETURNS TEXT AS $$
BEGIN
  RETURN NULLIF(current_setting('app.current_user_id', true), '');
END;
$$ LANGUAGE plpgsql STABLE;

CREATE OR REPLACE FUNCTION current_app_patient_id() RETURNS TEXT AS $$
BEGIN
  RETURN NULLIF(current_setting('app.current_patient_id', true), '');
END;
$$ LANGUAGE plpgsql STABLE;

-- ------------------------------------------------------------------------------
-- 2. Pre-Authentication Lookup Function (SECURITY DEFINER)
-- ------------------------------------------------------------------------------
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

-- Restrict execution: accessible to runtime application role
REVOKE ALL ON FUNCTION public.fn_auth_lookup_user(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.fn_auth_lookup_user(TEXT) TO app_user, postgres;

-- ------------------------------------------------------------------------------
-- 3. Drop Legacy Policies on Primary Database
-- ------------------------------------------------------------------------------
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

-- ------------------------------------------------------------------------------
-- 4. Enable & Force RLS Across All 45 Application Tables
-- ------------------------------------------------------------------------------
DO $$
DECLARE
  t TEXT;
  all_tables TEXT[] := ARRAY[
    -- Standard Facility Tables (22)
    'departments', 'doctors', 'doctor_availabilities', 'nurses', 'staff',
    'medicines', 'pharmacy_transactions', 'inventories', 'emergencies',
    'rooms', 'beds', 'lab_tests', 'imaging_tests', 'blood_banks',
    'ambulances', 'notifications', 'audit_logs',
    'medicine_categories', 'suppliers', 'medicine_batches', 'stock_movements',
    'lab_categories',
    -- Clinical Patient Tables (17)
    'appointments', 'vitals', 'consultations', 'prescriptions',
    'pharmacy_dispenses', 'ipd_admissions', 'discharge_summaries',
    'lab_orders', 'lab_samples', 'lab_results',
    'radiology_orders', 'radiology_reports', 'ot_records',
    'invoices', 'payments', 'insurance_claims', 'hospital_documents',
    -- Master / Dedicated Tables (2)
    'patients', 'users',
    -- Child Cascade Tables (4)
    'invoice_items', 'prescription_items', 'lab_order_items', 'lab_result_items'
  ];
BEGIN
  FOREACH t IN ARRAY all_tables LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', t);
    EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY;', t);
  END LOOP;
END $$;

-- ------------------------------------------------------------------------------
-- 5. Standard Facility Tenant Isolation Policies (22 Tables)
-- ------------------------------------------------------------------------------
DO $$
DECLARE
  t TEXT;
  facility_tables TEXT[] := ARRAY[
    'departments', 'doctors', 'doctor_availabilities', 'nurses', 'staff',
    'medicines', 'pharmacy_transactions', 'inventories', 'emergencies',
    'rooms', 'beds', 'lab_tests', 'imaging_tests', 'blood_banks',
    'ambulances', 'notifications', 'audit_logs',
    'medicine_categories', 'suppliers', 'medicine_batches', 'stock_movements',
    'lab_categories'
  ];
BEGIN
  FOREACH t IN ARRAY facility_tables LOOP
    EXECUTE format('
      DROP POLICY IF EXISTS tenant_isolation_policy ON %I;
      CREATE POLICY tenant_isolation_policy ON %I
        FOR ALL
        USING (
          current_app_user_role() = ''super_admin''
          OR "hospitalId" = current_app_hospital_id()
        )
        WITH CHECK (
          current_app_user_role() = ''super_admin''
          OR "hospitalId" = current_app_hospital_id()
        );
    ', t, t);
  END LOOP;
END $$;

-- ------------------------------------------------------------------------------
-- 6. Clinical Tables Tenant Isolation + Patient Privacy Policies (17 Tables)
-- ------------------------------------------------------------------------------
DO $$
DECLARE
  t TEXT;
  clinical_tables TEXT[] := ARRAY[
    'appointments', 'vitals', 'consultations', 'prescriptions',
    'pharmacy_dispenses', 'ipd_admissions', 'discharge_summaries',
    'lab_orders', 'lab_samples', 'lab_results',
    'radiology_orders', 'radiology_reports', 'ot_records',
    'invoices', 'payments', 'insurance_claims', 'hospital_documents'
  ];
BEGIN
  FOREACH t IN ARRAY clinical_tables LOOP
    EXECUTE format('
      DROP POLICY IF EXISTS tenant_clinical_isolation_policy ON %I;
      CREATE POLICY tenant_clinical_isolation_policy ON %I
        FOR ALL
        USING (
          current_app_user_role() = ''super_admin''
          OR (
            "hospitalId" = current_app_hospital_id()
            AND (
              current_app_user_role() IS NULL
              OR current_app_user_role() != ''patient''
              OR "patientId" = current_app_patient_id()
            )
          )
        )
        WITH CHECK (
          current_app_user_role() = ''super_admin''
          OR (
            "hospitalId" = current_app_hospital_id()
            AND (
              current_app_user_role() IS NULL
              OR current_app_user_role() != ''patient''
              OR "patientId" = current_app_patient_id()
            )
          )
        );
    ', t, t);
  END LOOP;
END $$;

-- ------------------------------------------------------------------------------
-- 7. Patient Master Table Policy (patients)
-- ------------------------------------------------------------------------------
DROP POLICY IF EXISTS tenant_patient_master_policy ON "patients";
CREATE POLICY tenant_patient_master_policy ON "patients"
  FOR ALL
  USING (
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
  )
  WITH CHECK (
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
  );

-- ------------------------------------------------------------------------------
-- 8. Users Table Policies (tenant_user_isolation_policy + public registration)
-- ------------------------------------------------------------------------------
DROP POLICY IF EXISTS tenant_user_isolation_policy ON "users";
CREATE POLICY tenant_user_isolation_policy ON "users"
  FOR ALL
  USING (
    current_app_user_role() = 'super_admin'
    OR "hospitalId" = current_app_hospital_id()
  )
  WITH CHECK (
    current_app_user_role() = 'super_admin'
    OR "hospitalId" = current_app_hospital_id()
  );

DROP POLICY IF EXISTS user_public_registration_policy ON "users";
CREATE POLICY user_public_registration_policy ON "users"
  FOR INSERT
  WITH CHECK (
    role = 'patient'
    AND current_app_user_role() IS NULL
  );

-- ------------------------------------------------------------------------------
-- 9. Child Cascade Policies (invoice_items, prescription_items, lab_order_items, lab_result_items)
-- ------------------------------------------------------------------------------
DROP POLICY IF EXISTS tenant_invoice_items_policy ON "invoice_items";
CREATE POLICY tenant_invoice_items_policy ON "invoice_items"
  FOR ALL
  USING (
    current_app_user_role() = 'super_admin'
    OR EXISTS (
      SELECT 1 FROM "invoices" i
      WHERE i.id = "invoice_items"."invoiceId"
        AND i."hospitalId" = current_app_hospital_id()
        AND (
          current_app_user_role() IS NULL
          OR current_app_user_role() != 'patient'
          OR i."patientId" = current_app_patient_id()
        )
    )
  )
  WITH CHECK (
    current_app_user_role() = 'super_admin'
    OR EXISTS (
      SELECT 1 FROM "invoices" i
      WHERE i.id = "invoice_items"."invoiceId"
        AND i."hospitalId" = current_app_hospital_id()
        AND (
          current_app_user_role() IS NULL
          OR current_app_user_role() != 'patient'
          OR i."patientId" = current_app_patient_id()
        )
    )
  );

DROP POLICY IF EXISTS tenant_prescription_items_policy ON "prescription_items";
CREATE POLICY tenant_prescription_items_policy ON "prescription_items"
  FOR ALL
  USING (
    current_app_user_role() = 'super_admin'
    OR EXISTS (
      SELECT 1 FROM "prescriptions" p
      WHERE p.id = "prescription_items"."prescriptionId"
        AND p."hospitalId" = current_app_hospital_id()
        AND (
          current_app_user_role() IS NULL
          OR current_app_user_role() != 'patient'
          OR p."patientId" = current_app_patient_id()
        )
    )
  )
  WITH CHECK (
    current_app_user_role() = 'super_admin'
    OR EXISTS (
      SELECT 1 FROM "prescriptions" p
      WHERE p.id = "prescription_items"."prescriptionId"
        AND p."hospitalId" = current_app_hospital_id()
        AND (
          current_app_user_role() IS NULL
          OR current_app_user_role() != 'patient'
          OR p."patientId" = current_app_patient_id()
        )
    )
  );

DROP POLICY IF EXISTS tenant_lab_order_items_policy ON "lab_order_items";
CREATE POLICY tenant_lab_order_items_policy ON "lab_order_items"
  FOR ALL
  USING (
    current_app_user_role() = 'super_admin'
    OR EXISTS (
      SELECT 1 FROM "lab_orders" lo
      WHERE lo.id = "lab_order_items"."labOrderId"
        AND lo."hospitalId" = current_app_hospital_id()
        AND (
          current_app_user_role() IS NULL
          OR current_app_user_role() != 'patient'
          OR lo."patientId" = current_app_patient_id()
        )
    )
  )
  WITH CHECK (
    current_app_user_role() = 'super_admin'
    OR EXISTS (
      SELECT 1 FROM "lab_orders" lo
      WHERE lo.id = "lab_order_items"."labOrderId"
        AND lo."hospitalId" = current_app_hospital_id()
        AND (
          current_app_user_role() IS NULL
          OR current_app_user_role() != 'patient'
          OR lo."patientId" = current_app_patient_id()
        )
    )
  );

DROP POLICY IF EXISTS tenant_lab_result_items_policy ON "lab_result_items";
CREATE POLICY tenant_lab_result_items_policy ON "lab_result_items"
  FOR ALL
  USING (
    current_app_user_role() = 'super_admin'
    OR EXISTS (
      SELECT 1 FROM "lab_results" lr
      JOIN "lab_orders" lo ON lo.id = lr."labOrderId"
      WHERE lr.id = "lab_result_items"."labResultId"
        AND lr."hospitalId" = current_app_hospital_id()
        AND (
          current_app_user_role() IS NULL
          OR current_app_user_role() != 'patient'
          OR lr."patientId" = current_app_patient_id()
        )
    )
  )
  WITH CHECK (
    current_app_user_role() = 'super_admin'
    OR EXISTS (
      SELECT 1 FROM "lab_results" lr
      JOIN "lab_orders" lo ON lo.id = lr."labOrderId"
      WHERE lr.id = "lab_result_items"."labResultId"
        AND lr."hospitalId" = current_app_hospital_id()
        AND (
          current_app_user_role() IS NULL
          OR current_app_user_role() != 'patient'
          OR lr."patientId" = current_app_patient_id()
        )
    )
  );

COMMIT;

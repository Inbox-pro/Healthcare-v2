-- ==============================================================================
-- Migration: 20261014120000_enable_row_level_security
-- Multi-Tenant Hospital Isolation & Patient Privacy via PostgreSQL Engine RLS
-- ==============================================================================

-- 1. Helper Functions to read transaction-local session settings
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

-- 2. Tenant Table List
-- Tables with direct 'hospitalId' column
DO $$
DECLARE
  t TEXT;
  tenant_tables TEXT[] := ARRAY[
    'users', 'departments', 'doctors', 'doctor_availabilities', 'nurses',
    'staff', 'patients', 'appointments', 'vitals', 'consultations',
    'prescriptions', 'medicines', 'pharmacy_transactions', 'inventories',
    'emergencies', 'rooms', 'beds', 'ipd_admissions', 'discharge_summaries',
    'lab_tests', 'lab_orders', 'lab_results', 'imaging_tests', 'radiology_orders',
    'radiology_reports', 'ot_records', 'invoices', 'payments', 'insurance_claims',
    'blood_banks', 'ambulances', 'hospital_documents', 'notifications', 'audit_logs'
  ];
  clinical_patient_tables TEXT[] := ARRAY[
    'appointments', 'vitals', 'consultations', 'prescriptions',
    'ipd_admissions', 'discharge_summaries', 'lab_orders', 'lab_results',
    'radiology_orders', 'radiology_reports', 'ot_records', 'invoices',
    'payments', 'insurance_claims', 'hospital_documents'
  ];
BEGIN
  -- Enable and Force RLS across all direct tenant tables
  FOREACH t IN ARRAY tenant_tables LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY;', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY;', t);
  END LOOP;

  -- Enable and Force RLS on child tables
  ALTER TABLE "invoice_items" ENABLE ROW LEVEL SECURITY;
  ALTER TABLE "invoice_items" FORCE ROW LEVEL SECURITY;

  ALTER TABLE "prescription_items" ENABLE ROW LEVEL SECURITY;
  ALTER TABLE "prescription_items" FORCE ROW LEVEL SECURITY;

  ALTER TABLE "lab_order_items" ENABLE ROW LEVEL SECURITY;
  ALTER TABLE "lab_order_items" FORCE ROW LEVEL SECURITY;

  -- Create Tenant Isolation Policies on standard facility tables (non-patient specific)
  -- For tables without patientId:
  FOREACH t IN ARRAY ARRAY[
    'departments', 'doctors', 'doctor_availabilities', 'nurses', 'staff',
    'medicines', 'pharmacy_transactions', 'inventories', 'emergencies',
    'rooms', 'beds', 'lab_tests', 'imaging_tests', 'blood_banks',
    'ambulances', 'notifications', 'audit_logs'
  ] LOOP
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

  -- Create Combined Tenant Isolation + Patient Privacy Policies on clinical tables
  FOREACH t IN ARRAY clinical_patient_tables LOOP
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
END;
$$;

-- Specific Policy for Patients Table (combines hospital isolation & own-data privacy)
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

-- Specific Policy for Users Table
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

-- Child Table Policies (cascade isolation through parent record)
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
    )
  );

DROP POLICY IF EXISTS tenant_lab_order_items_policy ON "lab_order_items";
CREATE POLICY tenant_lab_order_items_policy ON "lab_order_items"
  FOR ALL
  USING (
    current_app_user_role() = 'super_admin'
    OR EXISTS (
      SELECT 1 FROM "lab_orders" l
      WHERE l.id = "lab_order_items"."labOrderId"
        AND l."hospitalId" = current_app_hospital_id()
        AND (
          current_app_user_role() IS NULL
          OR current_app_user_role() != 'patient'
          OR l."patientId" = current_app_patient_id()
        )
    )
  )
  WITH CHECK (
    current_app_user_role() = 'super_admin'
    OR EXISTS (
      SELECT 1 FROM "lab_orders" l
      WHERE l.id = "lab_order_items"."labOrderId"
        AND l."hospitalId" = current_app_hospital_id()
    )
  );


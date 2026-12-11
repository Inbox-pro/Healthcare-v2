-- ==============================================================================
-- Migration: 20261023140000_add_missing_pharmacy_and_lab_tables
-- Completes schema alignment for Pharmacy, Laboratory, and Stock modules
-- Enables and Forces Row-Level Security on all new tenant tables
-- ==============================================================================

-- DropForeignKey
ALTER TABLE "lab_order_items" DROP CONSTRAINT IF EXISTS "lab_order_items_labTestId_fkey";
ALTER TABLE "lab_results" DROP CONSTRAINT IF EXISTS "lab_results_labTestId_fkey";

-- AlterTable
ALTER TABLE "lab_order_items" ADD COLUMN IF NOT EXISTS "instructions" TEXT,
ADD COLUMN IF NOT EXISTS "specimenType" TEXT DEFAULT 'Blood',
ADD COLUMN IF NOT EXISTS "testCode" TEXT,
ALTER COLUMN "labTestId" DROP NOT NULL,
ALTER COLUMN "price" SET DEFAULT 0;

-- AlterTable
ALTER TABLE "lab_orders" ADD COLUMN IF NOT EXISTS "appointmentId" TEXT,
ADD COLUMN IF NOT EXISTS "collectionNotes" TEXT,
ADD COLUMN IF NOT EXISTS "consultationId" TEXT,
ADD COLUMN IF NOT EXISTS "doctorCustomId" TEXT,
ADD COLUMN IF NOT EXISTS "patientCustomId" TEXT,
ADD COLUMN IF NOT EXISTS "priority" TEXT NOT NULL DEFAULT 'Normal',
ADD COLUMN IF NOT EXISTS "sampleCollectedBy" TEXT,
ADD COLUMN IF NOT EXISTS "sampleIdentifier" TEXT,
ADD COLUMN IF NOT EXISTS "testCategory" TEXT,
ADD COLUMN IF NOT EXISTS "testName" TEXT,
ADD COLUMN IF NOT EXISTS "verifiedBy" TEXT;

-- AlterTable
ALTER TABLE "lab_results" ADD COLUMN IF NOT EXISTS "abnormalFlag" TEXT NOT NULL DEFAULT 'Normal',
ADD COLUMN IF NOT EXISTS "doctorId" TEXT,
ADD COLUMN IF NOT EXISTS "doctorName" TEXT,
ADD COLUMN IF NOT EXISTS "enteredBy" TEXT,
ADD COLUMN IF NOT EXISTS "hasCriticalValues" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN IF NOT EXISTS "patientName" TEXT,
ADD COLUMN IF NOT EXISTS "referenceRange" TEXT,
ADD COLUMN IF NOT EXISTS "remarks" TEXT,
ADD COLUMN IF NOT EXISTS "resultText" TEXT,
ADD COLUMN IF NOT EXISTS "reviewedAt" TIMESTAMP(3),
ADD COLUMN IF NOT EXISTS "reviewedBy" TEXT,
ADD COLUMN IF NOT EXISTS "specimenType" TEXT DEFAULT 'Blood',
ADD COLUMN IF NOT EXISTS "testCode" TEXT,
ADD COLUMN IF NOT EXISTS "testName" TEXT,
ADD COLUMN IF NOT EXISTS "testedBy" TEXT,
ADD COLUMN IF NOT EXISTS "unit" TEXT,
ADD COLUMN IF NOT EXISTS "verifiedBy" TEXT,
ALTER COLUMN "labTestId" DROP NOT NULL,
ALTER COLUMN "resultValue" DROP NOT NULL,
ALTER COLUMN "status" SET DEFAULT 'Result Ready';

-- AlterTable
ALTER TABLE "lab_tests" ADD COLUMN IF NOT EXISTS "categoryId" TEXT,
ADD COLUMN IF NOT EXISTS "description" TEXT,
ADD COLUMN IF NOT EXISTS "isArchived" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN IF NOT EXISTS "preparationInstructions" TEXT,
ADD COLUMN IF NOT EXISTS "specimenType" TEXT DEFAULT 'Blood',
ADD COLUMN IF NOT EXISTS "turnaroundTime" TEXT DEFAULT '24 hours',
ADD COLUMN IF NOT EXISTS "unit" TEXT,
ALTER COLUMN "price" SET DEFAULT 0;

-- AlterTable
ALTER TABLE "medicines" ADD COLUMN IF NOT EXISTS "categoryId" TEXT,
ADD COLUMN IF NOT EXISTS "isArchived" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN IF NOT EXISTS "purchasePrice" DOUBLE PRECISION NOT NULL DEFAULT 0,
ADD COLUMN IF NOT EXISTS "unit" TEXT NOT NULL DEFAULT 'Tablets';

-- CreateTable
CREATE TABLE IF NOT EXISTS "password_reset_tokens" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "isUsed" BOOLEAN NOT NULL DEFAULT false,
    "ipAddress" TEXT NOT NULL DEFAULT '',
    "userAgent" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "password_reset_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "medicine_categories" (
    "id" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "status" TEXT NOT NULL DEFAULT 'Active',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "medicine_categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "suppliers" (
    "id" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "contactPerson" TEXT,
    "email" TEXT,
    "phone" TEXT,
    "address" TEXT,
    "status" TEXT NOT NULL DEFAULT 'Active',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "suppliers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "medicine_batches" (
    "id" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "medicineId" TEXT NOT NULL,
    "supplierId" TEXT,
    "batchNumber" TEXT NOT NULL,
    "expiryDate" TEXT NOT NULL,
    "purchasePrice" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "sellingPrice" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "initialQuantity" INTEGER NOT NULL DEFAULT 0,
    "currentQuantity" INTEGER NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'Active',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "medicine_batches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "stock_movements" (
    "id" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "medicineId" TEXT NOT NULL,
    "batchId" TEXT,
    "movementType" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "balanceAfter" INTEGER NOT NULL DEFAULT 0,
    "reference" TEXT,
    "notes" TEXT,
    "createdBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "stock_movements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "pharmacy_dispenses" (
    "id" TEXT NOT NULL,
    "customId" TEXT,
    "hospitalId" TEXT NOT NULL,
    "prescriptionId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "pharmacistId" TEXT,
    "pharmacistName" TEXT,
    "totalAmount" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'Completed',
    "dispensedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "items" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "pharmacy_dispenses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "lab_categories" (
    "id" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "lab_categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "lab_samples" (
    "id" TEXT NOT NULL,
    "customId" TEXT,
    "hospitalId" TEXT NOT NULL,
    "labOrderId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "specimenType" TEXT NOT NULL DEFAULT 'Blood',
    "sampleIdentifier" TEXT,
    "collectionNotes" TEXT,
    "collectedBy" TEXT,
    "collectedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "status" TEXT NOT NULL DEFAULT 'Collected',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "lab_samples_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "lab_result_items" (
    "id" TEXT NOT NULL,
    "labResultId" TEXT NOT NULL,
    "parameter" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "numericValue" DOUBLE PRECISION,
    "unit" TEXT NOT NULL DEFAULT '',
    "referenceRange" TEXT NOT NULL DEFAULT '',
    "isAbnormal" BOOLEAN NOT NULL DEFAULT false,
    "isCritical" BOOLEAN NOT NULL DEFAULT false,
    "remarks" TEXT,

    CONSTRAINT "lab_result_items_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "password_reset_tokens_tokenHash_key" ON "password_reset_tokens"("tokenHash");
CREATE INDEX IF NOT EXISTS "password_reset_tokens_userId_expiresAt_idx" ON "password_reset_tokens"("userId", "expiresAt");
CREATE INDEX IF NOT EXISTS "password_reset_tokens_tokenHash_isUsed_idx" ON "password_reset_tokens"("tokenHash", "isUsed");

CREATE INDEX IF NOT EXISTS "medicine_categories_hospitalId_isActive_idx" ON "medicine_categories"("hospitalId", "isActive");
CREATE UNIQUE INDEX IF NOT EXISTS "medicine_categories_hospitalId_name_key" ON "medicine_categories"("hospitalId", "name");

CREATE INDEX IF NOT EXISTS "suppliers_hospitalId_isActive_idx" ON "suppliers"("hospitalId", "isActive");
CREATE UNIQUE INDEX IF NOT EXISTS "suppliers_hospitalId_name_key" ON "suppliers"("hospitalId", "name");

CREATE INDEX IF NOT EXISTS "medicine_batches_hospitalId_medicineId_idx" ON "medicine_batches"("hospitalId", "medicineId");
CREATE INDEX IF NOT EXISTS "medicine_batches_hospitalId_expiryDate_idx" ON "medicine_batches"("hospitalId", "expiryDate");
CREATE UNIQUE INDEX IF NOT EXISTS "medicine_batches_hospitalId_medicineId_batchNumber_key" ON "medicine_batches"("hospitalId", "medicineId", "batchNumber");

CREATE INDEX IF NOT EXISTS "stock_movements_hospitalId_medicineId_idx" ON "stock_movements"("hospitalId", "medicineId");
CREATE INDEX IF NOT EXISTS "stock_movements_hospitalId_createdAt_idx" ON "stock_movements"("hospitalId", "createdAt");

CREATE UNIQUE INDEX IF NOT EXISTS "pharmacy_dispenses_customId_key" ON "pharmacy_dispenses"("customId");
CREATE INDEX IF NOT EXISTS "pharmacy_dispenses_hospitalId_prescriptionId_idx" ON "pharmacy_dispenses"("hospitalId", "prescriptionId");
CREATE INDEX IF NOT EXISTS "pharmacy_dispenses_hospitalId_patientId_idx" ON "pharmacy_dispenses"("hospitalId", "patientId");

CREATE UNIQUE INDEX IF NOT EXISTS "lab_categories_hospitalId_name_key" ON "lab_categories"("hospitalId", "name");

CREATE UNIQUE INDEX IF NOT EXISTS "lab_samples_customId_key" ON "lab_samples"("customId");
CREATE INDEX IF NOT EXISTS "lab_samples_hospitalId_labOrderId_idx" ON "lab_samples"("hospitalId", "labOrderId");
CREATE INDEX IF NOT EXISTS "lab_samples_hospitalId_status_idx" ON "lab_samples"("hospitalId", "status");

CREATE INDEX IF NOT EXISTS "lab_result_items_labResultId_idx" ON "lab_result_items"("labResultId");

-- Foreign Keys
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'password_reset_tokens_userId_fkey') THEN
    ALTER TABLE "password_reset_tokens" ADD CONSTRAINT "password_reset_tokens_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'medicines_categoryId_fkey') THEN
    ALTER TABLE "medicines" ADD CONSTRAINT "medicines_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "medicine_categories"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'medicine_categories_hospitalId_fkey') THEN
    ALTER TABLE "medicine_categories" ADD CONSTRAINT "medicine_categories_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "hospitals"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'suppliers_hospitalId_fkey') THEN
    ALTER TABLE "suppliers" ADD CONSTRAINT "suppliers_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "hospitals"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'medicine_batches_hospitalId_fkey') THEN
    ALTER TABLE "medicine_batches" ADD CONSTRAINT "medicine_batches_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "hospitals"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'medicine_batches_medicineId_fkey') THEN
    ALTER TABLE "medicine_batches" ADD CONSTRAINT "medicine_batches_medicineId_fkey" FOREIGN KEY ("medicineId") REFERENCES "medicines"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'medicine_batches_supplierId_fkey') THEN
    ALTER TABLE "medicine_batches" ADD CONSTRAINT "medicine_batches_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "suppliers"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'stock_movements_hospitalId_fkey') THEN
    ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "hospitals"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'stock_movements_medicineId_fkey') THEN
    ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_medicineId_fkey" FOREIGN KEY ("medicineId") REFERENCES "medicines"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'stock_movements_batchId_fkey') THEN
    ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "medicine_batches"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'pharmacy_dispenses_hospitalId_fkey') THEN
    ALTER TABLE "pharmacy_dispenses" ADD CONSTRAINT "pharmacy_dispenses_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "hospitals"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'pharmacy_dispenses_prescriptionId_fkey') THEN
    ALTER TABLE "pharmacy_dispenses" ADD CONSTRAINT "pharmacy_dispenses_prescriptionId_fkey" FOREIGN KEY ("prescriptionId") REFERENCES "prescriptions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'pharmacy_dispenses_patientId_fkey') THEN
    ALTER TABLE "pharmacy_dispenses" ADD CONSTRAINT "pharmacy_dispenses_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "patients"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'lab_categories_hospitalId_fkey') THEN
    ALTER TABLE "lab_categories" ADD CONSTRAINT "lab_categories_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "hospitals"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'lab_tests_categoryId_fkey') THEN
    ALTER TABLE "lab_tests" ADD CONSTRAINT "lab_tests_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "lab_categories"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'lab_orders_doctorId_fkey') THEN
    ALTER TABLE "lab_orders" ADD CONSTRAINT "lab_orders_doctorId_fkey" FOREIGN KEY ("doctorId") REFERENCES "doctors"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'lab_order_items_labTestId_fkey') THEN
    ALTER TABLE "lab_order_items" ADD CONSTRAINT "lab_order_items_labTestId_fkey" FOREIGN KEY ("labTestId") REFERENCES "lab_tests"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'lab_samples_hospitalId_fkey') THEN
    ALTER TABLE "lab_samples" ADD CONSTRAINT "lab_samples_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "hospitals"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'lab_samples_labOrderId_fkey') THEN
    ALTER TABLE "lab_samples" ADD CONSTRAINT "lab_samples_labOrderId_fkey" FOREIGN KEY ("labOrderId") REFERENCES "lab_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'lab_samples_patientId_fkey') THEN
    ALTER TABLE "lab_samples" ADD CONSTRAINT "lab_samples_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "patients"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'lab_results_labTestId_fkey') THEN
    ALTER TABLE "lab_results" ADD CONSTRAINT "lab_results_labTestId_fkey" FOREIGN KEY ("labTestId") REFERENCES "lab_tests"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'lab_results_doctorId_fkey') THEN
    ALTER TABLE "lab_results" ADD CONSTRAINT "lab_results_doctorId_fkey" FOREIGN KEY ("doctorId") REFERENCES "doctors"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'lab_result_items_labResultId_fkey') THEN
    ALTER TABLE "lab_result_items" ADD CONSTRAINT "lab_result_items_labResultId_fkey" FOREIGN KEY ("labResultId") REFERENCES "lab_results"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END;
$$;

-- ==============================================================================
-- Row-Level Security Configuration
-- ==============================================================================

DO $$
DECLARE
  t TEXT;
  new_tenant_tables TEXT[] := ARRAY[
    'medicine_categories', 'suppliers', 'medicine_batches', 'stock_movements', 'lab_categories'
  ];
  new_clinical_tables TEXT[] := ARRAY[
    'pharmacy_dispenses', 'lab_samples'
  ];
BEGIN
  -- Enable and Force RLS on standard tenant tables
  FOREACH t IN ARRAY new_tenant_tables LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY;', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY;', t);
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

  -- Enable and Force RLS on clinical tables with patientId
  FOREACH t IN ARRAY new_clinical_tables LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY;', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY;', t);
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

-- Lab Result Items RLS
ALTER TABLE "lab_result_items" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "lab_result_items" FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_lab_result_items_policy ON "lab_result_items";
CREATE POLICY tenant_lab_result_items_policy ON "lab_result_items"
  FOR ALL
  USING (
    current_app_user_role() = 'super_admin'
    OR EXISTS (
      SELECT 1 FROM "lab_results" r
      WHERE r.id = "lab_result_items"."labResultId"
        AND r."hospitalId" = current_app_hospital_id()
    )
  )
  WITH CHECK (
    current_app_user_role() = 'super_admin'
    OR EXISTS (
      SELECT 1 FROM "lab_results" r
      WHERE r.id = "lab_result_items"."labResultId"
        AND r."hospitalId" = current_app_hospital_id()
    )
  );

-- Password Reset Tokens RLS
ALTER TABLE "password_reset_tokens" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "password_reset_tokens" FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_password_reset_tokens_policy ON "password_reset_tokens";
CREATE POLICY tenant_password_reset_tokens_policy ON "password_reset_tokens"
  FOR ALL
  USING (
    current_app_user_role() = 'super_admin'
    OR "userId" = current_app_user_id()
    OR current_app_user_role() IS NULL
  )
  WITH CHECK (
    current_app_user_role() = 'super_admin'
    OR "userId" = current_app_user_id()
    OR current_app_user_role() IS NULL
  );

-- ==============================================================================
-- Least-Privilege Role Grants
-- ==============================================================================
-- ==============================================================================
-- Least-Privilege Role Grants
-- ==============================================================================

DO $$
BEGIN
  -- Grant permissions to the production application role.
  IF EXISTS (
    SELECT 1 FROM pg_roles WHERE rolname = 'app_user'
  ) THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON
      "password_reset_tokens",
      "medicine_categories",
      "suppliers",
      "medicine_batches",
      "stock_movements",
      "pharmacy_dispenses",
      "lab_categories",
      "lab_samples",
      "lab_result_items"
    TO app_user;
  END IF;

  -- Test-only role is optional and must never block production migrations.
  IF EXISTS (
    SELECT 1 FROM pg_roles WHERE rolname = 'hms_isolated_test_user'
  ) THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON
      "password_reset_tokens",
      "medicine_categories",
      "suppliers",
      "medicine_batches",
      "stock_movements",
      "pharmacy_dispenses",
      "lab_categories",
      "lab_samples",
      "lab_result_items"
    TO hms_isolated_test_user;
  END IF;
END
$$;

GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO app_user;
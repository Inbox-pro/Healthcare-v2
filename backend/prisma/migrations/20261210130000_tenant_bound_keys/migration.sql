-- Tenant-bound records must belong to a hospital, and typed-in codes are unique per hospital.
--
-- 1. hospitalId becomes NOT NULL on 23 tenant-bound tables. users, audit_logs,
--    notifications, medicines and imaging_tests keep a nullable hospitalId: super admins,
--    system events and the shared catalogues have no hospital.
--    lab_orders, lab_results and lab_tests were already required in the schema (and on
--    databases built with db push) but not in the migrations; they are included here.
-- 2. Doctor, nurse and staff codes, bed codes and ambulance vehicle numbers were unique
--    across every hospital, so a second hospital could not reuse "DOC-001". They are now
--    unique within a hospital. Generated identifiers (invoice, receipt and claim numbers,
--    patient and record customIds) and user codes stay globally unique.
--
-- The migration refuses to run while any of those tables still has rows with no hospital,
-- and names them: assign those rows to their hospital first.
DO $$
DECLARE
  t TEXT;
  n BIGINT;
  bad TEXT := '';
BEGIN
  FOREACH t IN ARRAY ARRAY['ambulances','appointments','blood_banks','consultations','discharge_summaries','doctor_availabilities','doctors','emergencies','hospital_documents','insurance_claims','inventories','invoices','ipd_admissions','lab_orders','lab_results','lab_tests','nurses','ot_records','patients','payments','pharmacy_transactions','prescriptions','radiology_orders','radiology_reports','staff','vitals'] LOOP
    EXECUTE format('SELECT count(*) FROM %I WHERE "hospitalId" IS NULL', t) INTO n;
    IF n > 0 THEN
      bad := bad || format('%s (%s rows) ', t, n);
    END IF;
  END LOOP;
  IF bad <> '' THEN
    RAISE EXCEPTION 'Rows with no hospital must be assigned before hospitalId becomes required: %', bad;
  END IF;
END
$$;

-- DropIndex
DROP INDEX IF EXISTS "doctors_customId_key";

-- DropIndex
DROP INDEX IF EXISTS "nurses_customId_key";

-- DropIndex
DROP INDEX IF EXISTS "staff_customId_key";

-- DropIndex
DROP INDEX IF EXISTS "beds_customId_key";

-- DropIndex
DROP INDEX IF EXISTS "ambulances_vehicleNumber_key";

-- AlterTable
ALTER TABLE "doctors" ALTER COLUMN "hospitalId" SET NOT NULL;

-- AlterTable
ALTER TABLE "doctor_availabilities" ALTER COLUMN "hospitalId" SET NOT NULL;

-- AlterTable
ALTER TABLE "nurses" ALTER COLUMN "hospitalId" SET NOT NULL;

-- AlterTable
ALTER TABLE "staff" ALTER COLUMN "hospitalId" SET NOT NULL;

-- AlterTable
ALTER TABLE "patients" ALTER COLUMN "hospitalId" SET NOT NULL;

-- AlterTable
ALTER TABLE "appointments" ALTER COLUMN "hospitalId" SET NOT NULL;

-- AlterTable
ALTER TABLE "vitals" ALTER COLUMN "hospitalId" SET NOT NULL;

-- AlterTable
ALTER TABLE "consultations" ALTER COLUMN "hospitalId" SET NOT NULL;

-- AlterTable
ALTER TABLE "prescriptions" ALTER COLUMN "hospitalId" SET NOT NULL;

-- AlterTable
ALTER TABLE "pharmacy_transactions" ALTER COLUMN "hospitalId" SET NOT NULL;

-- AlterTable
ALTER TABLE "inventories" ALTER COLUMN "hospitalId" SET NOT NULL;

-- AlterTable
ALTER TABLE "emergencies" ALTER COLUMN "hospitalId" SET NOT NULL;

-- AlterTable
ALTER TABLE "ipd_admissions" ALTER COLUMN "hospitalId" SET NOT NULL;

-- AlterTable
ALTER TABLE "discharge_summaries" ALTER COLUMN "hospitalId" SET NOT NULL;

-- AlterTable
ALTER TABLE "radiology_orders" ALTER COLUMN "hospitalId" SET NOT NULL;

-- AlterTable
ALTER TABLE "radiology_reports" ALTER COLUMN "hospitalId" SET NOT NULL;

-- AlterTable
ALTER TABLE "ot_records" ALTER COLUMN "hospitalId" SET NOT NULL;

-- AlterTable
ALTER TABLE "invoices" ALTER COLUMN "hospitalId" SET NOT NULL;

-- AlterTable
ALTER TABLE "payments" ALTER COLUMN "hospitalId" SET NOT NULL;

-- AlterTable
ALTER TABLE "insurance_claims" ALTER COLUMN "hospitalId" SET NOT NULL;

-- AlterTable
ALTER TABLE "blood_banks" ALTER COLUMN "hospitalId" SET NOT NULL;

-- AlterTable
ALTER TABLE "ambulances" ALTER COLUMN "hospitalId" SET NOT NULL;

-- AlterTable
ALTER TABLE "hospital_documents" ALTER COLUMN "hospitalId" SET NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "doctors_hospitalId_customId_key" ON "doctors"("hospitalId", "customId");

-- CreateIndex
CREATE UNIQUE INDEX "nurses_hospitalId_customId_key" ON "nurses"("hospitalId", "customId");

-- CreateIndex
CREATE UNIQUE INDEX "staff_hospitalId_customId_key" ON "staff"("hospitalId", "customId");

-- CreateIndex
CREATE UNIQUE INDEX "beds_hospitalId_customId_key" ON "beds"("hospitalId", "customId");

-- CreateIndex
CREATE UNIQUE INDEX "ambulances_hospitalId_vehicleNumber_key" ON "ambulances"("hospitalId", "vehicleNumber");


-- AlterTable: required in schema.prisma, nullable in earlier migrations
ALTER TABLE "lab_orders" ALTER COLUMN "hospitalId" SET NOT NULL;
ALTER TABLE "lab_results" ALTER COLUMN "hospitalId" SET NOT NULL;
ALTER TABLE "lab_tests" ALTER COLUMN "hospitalId" SET NOT NULL;

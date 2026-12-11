-- ==============================================================================
-- Migration: 20261207120000_add_fields_previously_stored_in_mongodb
-- Adds the columns for profile and clinical fields that were only stored in
-- MongoDB, now that PostgreSQL is the single database.
--
-- Additive: every new column is nullable or has a default, so existing rows stay
-- valid and no data is changed or removed (the one constraint change is noted below). No RLS changes are needed: all tables
-- below already have row-level security, and policies apply to whole rows.
-- ==============================================================================

-- Doctors: OPD clinic timings and days
ALTER TABLE "doctors" ADD COLUMN IF NOT EXISTS "opdTimings" TEXT;
ALTER TABLE "doctors" ADD COLUMN IF NOT EXISTS "opdDays" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- Doctor availability: emergency on-call flag
ALTER TABLE "doctor_availabilities" ADD COLUMN IF NOT EXISTS "emergencyAvailability" BOOLEAN NOT NULL DEFAULT false;

-- Nurses: availability flag (separate from isActive / archival)
ALTER TABLE "nurses" ADD COLUMN IF NOT EXISTS "isAvailable" BOOLEAN NOT NULL DEFAULT true;

-- Staff: designation and salary
ALTER TABLE "staff" ADD COLUMN IF NOT EXISTS "designation" TEXT;
ALTER TABLE "staff" ADD COLUMN IF NOT EXISTS "salary" DOUBLE PRECISION NOT NULL DEFAULT 0;

-- Consultations: clinical narrative fields and follow-up interval
ALTER TABLE "consultations" ADD COLUMN IF NOT EXISTS "followUpDays" INTEGER;
ALTER TABLE "consultations" ADD COLUMN IF NOT EXISTS "historyOfPresentIllness" TEXT;
ALTER TABLE "consultations" ADD COLUMN IF NOT EXISTS "assessment" TEXT;

-- IPD admissions: clinical and administrative fields shown in the IPD module
ALTER TABLE "ipd_admissions" ADD COLUMN IF NOT EXISTS "admissionTime" TEXT;
ALTER TABLE "ipd_admissions" ADD COLUMN IF NOT EXISTS "admissionDiagnosis" TEXT;
ALTER TABLE "ipd_admissions" ADD COLUMN IF NOT EXISTS "attendingDoctorId" TEXT;
ALTER TABLE "ipd_admissions" ADD COLUMN IF NOT EXISTS "initialDeposit" DOUBLE PRECISION NOT NULL DEFAULT 0;
ALTER TABLE "ipd_admissions" ADD COLUMN IF NOT EXISTS "notes" TEXT;
ALTER TABLE "ipd_admissions" ADD COLUMN IF NOT EXISTS "doctorNotes" TEXT;
ALTER TABLE "ipd_admissions" ADD COLUMN IF NOT EXISTS "dischargeReason" TEXT;
ALTER TABLE "ipd_admissions" ADD COLUMN IF NOT EXISTS "transfers" JSONB;
ALTER TABLE "ipd_admissions" ADD COLUMN IF NOT EXISTS "createdBy" TEXT;
ALTER TABLE "ipd_admissions" ADD COLUMN IF NOT EXISTS "updatedBy" TEXT;

-- Beds: current admission link and equipment
ALTER TABLE "beds" ADD COLUMN IF NOT EXISTS "admissionId" TEXT;
ALTER TABLE "beds" ADD COLUMN IF NOT EXISTS "floor" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "beds" ADD COLUMN IF NOT EXISTS "type" TEXT;
ALTER TABLE "beds" ADD COLUMN IF NOT EXISTS "hasOxygen" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "beds" ADD COLUMN IF NOT EXISTS "hasVentilator" BOOLEAN NOT NULL DEFAULT false;

-- Rooms: display code and department
ALTER TABLE "rooms" ADD COLUMN IF NOT EXISTS "customId" TEXT;
ALTER TABLE "rooms" ADD COLUMN IF NOT EXISTS "departmentId" TEXT;
ALTER TABLE "rooms" ADD COLUMN IF NOT EXISTS "departmentName" TEXT;

-- Vitals: pain score and correction audit trail
ALTER TABLE "vitals" ADD COLUMN IF NOT EXISTS "painScore" INTEGER;
ALTER TABLE "vitals" ADD COLUMN IF NOT EXISTS "isCorrection" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "vitals" ADD COLUMN IF NOT EXISTS "correctionReason" TEXT;
ALTER TABLE "vitals" ADD COLUMN IF NOT EXISTS "previousValue" TEXT;

-- Discharge summaries: sections of the discharge document
ALTER TABLE "discharge_summaries" ADD COLUMN IF NOT EXISTS "approvedAt" TEXT;
ALTER TABLE "discharge_summaries" ADD COLUMN IF NOT EXISTS "preparedBy" TEXT;
ALTER TABLE "discharge_summaries" ADD COLUMN IF NOT EXISTS "dischargeType" TEXT NOT NULL DEFAULT 'Normal';
ALTER TABLE "discharge_summaries" ADD COLUMN IF NOT EXISTS "admissionDiagnosis" TEXT;
ALTER TABLE "discharge_summaries" ADD COLUMN IF NOT EXISTS "proceduresPerformed" TEXT;
ALTER TABLE "discharge_summaries" ADD COLUMN IF NOT EXISTS "investigationSummary" TEXT;
ALTER TABLE "discharge_summaries" ADD COLUMN IF NOT EXISTS "medicationSummary" TEXT;
ALTER TABLE "discharge_summaries" ADD COLUMN IF NOT EXISTS "dischargeInstructions" TEXT;
ALTER TABLE "discharge_summaries" ADD COLUMN IF NOT EXISTS "notes" TEXT;

-- Imaging test catalog: descriptive fields and archive flag
ALTER TABLE "imaging_tests" ADD COLUMN IF NOT EXISTS "category" TEXT;
ALTER TABLE "imaging_tests" ADD COLUMN IF NOT EXISTS "description" TEXT;
ALTER TABLE "imaging_tests" ADD COLUMN IF NOT EXISTS "contraindications" TEXT;
ALTER TABLE "imaging_tests" ADD COLUMN IF NOT EXISTS "turnaroundTime" TEXT;
ALTER TABLE "imaging_tests" ADD COLUMN IF NOT EXISTS "isArchived" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "imaging_tests" ADD COLUMN IF NOT EXISTS "createdBy" TEXT;
ALTER TABLE "imaging_tests" ADD COLUMN IF NOT EXISTS "updatedBy" TEXT;

-- Radiology orders: links, test line items and procedure workflow fields
ALTER TABLE "radiology_orders" ADD COLUMN IF NOT EXISTS "doctorCustomId" TEXT;
ALTER TABLE "radiology_orders" ADD COLUMN IF NOT EXISTS "appointmentId" TEXT;
ALTER TABLE "radiology_orders" ADD COLUMN IF NOT EXISTS "consultationId" TEXT;
ALTER TABLE "radiology_orders" ADD COLUMN IF NOT EXISTS "bodyPart" TEXT;
ALTER TABLE "radiology_orders" ADD COLUMN IF NOT EXISTS "tests" JSONB;
ALTER TABLE "radiology_orders" ADD COLUMN IF NOT EXISTS "clinicalIndication" TEXT;
ALTER TABLE "radiology_orders" ADD COLUMN IF NOT EXISTS "scheduledTime" TEXT;
ALTER TABLE "radiology_orders" ADD COLUMN IF NOT EXISTS "scheduledBy" TEXT;
ALTER TABLE "radiology_orders" ADD COLUMN IF NOT EXISTS "scheduledAt" TEXT;
ALTER TABLE "radiology_orders" ADD COLUMN IF NOT EXISTS "startedAt" TEXT;
ALTER TABLE "radiology_orders" ADD COLUMN IF NOT EXISTS "completedAt" TEXT;
ALTER TABLE "radiology_orders" ADD COLUMN IF NOT EXISTS "performedBy" TEXT;
ALTER TABLE "radiology_orders" ADD COLUMN IF NOT EXISTS "procedureNotes" TEXT;
ALTER TABLE "radiology_orders" ADD COLUMN IF NOT EXISTS "orderedBy" TEXT;

-- An order may list free-text tests that are not in the catalog, so the catalog link becomes
-- optional. Deleting a catalog test now unlinks its orders instead of deleting them
-- (previously ON DELETE CASCADE removed clinical orders). No rows are changed by this.
ALTER TABLE "radiology_orders" ALTER COLUMN "imagingTestId" DROP NOT NULL;
ALTER TABLE "radiology_orders" DROP CONSTRAINT IF EXISTS "radiology_orders_imagingTestId_fkey";
ALTER TABLE "radiology_orders" ADD CONSTRAINT "radiology_orders_imagingTestId_fkey" FOREIGN KEY ("imagingTestId") REFERENCES "imaging_tests"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Radiology reports: report content, critical-finding flag, correction and sign-off audit trail
ALTER TABLE "radiology_reports" ADD COLUMN IF NOT EXISTS "doctorId" TEXT;
ALTER TABLE "radiology_reports" ADD COLUMN IF NOT EXISTS "radiologistName" TEXT;
ALTER TABLE "radiology_reports" ADD COLUMN IF NOT EXISTS "testId" TEXT;
ALTER TABLE "radiology_reports" ADD COLUMN IF NOT EXISTS "testName" TEXT;
ALTER TABLE "radiology_reports" ADD COLUMN IF NOT EXISTS "modality" TEXT;
ALTER TABLE "radiology_reports" ADD COLUMN IF NOT EXISTS "bodyPart" TEXT;
ALTER TABLE "radiology_reports" ADD COLUMN IF NOT EXISTS "recommendations" TEXT;
ALTER TABLE "radiology_reports" ADD COLUMN IF NOT EXISTS "criticalFinding" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "radiology_reports" ADD COLUMN IF NOT EXISTS "dicomStudyInstanceUid" TEXT;
ALTER TABLE "radiology_reports" ADD COLUMN IF NOT EXISTS "reportedBy" TEXT;
ALTER TABLE "radiology_reports" ADD COLUMN IF NOT EXISTS "previousValue" TEXT;
ALTER TABLE "radiology_reports" ADD COLUMN IF NOT EXISTS "correctionReason" TEXT;
ALTER TABLE "radiology_reports" ADD COLUMN IF NOT EXISTS "correctedBy" TEXT;
ALTER TABLE "radiology_reports" ADD COLUMN IF NOT EXISTS "correctedAt" TEXT;
ALTER TABLE "radiology_reports" ADD COLUMN IF NOT EXISTS "reviewedBy" TEXT;
ALTER TABLE "radiology_reports" ADD COLUMN IF NOT EXISTS "reviewedAt" TEXT;
ALTER TABLE "radiology_reports" ADD COLUMN IF NOT EXISTS "signedOff" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "radiology_reports" ADD COLUMN IF NOT EXISTS "signedOffAt" TEXT;

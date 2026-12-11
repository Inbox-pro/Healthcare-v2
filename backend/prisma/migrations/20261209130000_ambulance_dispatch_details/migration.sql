-- ==============================================================================
-- Migration: 20261209130000_ambulance_dispatch_details
-- Dispatch details (destination, patient, emergency case, notes) were accepted by the
-- dispatch endpoint but never stored. They become columns describing the ambulance's
-- current dispatch; they are cleared when it is Available again (the audit log keeps
-- the history).
--
-- Additive and idempotent: all columns are nullable; no data is changed. No RLS changes
-- are needed: policies apply to whole rows.
-- ==============================================================================

ALTER TABLE "ambulances" ADD COLUMN IF NOT EXISTS "dispatchDestination" TEXT;
ALTER TABLE "ambulances" ADD COLUMN IF NOT EXISTS "dispatchPatientName" TEXT;
ALTER TABLE "ambulances" ADD COLUMN IF NOT EXISTS "dispatchEmergencyId" TEXT;
ALTER TABLE "ambulances" ADD COLUMN IF NOT EXISTS "dispatchNotes" TEXT;
ALTER TABLE "ambulances" ADD COLUMN IF NOT EXISTS "dispatchedAt" TIMESTAMP(3);
ALTER TABLE "ambulances" ADD COLUMN IF NOT EXISTS "dispatchedBy" TEXT;

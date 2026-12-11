-- ==============================================================================
-- Migration: 20261209120000_ot_record_checklist_columns
-- Operation theatre records stored the pre-op checklist, PAC clearance and planned
-- duration as tags inside "surgicalNotes" ("[Checklist: COMPLETE]", "[PAC: CLEARED]",
-- "[Duration: 90 mins]"), which were never read back and were lost whenever the notes
-- were replaced. They become real columns.
--
-- Additive and idempotent: the columns have defaults or are nullable. Existing values
-- are copied from the most recent tag of each kind, then the tags are removed from the
-- notes. No RLS changes are needed: policies apply to whole rows.
-- ==============================================================================

ALTER TABLE "ot_records" ADD COLUMN IF NOT EXISTS "preOpChecklistComplete" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "ot_records" ADD COLUMN IF NOT EXISTS "pacClearance" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "ot_records" ADD COLUMN IF NOT EXISTS "durationMinutes" INTEGER;

-- Backfill from the last tag of each kind (later tags overrode earlier ones).
UPDATE "ot_records"
SET "preOpChecklistComplete" =
      (regexp_match("surgicalNotes", '.*\[Checklist:\s*(COMPLETE|INCOMPLETE)\]'))[1] = 'COMPLETE'
WHERE "surgicalNotes" ~ '\[Checklist:\s*(COMPLETE|INCOMPLETE)\]';

UPDATE "ot_records"
SET "pacClearance" =
      (regexp_match("surgicalNotes", '.*\[PAC:\s*(CLEARED|PENDING)\]'))[1] = 'CLEARED'
WHERE "surgicalNotes" ~ '\[PAC:\s*(CLEARED|PENDING)\]';

UPDATE "ot_records"
SET "durationMinutes" = ((regexp_match("surgicalNotes", '.*\[Duration:\s*(\d+)\s*mins\]'))[1])::INTEGER
WHERE "durationMinutes" IS NULL AND "surgicalNotes" ~ '\[Duration:\s*\d+\s*mins\]';

-- Remove the tags from the notes; notes left empty become NULL.
UPDATE "ot_records"
SET "surgicalNotes" = NULLIF(btrim(regexp_replace(
      "surgicalNotes",
      '\s*\[(Checklist:\s*(COMPLETE|INCOMPLETE)|PAC:\s*(CLEARED|PENDING)|Duration:\s*\d+\s*mins)\]',
      '', 'g')), '')
WHERE "surgicalNotes" ~ '\[(Checklist|PAC|Duration):';

CREATE INDEX IF NOT EXISTS "ot_records_hospitalId_theatreNumber_scheduledDate_idx"
  ON "ot_records"("hospitalId", "theatreNumber", "scheduledDate");

-- Align the hand-authored Stage 7 DDL with Drizzle's deterministic foreign-key
-- names.  This follow-up is intentionally idempotent: it also repairs databases
-- that were provisioned by the first Stage 7 migration before this correction.
ALTER TABLE voice_iq_plan_slots DROP CONSTRAINT IF EXISTS voice_iq_plan_slots_series_id_fk;--> statement-breakpoint
ALTER TABLE voice_iq_plan_slots DROP CONSTRAINT IF EXISTS voice_iq_plan_slots_series_id_voice_iq_series_id_fk;--> statement-breakpoint
ALTER TABLE voice_iq_plan_slots ADD CONSTRAINT voice_iq_plan_slots_series_id_voice_iq_series_id_fk FOREIGN KEY (series_id) REFERENCES voice_iq_series(id) ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE voice_iq_plan_slots DROP CONSTRAINT IF EXISTS voice_iq_plan_slots_part_id_fk;--> statement-breakpoint
ALTER TABLE voice_iq_plan_slots DROP CONSTRAINT IF EXISTS voice_iq_plan_slots_part_id_voice_iq_series_parts_id_fk;--> statement-breakpoint
ALTER TABLE voice_iq_plan_slots ADD CONSTRAINT voice_iq_plan_slots_part_id_voice_iq_series_parts_id_fk FOREIGN KEY (part_id) REFERENCES voice_iq_series_parts(id) ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE voice_iq_series_parts DROP CONSTRAINT IF EXISTS voice_iq_series_parts_draft_id_voice_iq_drafts_id_fk;
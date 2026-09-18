ALTER TABLE "voice_iq_plan_slots" ADD COLUMN "part_index" integer;--> statement-breakpoint
ALTER TABLE "voice_iq_plan_slots" ADD COLUMN "carried_from_slot_id" uuid;--> statement-breakpoint
ALTER TABLE "voice_iq_plan_slots" ADD CONSTRAINT "voice_iq_plan_slots_carried_from_slot_id_voice_iq_plan_slots_id_fk" FOREIGN KEY ("carried_from_slot_id") REFERENCES "public"."voice_iq_plan_slots"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "voice_iq_jobs" ADD CONSTRAINT "voice_iq_jobs_plan_kind_guard" CHECK (("voice_iq_jobs"."kind" <> 'generate_plan' or ("voice_iq_jobs"."plan_id" is not null and "voice_iq_jobs"."source_id" is null and "voice_iq_jobs"."capture_id" is null and "voice_iq_jobs"."draft_id" is null)));--> statement-breakpoint
ALTER TABLE "voice_iq_plan_slots" ADD CONSTRAINT "voice_iq_plan_slots_week_index" CHECK ("voice_iq_plan_slots"."week_index" in (0, 1));--> statement-breakpoint
ALTER TABLE "voice_iq_plan_slots" ADD CONSTRAINT "voice_iq_plan_slots_stage6_series_null" CHECK ("voice_iq_plan_slots"."series_id" is null and "voice_iq_plan_slots"."part_id" is null and "voice_iq_plan_slots"."part_index" is null);--> statement-breakpoint
ALTER TABLE "voice_iq_plan_slots" ADD CONSTRAINT "voice_iq_plan_slots_draft_status" CHECK ("voice_iq_plan_slots"."status" not in ('drafting', 'published') or "voice_iq_plan_slots"."draft_id" is not null);--> statement-breakpoint
ALTER TABLE "voice_iq_jobs" ADD CONSTRAINT "voice_iq_jobs_plan_fk" FOREIGN KEY ("plan_id") REFERENCES "public"."voice_iq_plans"("id") ON DELETE CASCADE;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION voice_iq_job_integrity_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE owner_id uuid; parent_id uuid; gen_owner uuid; gen_kind text; gen_input uuid; expected_kind text;
BEGIN
  IF (num_nonnulls(NEW.source_id, NEW.capture_id, NEW.draft_id, NEW.plan_id) <> 1) THEN RAISE EXCEPTION 'job requires exactly one parent'; END IF;
  IF NEW.source_id IS NOT NULL THEN SELECT id,user_id INTO parent_id,owner_id FROM voice_iq_sources WHERE id=NEW.source_id; END IF;
  IF NEW.capture_id IS NOT NULL THEN SELECT id,user_id INTO parent_id,owner_id FROM voice_iq_captures WHERE id=NEW.capture_id; END IF;
  IF NEW.draft_id IS NOT NULL THEN SELECT id,user_id INTO parent_id,owner_id FROM voice_iq_drafts WHERE id=NEW.draft_id; END IF;
  IF NEW.plan_id IS NOT NULL THEN SELECT id,user_id INTO parent_id,owner_id FROM voice_iq_plans WHERE id=NEW.plan_id; END IF;
  IF owner_id IS NULL OR owner_id IS DISTINCT FROM NEW.user_id THEN RAISE EXCEPTION 'job parent owner mismatch'; END IF;
  SELECT user_id,kind,input_ref INTO gen_owner,gen_kind,gen_input FROM voice_iq_generations WHERE id=NEW.generation_id;
  IF gen_owner IS NULL OR gen_owner IS DISTINCT FROM NEW.user_id OR gen_input IS DISTINCT FROM parent_id THEN RAISE EXCEPTION 'job generation owner or input mismatch'; END IF;
  expected_kind := CASE NEW.kind WHEN 'extract_source' THEN 'source_extraction' WHEN 'extract_capture' THEN 'capture_extraction' WHEN 'find_angles' THEN 'angle_generation' WHEN 'build_brief' THEN 'brief_generation' WHEN 'generate_plan' THEN 'plan_generation' ELSE NULL END;
  IF expected_kind IS NULL OR gen_kind IS DISTINCT FROM expected_kind OR
     (NEW.kind IN ('extract_source') AND NEW.source_id IS NULL) OR
     (NEW.kind IN ('extract_capture','find_angles') AND NEW.capture_id IS NULL) OR
     (NEW.kind = 'build_brief' AND NEW.draft_id IS NULL) OR
     (NEW.kind = 'generate_plan' AND NEW.plan_id IS NULL) THEN RAISE EXCEPTION 'invalid job kind/parent/generation mapping'; END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS voice_iq_job_integrity_guard ON voice_iq_jobs;
--> statement-breakpoint
DROP TRIGGER IF EXISTS voice_iq_job_integrity_required ON voice_iq_jobs;
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER voice_iq_job_integrity_required AFTER INSERT OR UPDATE ON voice_iq_jobs DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION voice_iq_job_integrity_guard();
--> statement-breakpoint
CREATE OR REPLACE FUNCTION voice_iq_plan_slot_integrity_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE plan_owner uuid; angle_owner uuid; angle_capture uuid; capture_owner uuid; draft_owner uuid; draft_angle uuid; carry_owner uuid;
BEGIN
 SELECT user_id INTO plan_owner FROM voice_iq_plans WHERE id=NEW.plan_id;
 IF plan_owner IS DISTINCT FROM NEW.user_id THEN RAISE EXCEPTION 'slot plan owner mismatch'; END IF;
 IF NEW.angle_id IS NOT NULL THEN SELECT user_id,capture_id INTO angle_owner,angle_capture FROM voice_iq_angles WHERE id=NEW.angle_id; IF angle_owner IS DISTINCT FROM NEW.user_id OR (NEW.capture_id IS NOT NULL AND NEW.capture_id IS DISTINCT FROM angle_capture) THEN RAISE EXCEPTION 'slot angle mismatch'; END IF; END IF;
 IF NEW.capture_id IS NOT NULL THEN SELECT user_id INTO capture_owner FROM voice_iq_captures WHERE id=NEW.capture_id; IF capture_owner IS DISTINCT FROM NEW.user_id THEN RAISE EXCEPTION 'slot capture mismatch'; END IF; END IF;
 IF NEW.draft_id IS NOT NULL THEN SELECT user_id,angle_id INTO draft_owner,draft_angle FROM voice_iq_drafts WHERE id=NEW.draft_id; IF draft_owner IS DISTINCT FROM NEW.user_id OR (NEW.angle_id IS NOT NULL AND draft_angle IS DISTINCT FROM NEW.angle_id) THEN RAISE EXCEPTION 'slot draft mismatch'; END IF; END IF;
 IF NEW.carried_from_slot_id IS NOT NULL THEN SELECT user_id INTO carry_owner FROM voice_iq_plan_slots WHERE id=NEW.carried_from_slot_id; IF carry_owner IS DISTINCT FROM NEW.user_id THEN RAISE EXCEPTION 'carried slot owner mismatch'; END IF; END IF;
 RETURN NEW;
END $$;
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER voice_iq_plan_slot_integrity_guard AFTER INSERT OR UPDATE ON voice_iq_plan_slots DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION voice_iq_plan_slot_integrity_guard();
--> statement-breakpoint
ALTER TABLE "voice_iq_plan_slots" ADD CONSTRAINT "voice_iq_plan_slots_angle_capture_xor" CHECK (NOT ("voice_iq_plan_slots"."angle_id" IS NOT NULL AND "voice_iq_plan_slots"."capture_id" IS NOT NULL));

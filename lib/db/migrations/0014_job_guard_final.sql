DROP TRIGGER IF EXISTS voice_iq_job_integrity_required ON voice_iq_jobs;--> statement-breakpoint
DROP TRIGGER IF EXISTS voice_iq_job_integrity_guard ON voice_iq_jobs;--> statement-breakpoint
DROP FUNCTION IF EXISTS voice_iq_job_integrity_guard();--> statement-breakpoint
CREATE OR REPLACE FUNCTION voice_iq_job_integrity_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE owner_id uuid; parent_id uuid; gen_owner uuid; gen_kind text; gen_input uuid; expected_kind text;
BEGIN
 IF num_nonnulls(NEW.source_id,NEW.capture_id,NEW.draft_id,NEW.plan_id) <> 1 THEN RAISE EXCEPTION 'job requires exactly one parent'; END IF;
 IF NEW.source_id IS NOT NULL THEN SELECT id,user_id INTO parent_id,owner_id FROM voice_iq_sources WHERE id=NEW.source_id; END IF;
 IF NEW.capture_id IS NOT NULL THEN SELECT id,user_id INTO parent_id,owner_id FROM voice_iq_captures WHERE id=NEW.capture_id; END IF;
 IF NEW.draft_id IS NOT NULL THEN SELECT id,user_id INTO parent_id,owner_id FROM voice_iq_drafts WHERE id=NEW.draft_id; END IF;
 IF NEW.plan_id IS NOT NULL THEN SELECT id,user_id INTO parent_id,owner_id FROM voice_iq_plans WHERE id=NEW.plan_id; END IF;
 SELECT user_id,kind,input_ref INTO gen_owner,gen_kind,gen_input FROM voice_iq_generations WHERE id=NEW.generation_id;
 expected_kind:=CASE NEW.kind WHEN 'extract_source' THEN 'source_extraction' WHEN 'extract_capture' THEN 'capture_extraction' WHEN 'find_angles' THEN 'angle_generation' WHEN 'build_brief' THEN 'brief_generation' WHEN 'generate_plan' THEN 'plan_generation' ELSE NULL END;
 IF owner_id IS NULL OR owner_id IS DISTINCT FROM NEW.user_id OR gen_owner IS DISTINCT FROM NEW.user_id OR gen_input IS DISTINCT FROM parent_id OR expected_kind IS NULL OR gen_kind IS DISTINCT FROM expected_kind OR (NEW.kind='extract_source' AND NEW.source_id IS NULL) OR (NEW.kind IN ('extract_capture','find_angles') AND NEW.capture_id IS NULL) OR (NEW.kind='build_brief' AND NEW.draft_id IS NULL) OR (NEW.kind='generate_plan' AND NEW.plan_id IS NULL) THEN RAISE EXCEPTION 'invalid job integrity mapping'; END IF;
 RETURN NEW;
END $$;--> statement-breakpoint
CREATE CONSTRAINT TRIGGER voice_iq_job_integrity_required AFTER INSERT OR UPDATE ON voice_iq_jobs DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION voice_iq_job_integrity_guard();

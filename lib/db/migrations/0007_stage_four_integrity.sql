CREATE OR REPLACE FUNCTION voice_iq_angle_integrity_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE capture_user uuid; generation_user uuid; generation_kind text; generation_input uuid;
BEGIN
  SELECT user_id INTO capture_user FROM voice_iq_captures WHERE id = NEW.capture_id;
  SELECT user_id, kind, input_ref INTO generation_user, generation_kind, generation_input
    FROM voice_iq_generations WHERE id = NEW.generation_id;
  IF capture_user IS NULL OR generation_user IS NULL OR NEW.user_id <> capture_user
    OR NEW.user_id <> generation_user OR generation_kind <> 'angle_generation'
    OR generation_input IS NULL OR generation_input <> NEW.capture_id
  THEN RAISE EXCEPTION 'Angle tenant or generation relationship mismatch'; END IF;
  RETURN NEW;
END $$;--> statement-breakpoint
DROP TRIGGER IF EXISTS voice_iq_angle_integrity_required ON voice_iq_angles;--> statement-breakpoint
CREATE CONSTRAINT TRIGGER voice_iq_angle_integrity_required
AFTER INSERT OR UPDATE ON voice_iq_angles
DEFERRABLE INITIALLY DEFERRED FOR EACH ROW
EXECUTE FUNCTION voice_iq_angle_integrity_guard();--> statement-breakpoint
CREATE OR REPLACE FUNCTION voice_iq_job_integrity_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE parent_user uuid; generation_user uuid; generation_input uuid; generation_kind text;
BEGIN
  IF (NEW.source_id IS NULL) = (NEW.capture_id IS NULL) THEN
    RAISE EXCEPTION 'Job must have exactly one parent';
  END IF;
  IF NEW.source_id IS NOT NULL THEN
    SELECT user_id INTO parent_user FROM voice_iq_sources WHERE id = NEW.source_id;
    IF NEW.kind <> 'extract_source' THEN RAISE EXCEPTION 'Source jobs must extract_source'; END IF;
  ELSE
    SELECT user_id INTO parent_user FROM voice_iq_captures WHERE id = NEW.capture_id;
    IF NEW.kind NOT IN ('extract_capture', 'find_angles') THEN RAISE EXCEPTION 'Capture job kind is invalid'; END IF;
  END IF;
  SELECT user_id, input_ref, kind INTO generation_user, generation_input, generation_kind
    FROM voice_iq_generations WHERE id = NEW.generation_id;
  IF parent_user IS NULL OR generation_user IS NULL OR NEW.user_id <> parent_user
     OR NEW.user_id <> generation_user OR generation_input IS NULL OR generation_input <> COALESCE(NEW.source_id, NEW.capture_id)
    OR ((NEW.kind = 'find_angles' AND generation_kind <> 'angle_generation')
      OR (NEW.kind = 'extract_capture' AND generation_kind <> 'capture_extraction')
      OR (NEW.kind = 'extract_source' AND generation_kind <> 'source_extraction'))
  THEN RAISE EXCEPTION 'Job tenant, parent, or generation relationship mismatch'; END IF;
  RETURN NEW;
END $$;--> statement-breakpoint
CREATE CONSTRAINT TRIGGER voice_iq_job_integrity_required
AFTER INSERT OR UPDATE ON voice_iq_jobs
DEFERRABLE INITIALLY DEFERRED FOR EACH ROW
EXECUTE FUNCTION voice_iq_job_integrity_guard();
CREATE OR REPLACE FUNCTION voice_iq_job_integrity_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE parent_user uuid; generation_user uuid; generation_input uuid; generation_kind text;
BEGIN
  IF ((NEW.source_id IS NOT NULL)::int + (NEW.capture_id IS NOT NULL)::int + (NEW.draft_id IS NOT NULL)::int) <> 1 THEN RAISE EXCEPTION 'Job must have exactly one parent'; END IF;
  IF NEW.source_id IS NOT NULL THEN
    SELECT user_id INTO parent_user FROM voice_iq_sources WHERE id = NEW.source_id;
    IF NEW.kind <> 'extract_source' THEN RAISE EXCEPTION 'Source jobs must extract_source'; END IF;
  ELSIF NEW.capture_id IS NOT NULL THEN
    SELECT user_id INTO parent_user FROM voice_iq_captures WHERE id = NEW.capture_id;
    IF NEW.kind NOT IN ('extract_capture', 'find_angles') THEN RAISE EXCEPTION 'Capture job kind is invalid'; END IF;
  ELSE
    SELECT user_id INTO parent_user FROM voice_iq_drafts WHERE id = NEW.draft_id;
    IF NEW.kind <> 'build_brief' THEN RAISE EXCEPTION 'Draft jobs must build_brief'; END IF;
  END IF;
  SELECT user_id, input_ref, kind INTO generation_user, generation_input, generation_kind FROM voice_iq_generations WHERE id = NEW.generation_id;
  IF parent_user IS NULL OR generation_user IS NULL OR NEW.user_id <> parent_user OR NEW.user_id <> generation_user
    OR generation_input IS NULL OR generation_input <> COALESCE(NEW.source_id, NEW.capture_id, NEW.draft_id)
    OR ((NEW.kind = 'find_angles' AND generation_kind <> 'angle_generation')
      OR (NEW.kind = 'extract_capture' AND generation_kind <> 'capture_extraction')
      OR (NEW.kind = 'extract_source' AND generation_kind <> 'source_extraction')
      OR (NEW.kind = 'build_brief' AND generation_kind <> 'brief_generation'))
  THEN RAISE EXCEPTION 'Job tenant, parent, or generation relationship mismatch'; END IF;
  RETURN NEW;
END $$;--> statement-breakpoint
CREATE OR REPLACE FUNCTION voice_iq_brief_item_integrity_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE draft_user uuid; evidence_user uuid;
BEGIN
  SELECT user_id INTO draft_user FROM voice_iq_drafts WHERE id = NEW.draft_id;
  IF NEW.user_id <> draft_user THEN RAISE EXCEPTION 'Brief item tenant mismatch'; END IF;
  IF NEW.kind = 'proof' AND NEW.evidence_id IS NULL THEN RAISE EXCEPTION 'Proof brief item requires evidence'; END IF;
  IF NEW.evidence_id IS NOT NULL THEN
    SELECT user_id INTO evidence_user FROM voice_iq_evidence WHERE id = NEW.evidence_id;
    IF evidence_user IS NULL OR evidence_user <> NEW.user_id THEN RAISE EXCEPTION 'Brief evidence tenant mismatch'; END IF;
    IF NEW.kind = 'proof' AND NOT EXISTS (
      SELECT 1 FROM voice_iq_drafts d JOIN voice_iq_angle_evidence ae ON ae.angle_id = d.angle_id
      WHERE d.id = NEW.draft_id AND ae.evidence_id = NEW.evidence_id AND ae.role = 'proof'
    ) THEN RAISE EXCEPTION 'Proof evidence is not attached to draft angle'; END IF;
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS voice_iq_brief_item_integrity ON voice_iq_brief_items;--> statement-breakpoint
CREATE CONSTRAINT TRIGGER voice_iq_brief_item_integrity AFTER INSERT OR UPDATE ON voice_iq_brief_items DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION voice_iq_brief_item_integrity_guard();
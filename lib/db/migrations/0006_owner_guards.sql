DROP TRIGGER IF EXISTS voice_iq_evidence_owner_guard ON voice_iq_evidence;--> statement-breakpoint
DROP TRIGGER IF EXISTS voice_iq_angle_evidence_owner_guard ON voice_iq_angle_evidence;--> statement-breakpoint
CREATE OR REPLACE FUNCTION voice_iq_evidence_owner_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE owner_id uuid;
BEGIN
  IF NEW.source_id IS NOT NULL THEN SELECT user_id INTO owner_id FROM voice_iq_sources WHERE id = NEW.source_id;
  ELSE SELECT user_id INTO owner_id FROM voice_iq_captures WHERE id = NEW.capture_id;
  END IF;
  IF owner_id IS NULL OR owner_id <> NEW.user_id THEN RAISE EXCEPTION 'Evidence owner does not match its parent'; END IF;
  RETURN NEW;
END $$;--> statement-breakpoint
CREATE TRIGGER voice_iq_evidence_owner_guard BEFORE INSERT OR UPDATE ON voice_iq_evidence
FOR EACH ROW EXECUTE FUNCTION voice_iq_evidence_owner_guard();--> statement-breakpoint
CREATE OR REPLACE FUNCTION voice_iq_angle_evidence_owner_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE angle_user uuid; evidence_user uuid;
BEGIN
  SELECT user_id INTO angle_user FROM voice_iq_angles WHERE id = NEW.angle_id;
  SELECT user_id INTO evidence_user FROM voice_iq_evidence WHERE id = NEW.evidence_id;
  IF angle_user IS NULL OR evidence_user IS NULL OR angle_user <> evidence_user THEN RAISE EXCEPTION 'Angle evidence owner mismatch'; END IF;
  RETURN NEW;
END $$;--> statement-breakpoint
CREATE TRIGGER voice_iq_angle_evidence_owner_guard BEFORE INSERT OR UPDATE ON voice_iq_angle_evidence
FOR EACH ROW EXECUTE FUNCTION voice_iq_angle_evidence_owner_guard();
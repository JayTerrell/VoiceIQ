DROP TRIGGER IF EXISTS voice_iq_draft_series_part_integrity_required ON voice_iq_drafts;--> statement-breakpoint
DROP FUNCTION IF EXISTS voice_iq_draft_series_part_integrity_guard();--> statement-breakpoint
CREATE OR REPLACE FUNCTION voice_iq_draft_series_part_integrity_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE part_user uuid; part_angle uuid; source_angle uuid; part_draft uuid;
BEGIN
 IF NEW.series_part_id IS NULL THEN RETURN NEW; END IF;
 SELECT p.user_id,p.angle_id,p.draft_id,s.source_angle_id INTO part_user,part_angle,part_draft,source_angle FROM voice_iq_series_parts p JOIN voice_iq_series s ON s.id=p.series_id WHERE p.id=NEW.series_part_id;
 IF part_user IS NULL OR part_user IS DISTINCT FROM NEW.user_id OR part_draft IS DISTINCT FROM NEW.id OR NEW.angle_id IS DISTINCT FROM COALESCE(part_angle,source_angle) THEN RAISE EXCEPTION 'draft series part linkage mismatch'; END IF;
 RETURN NEW;
END $$;--> statement-breakpoint
CREATE CONSTRAINT TRIGGER voice_iq_draft_series_part_integrity_required AFTER INSERT OR UPDATE ON voice_iq_drafts DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION voice_iq_draft_series_part_integrity_guard();
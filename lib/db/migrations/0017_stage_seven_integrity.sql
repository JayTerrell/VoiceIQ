ALTER TABLE voice_iq_publications ADD COLUMN IF NOT EXISTS external_id text;--> statement-breakpoint
ALTER TABLE voice_iq_publications ADD COLUMN IF NOT EXISTS metrics jsonb NOT NULL DEFAULT '{}';--> statement-breakpoint
ALTER TABLE voice_iq_publications ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();--> statement-breakpoint
CREATE TABLE IF NOT EXISTS voice_iq_series_part_evidence (
  user_id uuid NOT NULL REFERENCES voice_iq_users(id) ON DELETE CASCADE,
  part_id uuid NOT NULL REFERENCES voice_iq_series_parts(id) ON DELETE CASCADE,
  evidence_id uuid NOT NULL REFERENCES voice_iq_evidence(id) ON DELETE CASCADE,
  CONSTRAINT voice_iq_series_part_evidence_unique UNIQUE(part_id,evidence_id)
);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS voice_iq_series_part_evidence_user_idx ON voice_iq_series_part_evidence(user_id);--> statement-breakpoint
DROP TRIGGER IF EXISTS voice_iq_series_integrity_required ON voice_iq_series;--> statement-breakpoint
DROP FUNCTION IF EXISTS voice_iq_series_integrity_guard();--> statement-breakpoint
CREATE OR REPLACE FUNCTION voice_iq_series_integrity_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE angle_owner uuid;
BEGIN
 SELECT user_id INTO angle_owner FROM voice_iq_angles WHERE id=NEW.source_angle_id;
 IF angle_owner IS NULL OR angle_owner IS DISTINCT FROM NEW.user_id THEN RAISE EXCEPTION 'series owner/source angle mismatch'; END IF;
 RETURN NEW;
END $$;--> statement-breakpoint
CREATE CONSTRAINT TRIGGER voice_iq_series_integrity_required AFTER INSERT OR UPDATE ON voice_iq_series DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION voice_iq_series_integrity_guard();--> statement-breakpoint
DROP TRIGGER IF EXISTS voice_iq_series_parts_integrity_required ON voice_iq_series_parts;--> statement-breakpoint
DROP FUNCTION IF EXISTS voice_iq_series_parts_integrity_guard();--> statement-breakpoint
CREATE OR REPLACE FUNCTION voice_iq_series_parts_integrity_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE series_owner uuid; angle_owner uuid; draft_user uuid; draft_part uuid; draft_angle uuid; source_angle uuid;
BEGIN
 SELECT user_id,source_angle_id INTO series_owner,source_angle FROM voice_iq_series WHERE id=NEW.series_id;
 IF series_owner IS NULL OR series_owner IS DISTINCT FROM NEW.user_id THEN RAISE EXCEPTION 'series part owner mismatch'; END IF;
 IF NEW.angle_id IS NOT NULL THEN SELECT user_id INTO angle_owner FROM voice_iq_angles WHERE id=NEW.angle_id; IF angle_owner IS DISTINCT FROM NEW.user_id THEN RAISE EXCEPTION 'series part angle owner mismatch'; END IF; END IF;
 IF NEW.draft_id IS NOT NULL THEN SELECT user_id,series_part_id,angle_id INTO draft_user,draft_part,draft_angle FROM voice_iq_drafts WHERE id=NEW.draft_id; IF draft_user IS DISTINCT FROM NEW.user_id OR draft_part IS DISTINCT FROM NEW.id OR draft_angle IS DISTINCT FROM COALESCE(NEW.angle_id,source_angle) THEN RAISE EXCEPTION 'series part draft linkage mismatch'; END IF; END IF;
 RETURN NEW;
END $$;--> statement-breakpoint
CREATE CONSTRAINT TRIGGER voice_iq_series_parts_integrity_required AFTER INSERT OR UPDATE ON voice_iq_series_parts DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION voice_iq_series_parts_integrity_guard();--> statement-breakpoint
DROP TRIGGER IF EXISTS voice_iq_series_part_evidence_integrity_required ON voice_iq_series_part_evidence;--> statement-breakpoint
DROP FUNCTION IF EXISTS voice_iq_series_part_evidence_integrity_guard();--> statement-breakpoint
CREATE OR REPLACE FUNCTION voice_iq_series_part_evidence_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE part_user uuid; series_angle uuid; evidence_user uuid; proof_count int;
BEGIN
 SELECT p.user_id,s.source_angle_id INTO part_user,series_angle FROM voice_iq_series_parts p JOIN voice_iq_series s ON s.id=p.series_id WHERE p.id=NEW.part_id;
 SELECT user_id INTO evidence_user FROM voice_iq_evidence WHERE id=NEW.evidence_id;
 SELECT count(*) INTO proof_count FROM voice_iq_angle_evidence WHERE angle_id=series_angle AND evidence_id=NEW.evidence_id AND role='proof';
 IF part_user IS NULL OR NEW.user_id IS DISTINCT FROM part_user OR evidence_user IS DISTINCT FROM part_user OR proof_count=0 THEN RAISE EXCEPTION 'invalid series part proof linkage'; END IF;
 RETURN NEW;
END $$;--> statement-breakpoint
CREATE CONSTRAINT TRIGGER voice_iq_series_part_evidence_integrity_required AFTER INSERT OR UPDATE ON voice_iq_series_part_evidence DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION voice_iq_series_part_evidence_guard();--> statement-breakpoint
DROP TRIGGER IF EXISTS voice_iq_publication_integrity_required ON voice_iq_publications;--> statement-breakpoint
DROP FUNCTION IF EXISTS voice_iq_publication_integrity_guard();--> statement-breakpoint
CREATE OR REPLACE FUNCTION voice_iq_publication_integrity_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE draft_user uuid;
BEGIN SELECT user_id INTO draft_user FROM voice_iq_drafts WHERE id=NEW.draft_id; IF draft_user IS NULL OR draft_user IS DISTINCT FROM NEW.user_id THEN RAISE EXCEPTION 'publication owner mismatch'; END IF; RETURN NEW; END $$;--> statement-breakpoint
CREATE CONSTRAINT TRIGGER voice_iq_publication_integrity_required AFTER INSERT OR UPDATE ON voice_iq_publications DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION voice_iq_publication_integrity_guard();--> statement-breakpoint
DROP TRIGGER IF EXISTS voice_iq_plan_slot_series_integrity_required ON voice_iq_plan_slots;--> statement-breakpoint
DROP FUNCTION IF EXISTS voice_iq_plan_slot_series_integrity_guard();--> statement-breakpoint
CREATE OR REPLACE FUNCTION voice_iq_plan_slot_series_integrity_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE plan_user uuid; series_user uuid; part_user uuid; part_series uuid; part_index int; part_angle uuid; source_angle uuid;
BEGIN
 IF NEW.series_id IS NULL AND NEW.part_id IS NULL THEN RETURN NEW; END IF;
 SELECT user_id INTO plan_user FROM voice_iq_plans WHERE id=NEW.plan_id;
 SELECT user_id,source_angle_id INTO series_user,source_angle FROM voice_iq_series WHERE id=NEW.series_id;
 SELECT user_id,series_id,part_index,angle_id INTO part_user,part_series,part_index,part_angle FROM voice_iq_series_parts WHERE id=NEW.part_id;
 IF plan_user IS DISTINCT FROM NEW.user_id OR series_user IS DISTINCT FROM NEW.user_id OR part_user IS DISTINCT FROM NEW.user_id OR part_series IS DISTINCT FROM NEW.series_id OR part_index IS DISTINCT FROM NEW.part_index OR (NEW.angle_id IS DISTINCT FROM COALESCE(part_angle,source_angle)) THEN RAISE EXCEPTION 'plan slot series relationship mismatch'; END IF;
 RETURN NEW;
END $$;--> statement-breakpoint
CREATE CONSTRAINT TRIGGER voice_iq_plan_slot_series_integrity_required AFTER INSERT OR UPDATE ON voice_iq_plan_slots DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION voice_iq_plan_slot_series_integrity_guard();
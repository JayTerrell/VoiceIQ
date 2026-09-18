CREATE OR REPLACE FUNCTION voice_iq_revision_append_only() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'Revisions are append-only'; END $$;--> statement-breakpoint
DROP TRIGGER IF EXISTS voice_iq_revision_append_only_update ON voice_iq_revisions;--> statement-breakpoint
CREATE TRIGGER voice_iq_revision_append_only_update BEFORE UPDATE OR DELETE ON voice_iq_revisions FOR EACH ROW EXECUTE FUNCTION voice_iq_revision_append_only();--> statement-breakpoint
CREATE OR REPLACE FUNCTION voice_iq_brief_item_integrity_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE draft_user uuid; evidence_user uuid;
BEGIN
 SELECT user_id INTO draft_user FROM voice_iq_drafts WHERE id=NEW.draft_id;
 IF draft_user IS NULL OR NEW.user_id <> draft_user THEN RAISE EXCEPTION 'Brief item tenant mismatch'; END IF;
 IF NEW.kind='proof' AND NEW.evidence_id IS NULL THEN RAISE EXCEPTION 'Proof brief item requires evidence'; END IF;
 IF NEW.evidence_id IS NOT NULL THEN
  SELECT user_id INTO evidence_user FROM voice_iq_evidence WHERE id=NEW.evidence_id;
  IF evidence_user IS NULL OR evidence_user <> NEW.user_id THEN RAISE EXCEPTION 'Brief evidence tenant mismatch'; END IF;
  IF NEW.kind='proof' AND NOT EXISTS (SELECT 1 FROM voice_iq_angle_evidence ae JOIN voice_iq_drafts d ON d.angle_id=ae.angle_id WHERE d.id=NEW.draft_id AND ae.evidence_id=NEW.evidence_id AND ae.role='proof') THEN RAISE EXCEPTION 'Proof evidence is not attached to draft angle'; END IF;
 END IF;
 RETURN NEW;
END $$;--> statement-breakpoint
CREATE OR REPLACE FUNCTION voice_iq_draft_integrity_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE angle_user uuid;
BEGIN SELECT user_id INTO angle_user FROM voice_iq_angles WHERE id=NEW.angle_id; IF angle_user IS NULL OR NEW.user_id<>angle_user THEN RAISE EXCEPTION 'Draft tenant mismatch'; END IF; RETURN NEW; END $$;--> statement-breakpoint
DROP TRIGGER IF EXISTS voice_iq_draft_integrity ON voice_iq_drafts;--> statement-breakpoint
CREATE CONSTRAINT TRIGGER voice_iq_draft_integrity AFTER INSERT OR UPDATE ON voice_iq_drafts DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION voice_iq_draft_integrity_guard();--> statement-breakpoint
CREATE OR REPLACE FUNCTION voice_iq_revision_ownership_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE draft_user uuid; BEGIN SELECT user_id INTO draft_user FROM voice_iq_drafts WHERE id=NEW.draft_id; IF draft_user IS NULL OR NEW.user_id<>draft_user THEN RAISE EXCEPTION 'Revision tenant mismatch'; END IF; RETURN NEW; END $$;--> statement-breakpoint
DROP TRIGGER IF EXISTS voice_iq_revision_ownership ON voice_iq_revisions;--> statement-breakpoint
CREATE CONSTRAINT TRIGGER voice_iq_revision_ownership AFTER INSERT OR UPDATE ON voice_iq_revisions DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION voice_iq_revision_ownership_guard();
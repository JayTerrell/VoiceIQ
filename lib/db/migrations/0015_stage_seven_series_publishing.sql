DO $$ BEGIN
  CREATE TYPE voice_iq_series_status AS ENUM ('pending','generating','ready','failed');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
CREATE TABLE IF NOT EXISTS voice_iq_series (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES voice_iq_users(id) ON DELETE CASCADE,
  title text NOT NULL,
  spine text NOT NULL,
  source_angle_id uuid NOT NULL REFERENCES voice_iq_angles(id) ON DELETE RESTRICT,
  part_count integer NOT NULL CHECK (part_count BETWEEN 2 AND 8),
  status voice_iq_series_status NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS voice_iq_series_user_status_idx ON voice_iq_series(user_id,status);--> statement-breakpoint
CREATE TABLE IF NOT EXISTS voice_iq_series_parts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES voice_iq_users(id) ON DELETE CASCADE,
  series_id uuid NOT NULL REFERENCES voice_iq_series(id) ON DELETE CASCADE,
  part_index integer NOT NULL CHECK (part_index BETWEEN 1 AND 8),
  title text NOT NULL,
  promise text NOT NULL,
  angle_id uuid REFERENCES voice_iq_angles(id) ON DELETE SET NULL,
  draft_id uuid REFERENCES voice_iq_drafts(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(series_id,part_index)
);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS voice_iq_series_parts_draft_unique ON voice_iq_series_parts(draft_id) WHERE draft_id IS NOT NULL;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS voice_iq_series_parts_user_idx ON voice_iq_series_parts(user_id,series_id);--> statement-breakpoint
ALTER TABLE voice_iq_drafts ADD COLUMN IF NOT EXISTS series_part_id uuid REFERENCES voice_iq_series_parts(id) ON DELETE SET NULL;--> statement-breakpoint
DROP INDEX IF EXISTS voice_iq_drafts_user_angle_unique;--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS voice_iq_drafts_user_angle_unique ON voice_iq_drafts(user_id,angle_id) WHERE series_part_id IS NULL;--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS voice_iq_drafts_series_part_unique ON voice_iq_drafts(series_part_id) WHERE series_part_id IS NOT NULL;--> statement-breakpoint
ALTER TABLE voice_iq_plan_slots DROP CONSTRAINT IF EXISTS voice_iq_plan_slots_series_id_fk;--> statement-breakpoint
ALTER TABLE voice_iq_plan_slots ADD CONSTRAINT voice_iq_plan_slots_series_id_fk FOREIGN KEY (series_id) REFERENCES voice_iq_series(id) ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE voice_iq_plan_slots DROP CONSTRAINT IF EXISTS voice_iq_plan_slots_part_id_fk;--> statement-breakpoint
ALTER TABLE voice_iq_plan_slots ADD CONSTRAINT voice_iq_plan_slots_part_id_fk FOREIGN KEY (part_id) REFERENCES voice_iq_series_parts(id) ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE voice_iq_plan_slots DROP CONSTRAINT IF EXISTS voice_iq_plan_slots_stage6_series_null;--> statement-breakpoint
ALTER TABLE voice_iq_plan_slots DROP CONSTRAINT IF EXISTS voice_iq_plan_slots_series_fields;--> statement-breakpoint
ALTER TABLE voice_iq_plan_slots ADD CONSTRAINT voice_iq_plan_slots_series_fields CHECK ((format = 'series_part' AND series_id IS NOT NULL AND part_id IS NOT NULL AND part_index IS NOT NULL) OR (format <> 'series_part' AND series_id IS NULL AND part_id IS NULL AND part_index IS NULL));--> statement-breakpoint
ALTER TABLE voice_iq_jobs ADD COLUMN IF NOT EXISTS series_id uuid REFERENCES voice_iq_series(id) ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE voice_iq_jobs DROP CONSTRAINT IF EXISTS voice_iq_jobs_exactly_one_parent;--> statement-breakpoint
ALTER TABLE voice_iq_jobs ADD CONSTRAINT voice_iq_jobs_exactly_one_parent CHECK (num_nonnulls(source_id,capture_id,draft_id,plan_id,series_id)=1);--> statement-breakpoint
ALTER TABLE voice_iq_jobs DROP CONSTRAINT IF EXISTS voice_iq_jobs_series_kind_guard;--> statement-breakpoint
ALTER TABLE voice_iq_jobs ADD CONSTRAINT voice_iq_jobs_series_kind_guard CHECK (kind <> 'generate_series' OR (series_id IS NOT NULL AND source_id IS NULL AND capture_id IS NULL AND draft_id IS NULL AND plan_id IS NULL));--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS voice_iq_jobs_one_active_per_series_kind ON voice_iq_jobs(series_id,kind) WHERE series_id IS NOT NULL AND status IN ('queued','running');--> statement-breakpoint
DO $$ BEGIN
  CREATE TYPE voice_iq_publication_channel AS ENUM ('export');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
CREATE TABLE IF NOT EXISTS voice_iq_publications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES voice_iq_users(id) ON DELETE CASCADE,
  draft_id uuid NOT NULL REFERENCES voice_iq_drafts(id) ON DELETE RESTRICT,
  channel voice_iq_publication_channel NOT NULL,
  published_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(draft_id,channel)
);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS voice_iq_publications_user_published_idx ON voice_iq_publications(user_id,published_at);--> statement-breakpoint
DROP TRIGGER IF EXISTS voice_iq_job_integrity_required ON voice_iq_jobs;--> statement-breakpoint
CREATE OR REPLACE FUNCTION voice_iq_job_integrity_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE owner_id uuid; parent_id uuid; gen_owner uuid; gen_kind text; gen_input uuid; expected_kind text;
BEGIN
 IF num_nonnulls(NEW.source_id,NEW.capture_id,NEW.draft_id,NEW.plan_id,NEW.series_id) <> 1 THEN RAISE EXCEPTION 'job requires exactly one parent'; END IF;
 IF NEW.source_id IS NOT NULL THEN SELECT id,user_id INTO parent_id,owner_id FROM voice_iq_sources WHERE id=NEW.source_id; END IF;
 IF NEW.capture_id IS NOT NULL THEN SELECT id,user_id INTO parent_id,owner_id FROM voice_iq_captures WHERE id=NEW.capture_id; END IF;
 IF NEW.draft_id IS NOT NULL THEN SELECT id,user_id INTO parent_id,owner_id FROM voice_iq_drafts WHERE id=NEW.draft_id; END IF;
 IF NEW.plan_id IS NOT NULL THEN SELECT id,user_id INTO parent_id,owner_id FROM voice_iq_plans WHERE id=NEW.plan_id; END IF;
 IF NEW.series_id IS NOT NULL THEN SELECT id,user_id INTO parent_id,owner_id FROM voice_iq_series WHERE id=NEW.series_id; END IF;
 SELECT user_id,kind,input_ref INTO gen_owner,gen_kind,gen_input FROM voice_iq_generations WHERE id=NEW.generation_id;
 expected_kind:=CASE NEW.kind WHEN 'extract_source' THEN 'source_extraction' WHEN 'extract_capture' THEN 'capture_extraction' WHEN 'find_angles' THEN 'angle_generation' WHEN 'build_brief' THEN 'brief_generation' WHEN 'generate_plan' THEN 'plan_generation' WHEN 'generate_series' THEN 'series_generation' ELSE NULL END;
 IF owner_id IS NULL OR owner_id IS DISTINCT FROM NEW.user_id OR gen_owner IS DISTINCT FROM NEW.user_id OR gen_input IS DISTINCT FROM parent_id OR expected_kind IS NULL OR gen_kind IS DISTINCT FROM expected_kind THEN RAISE EXCEPTION 'invalid job integrity mapping'; END IF;
 RETURN NEW;
END $$;--> statement-breakpoint
CREATE CONSTRAINT TRIGGER voice_iq_job_integrity_required AFTER INSERT OR UPDATE ON voice_iq_jobs DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION voice_iq_job_integrity_guard();
ALTER TABLE "voice_iq_jobs" ADD CONSTRAINT "voice_iq_jobs_source_id_voice_iq_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."voice_iq_sources"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "voice_iq_jobs" ADD CONSTRAINT "voice_iq_jobs_capture_id_voice_iq_captures_id_fk" FOREIGN KEY ("capture_id") REFERENCES "public"."voice_iq_captures"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE OR REPLACE FUNCTION voice_iq_require_angle_proof() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.status IN ('proposed', 'shortlisted') AND NOT EXISTS (
    SELECT 1 FROM voice_iq_angle_evidence WHERE angle_id = NEW.id AND role = 'proof'
  ) THEN
    RAISE EXCEPTION 'Angle % requires proof evidence', NEW.id;
  END IF;
  RETURN NEW;
END $$;--> statement-breakpoint
CREATE CONSTRAINT TRIGGER voice_iq_angle_proof_required
AFTER INSERT OR UPDATE OF status ON voice_iq_angles
DEFERRABLE INITIALLY DEFERRED FOR EACH ROW
EXECUTE FUNCTION voice_iq_require_angle_proof();
--> statement-breakpoint
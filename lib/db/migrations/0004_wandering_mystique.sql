CREATE TYPE "public"."voice_iq_angle_evidence_role" AS ENUM('proof', 'colour', 'counterpoint');--> statement-breakpoint
CREATE TYPE "public"."voice_iq_angle_risk" AS ENUM('safe', 'exposed');--> statement-breakpoint
CREATE TYPE "public"."voice_iq_angle_status" AS ENUM('proposed', 'shortlisted', 'written', 'dismissed');--> statement-breakpoint
CREATE TABLE "voice_iq_angle_evidence" (
	"angle_id" uuid NOT NULL,
	"evidence_id" uuid NOT NULL,
	"role" "voice_iq_angle_evidence_role" NOT NULL
);
--> statement-breakpoint
CREATE TABLE "voice_iq_angles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"capture_id" uuid NOT NULL,
	"title" text NOT NULL,
	"premise" text NOT NULL,
	"rationale" text NOT NULL,
	"risk" "voice_iq_angle_risk" NOT NULL,
	"status" "voice_iq_angle_status" DEFAULT 'proposed' NOT NULL,
	"score" numeric(5, 4) NOT NULL,
	"generation_id" uuid NOT NULL,
	"dismissed_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "voice_iq_generations" DROP CONSTRAINT "voice_iq_generations_input_ref_voice_iq_sources_id_fk";
--> statement-breakpoint
ALTER TABLE "voice_iq_jobs" DROP CONSTRAINT "voice_iq_jobs_source_id_voice_iq_sources_id_fk";
--> statement-breakpoint
DROP INDEX "voice_iq_jobs_one_active_per_source";--> statement-breakpoint
DROP INDEX "voice_iq_evidence_source_quote_unique";--> statement-breakpoint
ALTER TABLE "voice_iq_evidence" ALTER COLUMN "source_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "voice_iq_generations" ALTER COLUMN "input_ref" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "voice_iq_jobs" ALTER COLUMN "source_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "voice_iq_evidence" ADD COLUMN "capture_id" uuid;--> statement-breakpoint
ALTER TABLE "voice_iq_jobs" ADD COLUMN "capture_id" uuid;--> statement-breakpoint
ALTER TABLE "voice_iq_captures" ADD COLUMN "evidence_body_hash" text;--> statement-breakpoint
ALTER TABLE "voice_iq_angle_evidence" ADD CONSTRAINT "voice_iq_angle_evidence_angle_id_voice_iq_angles_id_fk" FOREIGN KEY ("angle_id") REFERENCES "public"."voice_iq_angles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "voice_iq_angle_evidence" ADD CONSTRAINT "voice_iq_angle_evidence_evidence_id_voice_iq_evidence_id_fk" FOREIGN KEY ("evidence_id") REFERENCES "public"."voice_iq_evidence"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "voice_iq_angles" ADD CONSTRAINT "voice_iq_angles_user_id_voice_iq_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."voice_iq_users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "voice_iq_angles" ADD CONSTRAINT "voice_iq_angles_capture_id_voice_iq_captures_id_fk" FOREIGN KEY ("capture_id") REFERENCES "public"."voice_iq_captures"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "voice_iq_angles" ADD CONSTRAINT "voice_iq_angles_generation_id_voice_iq_generations_id_fk" FOREIGN KEY ("generation_id") REFERENCES "public"."voice_iq_generations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "voice_iq_angle_evidence_unique" ON "voice_iq_angle_evidence" USING btree ("angle_id","evidence_id","role");--> statement-breakpoint
CREATE INDEX "voice_iq_angle_evidence_evidence_idx" ON "voice_iq_angle_evidence" USING btree ("evidence_id");--> statement-breakpoint
CREATE INDEX "voice_iq_angles_user_status_score_idx" ON "voice_iq_angles" USING btree ("user_id","status","score");--> statement-breakpoint
CREATE INDEX "voice_iq_angles_capture_status_idx" ON "voice_iq_angles" USING btree ("capture_id","status");--> statement-breakpoint
CREATE INDEX "voice_iq_angles_user_created_idx" ON "voice_iq_angles" USING btree ("user_id","created_at");--> statement-breakpoint
ALTER TABLE "voice_iq_evidence" ADD CONSTRAINT "voice_iq_evidence_capture_id_voice_iq_captures_id_fk" FOREIGN KEY ("capture_id") REFERENCES "public"."voice_iq_captures"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "voice_iq_evidence_capture_quote_unique" ON "voice_iq_evidence" USING btree ("capture_id","quote_hash") WHERE "voice_iq_evidence"."capture_id" is not null;--> statement-breakpoint
CREATE INDEX "voice_iq_evidence_capture_idx" ON "voice_iq_evidence" USING btree ("capture_id");--> statement-breakpoint
CREATE UNIQUE INDEX "voice_iq_jobs_one_active_per_source_kind" ON "voice_iq_jobs" USING btree ("source_id","kind") WHERE "voice_iq_jobs"."source_id" is not null and "voice_iq_jobs"."status" in ('queued', 'running');--> statement-breakpoint
CREATE UNIQUE INDEX "voice_iq_jobs_one_active_per_capture_kind" ON "voice_iq_jobs" USING btree ("capture_id","kind") WHERE "voice_iq_jobs"."capture_id" is not null and "voice_iq_jobs"."status" in ('queued', 'running');--> statement-breakpoint
CREATE UNIQUE INDEX "voice_iq_evidence_source_quote_unique" ON "voice_iq_evidence" USING btree ("source_id","quote_hash") WHERE "voice_iq_evidence"."source_id" is not null;--> statement-breakpoint
ALTER TABLE "voice_iq_evidence" ADD CONSTRAINT "voice_iq_evidence_exactly_one_owner_check" CHECK ((("source_id" is not null)::int + ("capture_id" is not null)::int) = 1);
CREATE TYPE "public"."voice_iq_plan_goal" AS ENUM('known_for_one_thing', 'engagement', 'attract_clients');--> statement-breakpoint
CREATE TYPE "public"."voice_iq_plan_slot_format" AS ENUM('story_post', 'short_thought', 'series_part');--> statement-breakpoint
CREATE TYPE "public"."voice_iq_plan_slot_status" AS ENUM('planned', 'drafting', 'published', 'skipped');--> statement-breakpoint
CREATE TYPE "public"."voice_iq_plan_status" AS ENUM('pending', 'active', 'superseded', 'failed');--> statement-breakpoint
CREATE TABLE "voice_iq_plan_slots" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"plan_id" uuid NOT NULL,
	"scheduled_on" date NOT NULL,
	"week_index" integer NOT NULL,
	"week_theme" text NOT NULL,
	"format" "voice_iq_plan_slot_format" NOT NULL,
	"angle_id" uuid,
	"capture_id" uuid,
	"series_id" uuid,
	"part_id" uuid,
	"draft_id" uuid,
	"status" "voice_iq_plan_slot_status" DEFAULT 'planned' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "voice_iq_plans" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"goal" "voice_iq_plan_goal" NOT NULL,
	"starts_on" date NOT NULL,
	"weeks" integer DEFAULT 2 NOT NULL,
	"status" "voice_iq_plan_status" DEFAULT 'pending' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "voice_iq_plans_weeks_two" CHECK ("voice_iq_plans"."weeks" = 2)
);
--> statement-breakpoint
ALTER TABLE "voice_iq_jobs" ADD COLUMN "plan_id" uuid;--> statement-breakpoint
ALTER TABLE "voice_iq_plan_slots" ADD CONSTRAINT "voice_iq_plan_slots_user_id_voice_iq_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."voice_iq_users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "voice_iq_plan_slots" ADD CONSTRAINT "voice_iq_plan_slots_plan_id_voice_iq_plans_id_fk" FOREIGN KEY ("plan_id") REFERENCES "public"."voice_iq_plans"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "voice_iq_plan_slots" ADD CONSTRAINT "voice_iq_plan_slots_angle_id_voice_iq_angles_id_fk" FOREIGN KEY ("angle_id") REFERENCES "public"."voice_iq_angles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "voice_iq_plan_slots" ADD CONSTRAINT "voice_iq_plan_slots_capture_id_voice_iq_captures_id_fk" FOREIGN KEY ("capture_id") REFERENCES "public"."voice_iq_captures"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "voice_iq_plan_slots" ADD CONSTRAINT "voice_iq_plan_slots_draft_id_voice_iq_drafts_id_fk" FOREIGN KEY ("draft_id") REFERENCES "public"."voice_iq_drafts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "voice_iq_plans" ADD CONSTRAINT "voice_iq_plans_user_id_voice_iq_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."voice_iq_users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "voice_iq_plan_slots_plan_date_idx" ON "voice_iq_plan_slots" USING btree ("plan_id","scheduled_on");--> statement-breakpoint
CREATE UNIQUE INDEX "voice_iq_plan_slots_plan_date_unique" ON "voice_iq_plan_slots" USING btree ("plan_id","scheduled_on");--> statement-breakpoint
CREATE INDEX "voice_iq_plans_user_status_idx" ON "voice_iq_plans" USING btree ("user_id","status");--> statement-breakpoint
CREATE UNIQUE INDEX "voice_iq_plans_one_active_user" ON "voice_iq_plans" USING btree ("user_id") WHERE "voice_iq_plans"."status" = 'active';--> statement-breakpoint
CREATE UNIQUE INDEX "voice_iq_plans_one_pending_user" ON "voice_iq_plans" USING btree ("user_id") WHERE "voice_iq_plans"."status" = 'pending';--> statement-breakpoint
CREATE UNIQUE INDEX "voice_iq_jobs_one_active_per_plan_kind" ON "voice_iq_jobs" USING btree ("plan_id","kind") WHERE "voice_iq_jobs"."plan_id" is not null and "voice_iq_jobs"."status" in ('queued', 'running');--> statement-breakpoint
ALTER TABLE "voice_iq_jobs" ADD CONSTRAINT "voice_iq_jobs_exactly_one_parent" CHECK (num_nonnulls("voice_iq_jobs"."source_id", "voice_iq_jobs"."capture_id", "voice_iq_jobs"."draft_id", "voice_iq_jobs"."plan_id") = 1);--> statement-breakpoint
-- Recreate the integrity guard after plan_id exists; implementation is installed idempotently in 0013.
DROP TRIGGER IF EXISTS voice_iq_job_integrity_guard ON voice_iq_jobs;
--> statement-breakpoint
DROP TRIGGER IF EXISTS voice_iq_job_integrity_required ON voice_iq_jobs;
--> statement-breakpoint
DROP FUNCTION IF EXISTS voice_iq_job_integrity_guard();

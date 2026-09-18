CREATE TYPE "public"."voice_iq_brief_item_kind" AS ENUM('angle', 'open_question', 'proof', 'closing');--> statement-breakpoint
CREATE TYPE "public"."voice_iq_draft_status" AS ENUM('in_progress', 'ready', 'published', 'abandoned');--> statement-breakpoint
CREATE TABLE "voice_iq_brief_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"draft_id" uuid NOT NULL,
	"kind" "voice_iq_brief_item_kind" NOT NULL,
	"label" text NOT NULL,
	"body" text NOT NULL,
	"evidence_id" uuid,
	"resolved" boolean DEFAULT false NOT NULL,
	"position" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "voice_iq_drafts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"angle_id" uuid NOT NULL,
	"title" text DEFAULT '' NOT NULL,
	"body" text DEFAULT '' NOT NULL,
	"word_count" integer DEFAULT 0 NOT NULL,
	"completeness" numeric(5, 4) DEFAULT '0' NOT NULL,
	"status" "voice_iq_draft_status" DEFAULT 'in_progress' NOT NULL,
	"last_opened_at" timestamp with time zone,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "voice_iq_revisions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"draft_id" uuid NOT NULL,
	"body" text NOT NULL,
	"version" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "voice_iq_jobs" ADD COLUMN "draft_id" uuid;--> statement-breakpoint
ALTER TABLE "voice_iq_brief_items" ADD CONSTRAINT "voice_iq_brief_items_user_id_voice_iq_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."voice_iq_users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "voice_iq_brief_items" ADD CONSTRAINT "voice_iq_brief_items_draft_id_voice_iq_drafts_id_fk" FOREIGN KEY ("draft_id") REFERENCES "public"."voice_iq_drafts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "voice_iq_brief_items" ADD CONSTRAINT "voice_iq_brief_items_evidence_id_voice_iq_evidence_id_fk" FOREIGN KEY ("evidence_id") REFERENCES "public"."voice_iq_evidence"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "voice_iq_drafts" ADD CONSTRAINT "voice_iq_drafts_user_id_voice_iq_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."voice_iq_users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "voice_iq_drafts" ADD CONSTRAINT "voice_iq_drafts_angle_id_voice_iq_angles_id_fk" FOREIGN KEY ("angle_id") REFERENCES "public"."voice_iq_angles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "voice_iq_revisions" ADD CONSTRAINT "voice_iq_revisions_user_id_voice_iq_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."voice_iq_users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "voice_iq_revisions" ADD CONSTRAINT "voice_iq_revisions_draft_id_voice_iq_drafts_id_fk" FOREIGN KEY ("draft_id") REFERENCES "public"."voice_iq_drafts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "voice_iq_brief_items_draft_position_unique" ON "voice_iq_brief_items" USING btree ("draft_id","position");--> statement-breakpoint
CREATE UNIQUE INDEX "voice_iq_drafts_user_angle_unique" ON "voice_iq_drafts" USING btree ("user_id","angle_id");--> statement-breakpoint
CREATE UNIQUE INDEX "voice_iq_revisions_draft_version_unique" ON "voice_iq_revisions" USING btree ("draft_id","version");--> statement-breakpoint
ALTER TABLE "voice_iq_jobs" ADD CONSTRAINT "voice_iq_jobs_draft_id_voice_iq_drafts_id_fk" FOREIGN KEY ("draft_id") REFERENCES "public"."voice_iq_drafts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "voice_iq_jobs_one_active_per_draft_kind" ON "voice_iq_jobs" USING btree ("draft_id","kind") WHERE "voice_iq_jobs"."draft_id" is not null and "voice_iq_jobs"."status" in ('queued', 'running');
DO $$ BEGIN CREATE TYPE "public"."voice_iq_onboarding_state" AS ENUM('signed_up', 'sources_added', 'intake_complete', 'ready'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN CREATE TYPE "public"."voice_iq_source_kind" AS ENUM('resume', 'project_writeup', 'intake_conversation', 'writing_sample', 'voice_note', 'external_link', 'repository'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN CREATE TYPE "public"."voice_iq_source_status" AS ENUM('uploaded', 'extracting', 'read', 'failed'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN CREATE TYPE "public"."voice_iq_upload_status" AS ENUM('pending', 'consumed'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN CREATE TYPE "public"."voice_iq_generation_status" AS ENUM('queued', 'running', 'succeeded', 'failed'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN CREATE TYPE "public"."voice_iq_job_status" AS ENUM('queued', 'running', 'succeeded', 'failed'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "voice_iq_workspaces" (
	"id" serial PRIMARY KEY NOT NULL,
	"owner_key" text DEFAULT 'legacy' NOT NULL,
	"user_id" uuid,
	"data" jsonb NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "voice_iq_users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"clerk_user_id" text NOT NULL,
	"email" text,
	"display_name" text,
	"timezone" text DEFAULT 'UTC' NOT NULL,
	"onboarding_state" "voice_iq_onboarding_state" DEFAULT 'signed_up' NOT NULL,
	"onboarding_data" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"has_seen_explainer" boolean DEFAULT false NOT NULL,
	"weekly_post_target" integer DEFAULT 3 NOT NULL,
	"plan_tier" text DEFAULT 'free' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "voice_iq_sources" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"kind" "voice_iq_source_kind" NOT NULL,
	"title" text NOT NULL,
	"storage_key" text,
	"raw_text" text,
	"idempotency_key" text,
	"current_generation_id" uuid,
	"meta" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"status" "voice_iq_source_status" DEFAULT 'uploaded' NOT NULL,
	"failure_reason" text,
	"read_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "voice_iq_upload_tickets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"object_path" text NOT NULL,
	"original_name" text NOT NULL,
	"expected_size" text NOT NULL,
	"expected_content_type" text NOT NULL,
	"status" "voice_iq_upload_status" DEFAULT 'pending' NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"consumed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "voice_iq_upload_tickets_object_path_unique" UNIQUE("object_path")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "voice_iq_evidence" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"source_id" uuid NOT NULL,
	"statement" text NOT NULL,
	"quote" text NOT NULL,
	"quote_hash" text NOT NULL,
	"locator" jsonb NOT NULL,
	"occurred_on" date,
	"confidence" numeric(3, 2) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "voice_iq_theme_evidence" (
	"theme_id" uuid NOT NULL,
	"evidence_id" uuid NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "voice_iq_themes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"label" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"strength" numeric(8, 2) DEFAULT '0' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "voice_iq_generations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"input_ref" uuid NOT NULL,
	"prompt_version" text NOT NULL,
	"model" text NOT NULL,
	"input_tokens" integer DEFAULT 0 NOT NULL,
	"output_tokens" integer DEFAULT 0 NOT NULL,
	"latency_ms" integer DEFAULT 0 NOT NULL,
	"status" "voice_iq_generation_status" DEFAULT 'queued' NOT NULL,
	"output" jsonb,
	"error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "voice_iq_jobs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"source_id" uuid NOT NULL,
	"generation_id" uuid NOT NULL,
	"status" "voice_iq_job_status" DEFAULT 'queued' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"error" text,
	"available_at" timestamp with time zone DEFAULT now() NOT NULL,
	"locked_at" timestamp with time zone,
	"lease_expires_at" timestamp with time zone,
	"started_at" timestamp with time zone,
	"completed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
DO $$ BEGIN ALTER TABLE "voice_iq_workspaces" ADD CONSTRAINT "voice_iq_workspaces_user_id_voice_iq_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."voice_iq_users"("id") ON DELETE cascade; EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN ALTER TABLE "voice_iq_sources" ADD CONSTRAINT "voice_iq_sources_user_id_voice_iq_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."voice_iq_users"("id") ON DELETE cascade; EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN ALTER TABLE "voice_iq_upload_tickets" ADD CONSTRAINT "voice_iq_upload_tickets_user_id_voice_iq_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."voice_iq_users"("id") ON DELETE cascade; EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN ALTER TABLE "voice_iq_evidence" ADD CONSTRAINT "voice_iq_evidence_user_id_voice_iq_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."voice_iq_users"("id") ON DELETE cascade; EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN ALTER TABLE "voice_iq_evidence" ADD CONSTRAINT "voice_iq_evidence_source_id_voice_iq_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."voice_iq_sources"("id") ON DELETE cascade; EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN ALTER TABLE "voice_iq_theme_evidence" ADD CONSTRAINT "voice_iq_theme_evidence_theme_id_voice_iq_themes_id_fk" FOREIGN KEY ("theme_id") REFERENCES "public"."voice_iq_themes"("id") ON DELETE cascade; EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN ALTER TABLE "voice_iq_theme_evidence" ADD CONSTRAINT "voice_iq_theme_evidence_evidence_id_voice_iq_evidence_id_fk" FOREIGN KEY ("evidence_id") REFERENCES "public"."voice_iq_evidence"("id") ON DELETE cascade; EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN ALTER TABLE "voice_iq_themes" ADD CONSTRAINT "voice_iq_themes_user_id_voice_iq_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."voice_iq_users"("id") ON DELETE cascade; EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN ALTER TABLE "voice_iq_generations" ADD CONSTRAINT "voice_iq_generations_user_id_voice_iq_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."voice_iq_users"("id") ON DELETE cascade; EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN ALTER TABLE "voice_iq_generations" ADD CONSTRAINT "voice_iq_generations_input_ref_voice_iq_sources_id_fk" FOREIGN KEY ("input_ref") REFERENCES "public"."voice_iq_sources"("id") ON DELETE cascade; EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN ALTER TABLE "voice_iq_jobs" ADD CONSTRAINT "voice_iq_jobs_user_id_voice_iq_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."voice_iq_users"("id") ON DELETE cascade; EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN ALTER TABLE "voice_iq_jobs" ADD CONSTRAINT "voice_iq_jobs_source_id_voice_iq_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."voice_iq_sources"("id") ON DELETE cascade; EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN ALTER TABLE "voice_iq_jobs" ADD CONSTRAINT "voice_iq_jobs_generation_id_voice_iq_generations_id_fk" FOREIGN KEY ("generation_id") REFERENCES "public"."voice_iq_generations"("id") ON DELETE cascade; EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "voice_iq_workspaces_user_id_unique" ON "voice_iq_workspaces" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "voice_iq_users_clerk_user_id_unique" ON "voice_iq_users" USING btree ("clerk_user_id");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "voice_iq_users_email_unique" ON "voice_iq_users" USING btree ("email");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "voice_iq_sources_user_status_idx" ON "voice_iq_sources" USING btree ("user_id","status");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "voice_iq_sources_user_idempotency_unique" ON "voice_iq_sources" USING btree ("user_id","idempotency_key");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "voice_iq_upload_tickets_user_status_idx" ON "voice_iq_upload_tickets" USING btree ("user_id","status");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "voice_iq_evidence_source_quote_unique" ON "voice_iq_evidence" USING btree ("source_id","quote_hash");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "voice_iq_evidence_user_idx" ON "voice_iq_evidence" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "voice_iq_theme_evidence_unique" ON "voice_iq_theme_evidence" USING btree ("theme_id","evidence_id");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "voice_iq_themes_user_label_unique" ON "voice_iq_themes" USING btree ("user_id","label");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "voice_iq_themes_user_strength_idx" ON "voice_iq_themes" USING btree ("user_id","strength");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "voice_iq_jobs_status_idx" ON "voice_iq_jobs" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "voice_iq_jobs_user_idx" ON "voice_iq_jobs" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "voice_iq_jobs_one_active_per_source" ON "voice_iq_jobs" USING btree ("source_id") WHERE "voice_iq_jobs"."status" in ('queued', 'running');
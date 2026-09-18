DO $$ BEGIN CREATE TYPE "public"."voice_iq_capture_input_kind" AS ENUM('typed', 'voice', 'imported'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN CREATE TYPE "public"."voice_iq_capture_mode" AS ENUM('thought', 'story'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN CREATE TYPE "public"."voice_iq_capture_status" AS ENUM('draft', 'incomplete', 'processing', 'angled', 'archived'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "voice_iq_captures" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"mode" "voice_iq_capture_mode" NOT NULL,
	"title" text NOT NULL,
	"body" text NOT NULL,
	"input_kind" "voice_iq_capture_input_kind" DEFAULT 'typed' NOT NULL,
	"audio_key" text,
	"transcript" text,
	"occurred_on" date,
	"status" "voice_iq_capture_status" DEFAULT 'draft' NOT NULL,
	"idempotency_key" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
DO $$ BEGIN ALTER TABLE "voice_iq_captures" ADD CONSTRAINT "voice_iq_captures_user_id_voice_iq_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."voice_iq_users"("id") ON DELETE cascade; EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "voice_iq_captures_user_mode_status_idx" ON "voice_iq_captures" USING btree ("user_id","mode","status");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "voice_iq_captures_user_created_id_idx" ON "voice_iq_captures" USING btree ("user_id","created_at","id");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "voice_iq_captures_user_idempotency_unique" ON "voice_iq_captures" USING btree ("user_id","idempotency_key");
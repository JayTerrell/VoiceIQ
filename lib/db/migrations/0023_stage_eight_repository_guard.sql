CREATE UNIQUE INDEX IF NOT EXISTS "voice_iq_sources_one_repository_per_user"
  ON "voice_iq_sources" ("user_id")
  WHERE "kind" = 'repository' AND "status" <> 'failed';
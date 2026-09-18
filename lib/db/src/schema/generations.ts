import { check, index, integer, jsonb, pgEnum, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { usersTable } from "./users";
import { sourcesTable } from "./sources";
import { capturesTable } from "./captures";
import { draftsTable } from "./drafts";
import { seriesTable } from "./series";

export const generationStatusEnum = pgEnum("voice_iq_generation_status", ["queued", "running", "succeeded", "failed"]);
export const jobStatusEnum = pgEnum("voice_iq_job_status", ["queued", "running", "succeeded", "failed"]);

export const generationsTable = pgTable("voice_iq_generations", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => usersTable.id, { onDelete: "cascade" }),
  kind: text("kind").notNull(),
  inputRef: uuid("input_ref"),
  promptVersion: text("prompt_version").notNull(),
  model: text("model").notNull(),
  inputTokens: integer("input_tokens").notNull().default(0),
  outputTokens: integer("output_tokens").notNull().default(0),
  latencyMs: integer("latency_ms").notNull().default(0),
  status: generationStatusEnum("status").notNull().default("queued"),
  output: jsonb("output"),
  error: text("error"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export const jobsTable = pgTable("voice_iq_jobs", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => usersTable.id, { onDelete: "cascade" }),
  kind: text("kind").notNull(),
  sourceId: uuid("source_id").references(() => sourcesTable.id, { onDelete: "cascade" }),
  captureId: uuid("capture_id").references(() => capturesTable.id, { onDelete: "cascade" }),
  draftId: uuid("draft_id").references(() => draftsTable.id, { onDelete: "cascade" }),
  planId: uuid("plan_id"),
  seriesId: uuid("series_id").references(() => seriesTable.id, { onDelete: "cascade" }),
  generationId: uuid("generation_id").notNull().references(() => generationsTable.id, { onDelete: "cascade" }),
  status: jobStatusEnum("status").notNull().default("queued"),
  attempts: integer("attempts").notNull().default(0),
  error: text("error"),
  availableAt: timestamp("available_at", { withTimezone: true }).notNull().defaultNow(),
  lockedAt: timestamp("locked_at", { withTimezone: true }),
  leaseExpiresAt: timestamp("lease_expires_at", { withTimezone: true }),
  claimToken: text("claim_token"),
  startedAt: timestamp("started_at", { withTimezone: true }),
  completedAt: timestamp("completed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
}, (table) => [
  index("voice_iq_jobs_status_idx").on(table.status, table.createdAt),
  index("voice_iq_jobs_user_idx").on(table.userId),
  uniqueIndex("voice_iq_jobs_one_active_per_source_kind")
    .on(table.sourceId, table.kind)
    .where(sql`${table.sourceId} is not null and ${table.status} in ('queued', 'running')`),
  uniqueIndex("voice_iq_jobs_one_active_per_capture_kind")
    .on(table.captureId, table.kind)
    .where(sql`${table.captureId} is not null and ${table.status} in ('queued', 'running')`),
  uniqueIndex("voice_iq_jobs_one_active_per_draft_kind")
    .on(table.draftId, table.kind)
    .where(sql`${table.draftId} is not null and ${table.status} in ('queued', 'running')`),
  uniqueIndex("voice_iq_jobs_one_active_per_plan_kind")
    .on(table.planId, table.kind)
    .where(sql`${table.planId} is not null and ${table.status} in ('queued', 'running')`),
  uniqueIndex("voice_iq_jobs_one_active_per_series_kind")
    .on(table.seriesId, table.kind)
    .where(sql`${table.seriesId} is not null and ${table.status} in ('queued', 'running')`),
   check("voice_iq_jobs_exactly_one_parent", sql`num_nonnulls(${table.sourceId}, ${table.captureId}, ${table.draftId}, ${table.planId}, ${table.seriesId}) = 1`),
  check("voice_iq_jobs_plan_kind_guard", sql`(${table.kind} <> 'generate_plan' or (${table.planId} is not null and ${table.sourceId} is null and ${table.captureId} is null and ${table.draftId} is null))`),
   check("voice_iq_jobs_series_kind_guard", sql`(${table.kind} <> 'generate_series' or (${table.seriesId} is not null and ${table.sourceId} is null and ${table.captureId} is null and ${table.draftId} is null and ${table.planId} is null))`),
]);
import { index, jsonb, pgEnum, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { usersTable } from "./users";

export const sourceKindEnum = pgEnum("voice_iq_source_kind", [
  "resume",
  "project_writeup",
  "intake_conversation",
  "writing_sample",
  "voice_note",
  "external_link",
  "repository",
]);
export const sourceStatusEnum = pgEnum("voice_iq_source_status", [
  "uploaded",
  "extracting",
  "read",
  "failed",
]);

export const sourcesTable = pgTable("voice_iq_sources", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => usersTable.id, { onDelete: "cascade" }),
  kind: sourceKindEnum("kind").notNull(),
  title: text("title").notNull(),
  storageKey: text("storage_key"),
  rawText: text("raw_text"),
  idempotencyKey: text("idempotency_key"),
  currentGenerationId: uuid("current_generation_id"),
  meta: jsonb("meta").notNull().default({}),
  status: sourceStatusEnum("status").notNull().default("uploaded"),
  failureReason: text("failure_reason"),
  readAt: timestamp("read_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
}, (table) => [
  index("voice_iq_sources_user_status_idx").on(table.userId, table.status),
  uniqueIndex("voice_iq_sources_user_idempotency_unique").on(table.userId, table.idempotencyKey),
  uniqueIndex("voice_iq_sources_one_repository_per_user")
    .on(table.userId)
    .where(sql`${table.kind} = 'repository' and ${table.status} <> 'failed'`),
]);

export const uploadStatusEnum = pgEnum("voice_iq_upload_status", ["pending", "finalizing", "consumed", "failed"]);
export const uploadTicketsTable = pgTable("voice_iq_upload_tickets", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => usersTable.id, { onDelete: "cascade" }),
  objectPath: text("object_path").notNull().unique(),
  originalName: text("original_name").notNull(),
  expectedSize: text("expected_size").notNull(),
  expectedContentType: text("expected_content_type").notNull(),
  status: uploadStatusEnum("status").notNull().default("pending"),
  claimToken: text("claim_token"),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  consumedAt: timestamp("consumed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index("voice_iq_upload_tickets_user_status_idx").on(table.userId, table.status),
]);

export const insertSourceSchema = createInsertSchema(sourcesTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertSource = z.infer<typeof insertSourceSchema>;
export type SourceRecord = typeof sourcesTable.$inferSelect;
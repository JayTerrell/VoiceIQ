import { date, index, jsonb, numeric, pgTable, text, timestamp, uniqueIndex, uuid, check } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { sql } from "drizzle-orm";
import { usersTable } from "./users";
import { sourcesTable } from "./sources";
import { capturesTable } from "./captures";

export const evidenceTable = pgTable("voice_iq_evidence", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => usersTable.id, { onDelete: "cascade" }),
  sourceId: uuid("source_id").references(() => sourcesTable.id, { onDelete: "cascade" }),
  captureId: uuid("capture_id").references(() => capturesTable.id, { onDelete: "cascade" }),
  statement: text("statement").notNull(),
  quote: text("quote").notNull(),
  quoteHash: text("quote_hash").notNull(),
  locator: jsonb("locator").notNull(),
  occurredOn: date("occurred_on", { mode: "string" }),
  confidence: numeric("confidence", { precision: 3, scale: 2 }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
}, (table) => [
  uniqueIndex("voice_iq_evidence_source_quote_unique").on(table.sourceId, table.quoteHash).where(sql`${table.sourceId} is not null`),
  uniqueIndex("voice_iq_evidence_capture_quote_unique").on(table.captureId, table.quoteHash).where(sql`${table.captureId} is not null`),
  index("voice_iq_evidence_user_idx").on(table.userId),
  index("voice_iq_evidence_capture_idx").on(table.captureId),
  check("voice_iq_evidence_exactly_one_owner_check", sql`(("source_id" is not null)::int + ("capture_id" is not null)::int) = 1`),
]);

export const insertEvidenceSchema = createInsertSchema(evidenceTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertEvidence = z.infer<typeof insertEvidenceSchema>;
export type EvidenceRecord = typeof evidenceTable.$inferSelect;
import { date, index, jsonb, numeric, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { usersTable } from "./users";
import { sourcesTable } from "./sources";

export const evidenceTable = pgTable("voice_iq_evidence", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => usersTable.id, { onDelete: "cascade" }),
  sourceId: uuid("source_id").notNull().references(() => sourcesTable.id, { onDelete: "cascade" }),
  statement: text("statement").notNull(),
  quote: text("quote").notNull(),
  quoteHash: text("quote_hash").notNull(),
  locator: jsonb("locator").notNull(),
  occurredOn: date("occurred_on", { mode: "string" }),
  confidence: numeric("confidence", { precision: 3, scale: 2 }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
}, (table) => [
  uniqueIndex("voice_iq_evidence_source_quote_unique").on(table.sourceId, table.quoteHash),
  index("voice_iq_evidence_user_idx").on(table.userId),
]);

export const insertEvidenceSchema = createInsertSchema(evidenceTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertEvidence = z.infer<typeof insertEvidenceSchema>;
export type EvidenceRecord = typeof evidenceTable.$inferSelect;
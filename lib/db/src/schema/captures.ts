import { date, index, pgEnum, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { usersTable } from "./users";

export const captureModeEnum = pgEnum("voice_iq_capture_mode", ["thought", "story"]);
export const captureInputKindEnum = pgEnum("voice_iq_capture_input_kind", ["typed", "voice", "imported"]);
export const captureStatusEnum = pgEnum("voice_iq_capture_status", ["draft", "incomplete", "processing", "angled", "archived"]);

export const capturesTable = pgTable("voice_iq_captures", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => usersTable.id, { onDelete: "cascade" }),
  mode: captureModeEnum("mode").notNull(),
  title: text("title").notNull(),
  body: text("body").notNull(),
  inputKind: captureInputKindEnum("input_kind").notNull().default("typed"),
  audioKey: text("audio_key"),
  transcript: text("transcript"),
  occurredOn: date("occurred_on", { mode: "string" }),
  status: captureStatusEnum("status").notNull().default("draft"),
  evidenceBodyHash: text("evidence_body_hash"),
  idempotencyKey: text("idempotency_key"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
}, (table) => [
  index("voice_iq_captures_user_mode_status_idx").on(table.userId, table.mode, table.status),
  index("voice_iq_captures_user_created_id_idx").on(table.userId, table.createdAt, table.id),
  uniqueIndex("voice_iq_captures_user_idempotency_unique").on(table.userId, table.idempotencyKey),
]);

export const insertCaptureSchema = createInsertSchema(capturesTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertCapture = z.infer<typeof insertCaptureSchema>;
export type CaptureRecord = typeof capturesTable.$inferSelect;
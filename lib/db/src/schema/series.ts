import { AnyPgColumn, check, foreignKey, index, integer, pgEnum, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { usersTable } from "./users";
import { anglesTable } from "./angles";
import { draftsTable } from "./drafts";
import { evidenceTable } from "./evidence";

export const seriesStatusEnum = pgEnum("voice_iq_series_status", ["pending", "generating", "ready", "failed"]);

export const seriesTable = pgTable("voice_iq_series", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => usersTable.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  spine: text("spine").notNull(),
  sourceAngleId: uuid("source_angle_id").notNull().references(() => anglesTable.id, { onDelete: "restrict" }),
  partCount: integer("part_count").notNull(),
  status: seriesStatusEnum("status").notNull().default("pending"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
}, (table) => [
  index("voice_iq_series_user_status_idx").on(table.userId, table.status),
  check("voice_iq_series_part_count", sql`${table.partCount} between 2 and 8`),
]);

export const seriesPartsTable = pgTable("voice_iq_series_parts", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => usersTable.id, { onDelete: "cascade" }),
  seriesId: uuid("series_id").notNull().references(() => seriesTable.id, { onDelete: "cascade" }),
  partIndex: integer("part_index").notNull(),
  title: text("title").notNull(),
  promise: text("promise").notNull(),
  angleId: uuid("angle_id").references(() => anglesTable.id, { onDelete: "set null" }),
  draftId: uuid("draft_id").references((): AnyPgColumn => draftsTable.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
}, (table) => [
  uniqueIndex("voice_iq_series_parts_series_index_unique").on(table.seriesId, table.partIndex),
  uniqueIndex("voice_iq_series_parts_draft_unique").on(table.draftId).where(sql`${table.draftId} is not null`),
  index("voice_iq_series_parts_user_idx").on(table.userId, table.seriesId),
  check("voice_iq_series_parts_index", sql`${table.partIndex} between 1 and 8`),
]);

export const seriesPartEvidenceTable = pgTable("voice_iq_series_part_evidence", {
  userId: uuid("user_id").notNull().references(() => usersTable.id, { onDelete: "cascade" }),
  partId: uuid("part_id").notNull(),
  evidenceId: uuid("evidence_id").notNull(),
}, (table) => [
  uniqueIndex("voice_iq_series_part_evidence_unique").on(table.partId, table.evidenceId),
  index("voice_iq_series_part_evidence_user_idx").on(table.userId),
  foreignKey({ name: "voice_iq_series_part_evidence_part_id_voice_iq_series_parts_id_", columns: [table.partId], foreignColumns: [seriesPartsTable.id] }).onDelete("cascade"),
  foreignKey({ name: "voice_iq_series_part_evidence_evidence_id_voice_iq_evidence_id_", columns: [table.evidenceId], foreignColumns: [evidenceTable.id] }).onDelete("cascade"),
]);

export type Series = typeof seriesTable.$inferSelect;
export type SeriesPart = typeof seriesPartsTable.$inferSelect;
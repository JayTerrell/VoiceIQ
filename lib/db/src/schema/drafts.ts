import { AnyPgColumn, boolean, integer, numeric, pgEnum, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { usersTable } from "./users";
import { anglesTable } from "./angles";
import { evidenceTable } from "./evidence";
import { seriesPartsTable } from "./series";

export const draftStatusEnum = pgEnum("voice_iq_draft_status", ["in_progress", "ready", "published", "abandoned"]);
export const briefItemKindEnum = pgEnum("voice_iq_brief_item_kind", ["angle", "open_question", "proof", "closing"]);

export const draftsTable = pgTable("voice_iq_drafts", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => usersTable.id, { onDelete: "cascade" }),
  angleId: uuid("angle_id").notNull().references(() => anglesTable.id, { onDelete: "cascade" }),
  seriesPartId: uuid("series_part_id").references((): AnyPgColumn => seriesPartsTable.id, { onDelete: "set null" }),
  title: text("title").notNull().default(""),
  body: text("body").notNull().default(""),
  wordCount: integer("word_count").notNull().default(0),
  completeness: numeric("completeness", { precision: 5, scale: 4 }).notNull().default("0"),
  status: draftStatusEnum("status").notNull().default("in_progress"),
  lastOpenedAt: timestamp("last_opened_at", { withTimezone: true }),
  version: integer("version").notNull().default(1),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
}, (table) => [uniqueIndex("voice_iq_drafts_user_angle_unique").on(table.userId, table.angleId).where(sql`${table.seriesPartId} is null`), uniqueIndex("voice_iq_drafts_series_part_unique").on(table.seriesPartId).where(sql`${table.seriesPartId} is not null`)]);

export const briefItemsTable = pgTable("voice_iq_brief_items", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => usersTable.id, { onDelete: "cascade" }),
  draftId: uuid("draft_id").notNull().references(() => draftsTable.id, { onDelete: "cascade" }),
  kind: briefItemKindEnum("kind").notNull(),
  label: text("label").notNull(),
  body: text("body").notNull(),
  evidenceId: uuid("evidence_id").references(() => evidenceTable.id, { onDelete: "set null" }),
  resolved: boolean("resolved").notNull().default(false),
  position: integer("position").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
}, (table) => [uniqueIndex("voice_iq_brief_items_draft_position_unique").on(table.draftId, table.position)]);

export const revisionsTable = pgTable("voice_iq_revisions", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => usersTable.id, { onDelete: "cascade" }),
  draftId: uuid("draft_id").notNull().references(() => draftsTable.id, { onDelete: "cascade" }),
  body: text("body").notNull(),
  version: integer("version").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [uniqueIndex("voice_iq_revisions_draft_version_unique").on(table.draftId, table.version)]);
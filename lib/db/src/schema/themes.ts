import { index, numeric, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { usersTable } from "./users";
import { evidenceTable } from "./evidence";

export const themesTable = pgTable("voice_iq_themes", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => usersTable.id, { onDelete: "cascade" }),
  label: text("label").notNull(),
  description: text("description").notNull().default(""),
  strength: numeric("strength", { precision: 8, scale: 2 }).notNull().default("0"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
}, (table) => [
  uniqueIndex("voice_iq_themes_user_label_unique").on(table.userId, table.label),
  index("voice_iq_themes_user_strength_idx").on(table.userId, table.strength),
]);

export const themeEvidenceTable = pgTable("voice_iq_theme_evidence", {
  themeId: uuid("theme_id").notNull().references(() => themesTable.id, { onDelete: "cascade" }),
  evidenceId: uuid("evidence_id").notNull().references(() => evidenceTable.id, { onDelete: "cascade" }),
}, (table) => [
  uniqueIndex("voice_iq_theme_evidence_unique").on(table.themeId, table.evidenceId),
]);
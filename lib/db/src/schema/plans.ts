import { check, date, index, integer, pgEnum, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { usersTable } from "./users";
import { anglesTable } from "./angles";
import { capturesTable } from "./captures";
import { draftsTable } from "./drafts";
import { seriesTable, seriesPartsTable } from "./series";

export const planGoalEnum = pgEnum("voice_iq_plan_goal", ["known_for_one_thing", "engagement", "attract_clients"]);
export const planStatusEnum = pgEnum("voice_iq_plan_status", ["pending", "active", "superseded", "failed"]);
export const planSlotFormatEnum = pgEnum("voice_iq_plan_slot_format", ["story_post", "short_thought", "series_part"]);
export const planSlotStatusEnum = pgEnum("voice_iq_plan_slot_status", ["planned", "drafting", "published", "skipped"]);

export const plansTable = pgTable("voice_iq_plans", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => usersTable.id, { onDelete: "cascade" }),
  goal: planGoalEnum("goal").notNull(),
  startsOn: date("starts_on", { mode: "string" }).notNull(),
  weeks: integer("weeks").notNull().default(2),
  status: planStatusEnum("status").notNull().default("pending"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
}, (table) => [
  index("voice_iq_plans_user_status_idx").on(table.userId, table.status),
  uniqueIndex("voice_iq_plans_one_active_user").on(table.userId).where(sql`${table.status} = 'active'`),
  uniqueIndex("voice_iq_plans_one_pending_user").on(table.userId).where(sql`${table.status} = 'pending'`),
  check("voice_iq_plans_weeks_two", sql`${table.weeks} = 2`),
]);

export const planSlotsTable = pgTable("voice_iq_plan_slots", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => usersTable.id, { onDelete: "cascade" }),
  planId: uuid("plan_id").notNull().references(() => plansTable.id, { onDelete: "cascade" }),
  scheduledOn: date("scheduled_on", { mode: "string" }).notNull(),
  weekIndex: integer("week_index").notNull(),
  weekTheme: text("week_theme").notNull(),
  format: planSlotFormatEnum("format").notNull(),
  angleId: uuid("angle_id").references(() => anglesTable.id, { onDelete: "set null" }),
  captureId: uuid("capture_id").references(() => capturesTable.id, { onDelete: "set null" }),
  seriesId: uuid("series_id").references(() => seriesTable.id, { onDelete: "set null" }),
  partId: uuid("part_id").references(() => seriesPartsTable.id, { onDelete: "set null" }),
  partIndex: integer("part_index"),
  carriedFromSlotId: uuid("carried_from_slot_id"),
  draftId: uuid("draft_id").references(() => draftsTable.id, { onDelete: "set null" }),
  status: planSlotStatusEnum("status").notNull().default("planned"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
}, (table) => [
  index("voice_iq_plan_slots_plan_date_idx").on(table.planId, table.scheduledOn),
  uniqueIndex("voice_iq_plan_slots_plan_date_unique").on(table.planId, table.scheduledOn),
  check("voice_iq_plan_slots_week_index", sql`${table.weekIndex} in (0, 1)`),
  check("voice_iq_plan_slots_series_fields", sql`(${table.format} = 'series_part' and ${table.seriesId} is not null and ${table.partId} is not null and ${table.partIndex} is not null) or (${table.format} <> 'series_part' and ${table.seriesId} is null and ${table.partId} is null and ${table.partIndex} is null)`),
  check("voice_iq_plan_slots_angle_capture_xor", sql`not (${table.angleId} is not null and ${table.captureId} is not null)`),
  check("voice_iq_plan_slots_draft_status", sql`${table.status} not in ('drafting', 'published') or ${table.draftId} is not null`),
]);

export type Plan = typeof plansTable.$inferSelect;
export type PlanSlot = typeof planSlotsTable.$inferSelect;
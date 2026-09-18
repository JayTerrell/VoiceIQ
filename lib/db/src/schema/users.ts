import { jsonb, pgEnum, pgTable, text, timestamp, uniqueIndex, uuid, integer, boolean } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const onboardingStateEnum = pgEnum("voice_iq_onboarding_state", [
  "signed_up",
  "sources_added",
  "intake_complete",
  "ready",
]);

export const usersTable = pgTable("voice_iq_users", {
  id: uuid("id").primaryKey().defaultRandom(),
  clerkUserId: text("clerk_user_id").notNull(),
  email: text("email"),
  displayName: text("display_name"),
  timezone: text("timezone").notNull().default("UTC"),
  onboardingState: onboardingStateEnum("onboarding_state").notNull().default("signed_up"),
  onboardingData: jsonb("onboarding_data").notNull().default({}),
  hasSeenExplainer: boolean("has_seen_explainer").notNull().default(false),
  weeklyPostTarget: integer("weekly_post_target").notNull().default(3),
  planTier: text("plan_tier").notNull().default("free"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
}, (table) => [
  uniqueIndex("voice_iq_users_clerk_user_id_unique").on(table.clerkUserId),
  uniqueIndex("voice_iq_users_email_unique").on(table.email),
]);

export const insertUserSchema = createInsertSchema(usersTable).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});
export type InsertUser = z.infer<typeof insertUserSchema>;
export type User = typeof usersTable.$inferSelect;
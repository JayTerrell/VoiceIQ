import { index, jsonb, pgEnum, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { usersTable } from "./users";
import { draftsTable } from "./drafts";

export const publicationChannelEnum = pgEnum("voice_iq_publication_channel", ["export"]);

export const publicationsTable = pgTable("voice_iq_publications", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => usersTable.id, { onDelete: "cascade" }),
  draftId: uuid("draft_id").notNull().references(() => draftsTable.id, { onDelete: "restrict" }),
  channel: publicationChannelEnum("channel").notNull(),
  externalId: text("external_id"),
  metrics: jsonb("metrics").notNull().default({}),
  publishedAt: timestamp("published_at", { withTimezone: true }).notNull().defaultNow(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
}, (table) => [
  uniqueIndex("voice_iq_publications_draft_channel_unique").on(table.draftId, table.channel),
  index("voice_iq_publications_user_published_idx").on(table.userId, table.publishedAt),
]);

export type Publication = typeof publicationsTable.$inferSelect;
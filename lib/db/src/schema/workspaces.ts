import { jsonb, pgTable, serial, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { usersTable } from "./users";

export const workspacesTable = pgTable("voice_iq_workspaces", {
  id: serial("id").primaryKey(),
  ownerKey: text("owner_key").notNull().default("legacy"),
  userId: uuid("user_id").references(() => usersTable.id, { onDelete: "cascade" }),
  data: jsonb("data").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
}, (table) => [
  uniqueIndex("voice_iq_workspaces_user_id_unique").on(table.userId),
]);

export const insertWorkspaceSchema = createInsertSchema(workspacesTable).omit({
  id: true,
  ownerKey: true,
  updatedAt: true,
});
export type InsertWorkspace = z.infer<typeof insertWorkspaceSchema>;
export type Workspace = typeof workspacesTable.$inferSelect;
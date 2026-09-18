import { index, numeric, pgEnum, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { usersTable } from "./users";
import { capturesTable } from "./captures";
import { generationsTable } from "./generations";
import { evidenceTable } from "./evidence";

export const angleRiskEnum = pgEnum("voice_iq_angle_risk", ["safe", "exposed"]);
export const angleStatusEnum = pgEnum("voice_iq_angle_status", ["proposed", "shortlisted", "written", "dismissed"]);
export const angleEvidenceRoleEnum = pgEnum("voice_iq_angle_evidence_role", ["proof", "colour", "counterpoint"]);

export const anglesTable = pgTable("voice_iq_angles", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => usersTable.id, { onDelete: "cascade" }),
  captureId: uuid("capture_id").notNull().references(() => capturesTable.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  premise: text("premise").notNull(),
  rationale: text("rationale").notNull(),
  risk: angleRiskEnum("risk").notNull(),
  status: angleStatusEnum("status").notNull().default("proposed"),
  score: numeric("score", { precision: 5, scale: 4 }).notNull(),
  generationId: uuid("generation_id").notNull().references(() => generationsTable.id, { onDelete: "cascade" }),
  dismissedReason: text("dismissed_reason"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
}, (table) => [
  index("voice_iq_angles_user_status_score_idx").on(table.userId, table.status, table.score),
  index("voice_iq_angles_capture_status_idx").on(table.captureId, table.status),
  index("voice_iq_angles_user_created_idx").on(table.userId, table.createdAt),
]);

export const angleEvidenceTable = pgTable("voice_iq_angle_evidence", {
  angleId: uuid("angle_id").notNull().references(() => anglesTable.id, { onDelete: "cascade" }),
  evidenceId: uuid("evidence_id").notNull().references(() => evidenceTable.id, { onDelete: "cascade" }),
  role: angleEvidenceRoleEnum("role").notNull(),
}, (table) => [
  uniqueIndex("voice_iq_angle_evidence_unique").on(table.angleId, table.evidenceId, table.role),
  index("voice_iq_angle_evidence_evidence_idx").on(table.evidenceId),
]);

export const insertAngleSchema = createInsertSchema(anglesTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertAngle = z.infer<typeof insertAngleSchema>;
export type AngleRecord = typeof anglesTable.$inferSelect;
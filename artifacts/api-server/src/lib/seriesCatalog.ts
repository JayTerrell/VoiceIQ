import { and, asc, desc, eq, isNull, sql } from "drizzle-orm";
import { angleEvidenceTable, anglesTable, db, generationsTable, jobsTable, planSlotsTable, plansTable, seriesPartEvidenceTable, seriesPartsTable, seriesTable } from "@workspace/db";
import { queueSeriesJob } from "./seriesWorker";
export async function createSeries(userId: string, input: { title: string; spine: string; sourceAngleId: string; partCount: number }) {
  const result = await db.transaction(async (tx) => {
    const [angle] = await tx.select({ id: anglesTable.id }).from(anglesTable).where(and(eq(anglesTable.id, input.sourceAngleId), eq(anglesTable.userId, userId), eq(anglesTable.status, "shortlisted"))).limit(1);
    if (!angle) return null;
    const [series] = await tx.insert(seriesTable).values({ userId, title: input.title, spine: input.spine, sourceAngleId: input.sourceAngleId, partCount: input.partCount, status: "generating" }).returning();
    const [generation] = await tx.insert(generationsTable).values({ userId, kind: "series_generation", inputRef: series.id, promptVersion: "series-v1", model: "gpt-5.4-mini" }).returning();
    const [job] = await tx.insert(jobsTable).values({ userId, kind: "generate_series", seriesId: series.id, generationId: generation.id }).returning();
    return { series, job };
  });
  if (result) queueSeriesJob(result.job.id);
  return result;
}
export async function getSeries(userId: string, id: string) {
  const [series] = await db.select().from(seriesTable).where(and(eq(seriesTable.id, id), eq(seriesTable.userId, userId))).limit(1);
  if (!series) return null;
  const parts = await db.select().from(seriesPartsTable).where(eq(seriesPartsTable.seriesId, id)).orderBy(seriesPartsTable.partIndex);
  const [job] = await db.select().from(jobsTable).where(and(eq(jobsTable.seriesId, id), eq(jobsTable.kind, "generate_series"))).orderBy(desc(jobsTable.createdAt)).limit(1);
  const [angle] = await db.select({ id: anglesTable.id, title: anglesTable.title, premise: anglesTable.premise }).from(anglesTable).where(eq(anglesTable.id, series.sourceAngleId)).limit(1);
  const [proof] = await db.select({ count: sql<number>`count(*)::int` }).from(angleEvidenceTable).where(and(eq(angleEvidenceTable.angleId, series.sourceAngleId), eq(angleEvidenceTable.role, "proof")));
  const partProofCounts = parts.length ? await db.select({ partId: seriesPartEvidenceTable.partId, count: sql<number>`count(*)::int` }).from(seriesPartEvidenceTable).where(sql`${seriesPartEvidenceTable.partId} in (${sql.join(parts.map((p) => sql`${p.id}`), sql`, `)})`).groupBy(seriesPartEvidenceTable.partId) : [];
  const counts = new Map(partProofCounts.map((p) => [p.partId, Number(p.count)]));
  return { ...series, sourceAngle: angle ?? null, proofCount: Number(proof?.count ?? 0), parts: parts.map((p) => ({ ...p, proofCount: counts.get(p.id) ?? 0 })), job: job ?? null };
}

export async function listSeries(userId: string) {
  const rows = await db.select().from(seriesTable).where(eq(seriesTable.userId, userId)).orderBy(desc(seriesTable.createdAt));
  return Promise.all(rows.map((s) => getSeries(userId, s.id)));
}

export async function scheduleSeries(userId: string, seriesId: string) {
  return db.transaction(async (tx) => {
    const [series] = await tx.select().from(seriesTable).where(and(eq(seriesTable.id, seriesId), eq(seriesTable.userId, userId), eq(seriesTable.status, "ready"))).for("update");
    if (!series) return { kind: "missing" as const };
    const [plan] = await tx.select().from(plansTable).where(and(eq(plansTable.userId, userId), eq(plansTable.status, "active"))).limit(1);
    if (!plan) return { kind: "no_active_plan" as const };
    const parts = await tx.select().from(seriesPartsTable).where(eq(seriesPartsTable.seriesId, seriesId)).orderBy(asc(seriesPartsTable.partIndex));
    const existing = await tx.select().from(planSlotsTable).where(and(eq(planSlotsTable.planId, plan.id), eq(planSlotsTable.seriesId, seriesId)));
    if (existing.length === parts.length) return { kind: "ok" as const, slots: existing };
    const placeholders = await tx.select().from(planSlotsTable).where(and(eq(planSlotsTable.planId, plan.id), eq(planSlotsTable.status, "planned"), isNull(planSlotsTable.angleId), isNull(planSlotsTable.captureId), isNull(planSlotsTable.seriesId))).orderBy(asc(planSlotsTable.scheduledOn), asc(planSlotsTable.id)).for("update");
    if (placeholders.length < parts.length) return { kind: "not_enough_slots" as const, available: placeholders.length, required: parts.length };
    const slots = [];
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i], slot = placeholders[i];
      const [updated] = await tx.update(planSlotsTable).set({ format: "series_part", seriesId, partId: p.id, partIndex: p.partIndex, angleId: p.angleId ?? series.sourceAngleId, updatedAt: new Date() }).where(and(eq(planSlotsTable.id, slot.id), eq(planSlotsTable.status, "planned"), isNull(planSlotsTable.seriesId))).returning();
      slots.push(updated);
    }
    return { kind: "ok" as const, slots };
  });
}
import { and, asc, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { angleEvidenceTable, anglesTable, briefItemsTable, db, draftsTable, evidenceTable, generationsTable, jobsTable, planSlotsTable, publicationsTable, revisionsTable, seriesPartsTable } from "@workspace/db";
import { queueBriefJob } from "./briefWorker";

const words = (body: string) => body.trim() ? body.trim().split(/\s+/).length : 0;
async function completeness(tx: any, userId: string, draftId: string, body: string) {
  const [open] = await tx.select({ total: sql<number>`count(*)`, resolved: sql<number>`count(*) filter (where ${briefItemsTable.resolved} = true)` }).from(briefItemsTable).where(and(eq(briefItemsTable.draftId, draftId), eq(briefItemsTable.kind, "open_question")));
  const [median] = await tx.select({ value: sql<number>`coalesce(percentile_cont(0.5) within group (order by ${draftsTable.wordCount}), 300)` }).from(draftsTable).where(and(eq(draftsTable.userId, userId), eq(draftsTable.status, "published")));
  const target = Math.max(1, Number(median?.value) || 300);
  return Math.max(0, Math.min(1, (Number(open?.total) ? Number(open.resolved) / Number(open.total) : 0) * .65 + Math.min(words(body) / target, 1) * .35));
}
export async function createOrQueueDraft(userId: string, angleId: string, seriesPartId?: string) {
  return db.transaction(async (tx) => {
    const [angle] = await tx.select().from(anglesTable).where(and(eq(anglesTable.id, angleId), eq(anglesTable.userId, userId), inArray(anglesTable.status, ["proposed", "shortlisted", "written"]))).limit(1);
    if (!angle) return null;
    let [draft] = await tx.select().from(draftsTable).where(and(eq(draftsTable.userId, userId), eq(draftsTable.angleId, angleId), seriesPartId ? eq(draftsTable.seriesPartId, seriesPartId) : isNull(draftsTable.seriesPartId))).limit(1);
    if (!draft) {
      await tx.insert(draftsTable).values({ userId, angleId, seriesPartId: seriesPartId ?? null, title: angle.title }).onConflictDoNothing();
      [draft] = await tx.select().from(draftsTable).where(and(eq(draftsTable.userId, userId), eq(draftsTable.angleId, angleId), seriesPartId ? eq(draftsTable.seriesPartId, seriesPartId) : isNull(draftsTable.seriesPartId))).limit(1);
    }
    [draft] = await tx.select().from(draftsTable).where(eq(draftsTable.id, draft.id)).for("update");
    let [job] = await tx.select().from(jobsTable).where(and(eq(jobsTable.userId, userId), eq(jobsTable.draftId, draft.id), eq(jobsTable.kind, "build_brief"), inArray(jobsTable.status, ["queued", "running", "succeeded"]))).orderBy(desc(jobsTable.createdAt)).limit(1);
    if (!job) {
      const [generation] = await tx.insert(generationsTable).values({ userId, kind: "brief_generation", inputRef: draft.id, promptVersion: "brief-v1", model: "gpt-5.4-mini" }).returning();
      [job] = await tx.insert(jobsTable).values({ userId, kind: "build_brief", draftId: draft.id, generationId: generation.id }).returning();
    }
    if (seriesPartId) await tx.update(seriesPartsTable).set({ draftId: draft.id, updatedAt: new Date() }).where(and(eq(seriesPartsTable.id, seriesPartId), eq(seriesPartsTable.userId, userId)));
    return { draft, job };
  }).then((result) => { if (result && ["queued", "running"].includes(result.job.status)) queueBriefJob(result.job.id); return result; });
}
export async function getDraft(userId: string, draftId: string, open = false) {
  const draft = await db.transaction(async (tx) => {
    const [d] = await tx.select().from(draftsTable).where(and(eq(draftsTable.id, draftId), eq(draftsTable.userId, userId))).limit(1);
    if (d && open) await tx.update(draftsTable).set({ lastOpenedAt: new Date() }).where(eq(draftsTable.id, d.id));
    return d;
  });
  if (!draft) return null;
  const items = await db.select().from(briefItemsTable).where(eq(briefItemsTable.draftId, draftId)).orderBy(asc(briefItemsTable.position));
  const [job] = await db.select().from(jobsTable).where(and(eq(jobsTable.draftId, draftId), eq(jobsTable.kind, "build_brief"))).orderBy(desc(jobsTable.createdAt)).limit(1);
  const [revisionCount] = await db.select({ count: sql<number>`count(*)` }).from(revisionsTable).where(eq(revisionsTable.draftId, draftId));
  const [angle] = await db.select().from(anglesTable).where(eq(anglesTable.id, draft.angleId)).limit(1);
  return { ...draft, completeness: Number(draft.completeness), items, latestJob: job ?? null, revisionCount: Number(revisionCount?.count ?? 0), angle: angle ? { id: angle.id, title: angle.title, premise: angle.premise, rationale: angle.rationale, captureId: angle.captureId } : null };
}
export async function updateDraft(userId: string, draftId: string, baseVersion: number, title: string, body: string) {
  return db.transaction(async (tx) => {
    const [draft] = await tx.select().from(draftsTable).where(and(eq(draftsTable.id, draftId), eq(draftsTable.userId, userId))).for("update");
    if (!draft) return { kind: "missing" as const };
    if (draft.status === "published") return { kind: "locked" as const, draft };
    if (draft.version !== baseVersion) return { kind: "conflict" as const, draft };
    const score = await completeness(tx, userId, draftId, body);
    const version = draft.version + 1;
    if (body !== draft.body) {
      const [latest] = await tx.select().from(revisionsTable).where(eq(revisionsTable.draftId, draftId)).orderBy(desc(revisionsTable.version)).limit(1);
      if (!latest || Date.now() - latest.createdAt.getTime() >= 30_000) await tx.insert(revisionsTable).values({ userId, draftId, body, version });
    }
    const [updated] = await tx.update(draftsTable).set({ title, body, wordCount: words(body), completeness: score.toFixed(4), status: score >= 1 ? "ready" : "in_progress", version, updatedAt: new Date() }).where(eq(draftsTable.id, draftId)).returning();
    return {
      kind: "ok" as const,
      draft: { ...updated, completeness: Number(updated.completeness) },
    };
  });
}
export async function resolveBriefItem(userId: string, itemId: string, resolved: boolean) {
  const result = await db.transaction(async (tx) => {
    const [item] = await tx.select().from(briefItemsTable).where(and(eq(briefItemsTable.id, itemId), eq(briefItemsTable.userId, userId))).for("update");
    if (!item || item.kind !== "open_question") return null;
    const [draft] = await tx.select().from(draftsTable).where(eq(draftsTable.id, item.draftId)).for("update");
    if (draft?.status === "published") return null;
    await tx.update(briefItemsTable).set({ resolved, updatedAt: new Date() }).where(eq(briefItemsTable.id, itemId));
    if (draft) { const score = await completeness(tx, userId, draft.id, draft.body); await tx.update(draftsTable).set({ completeness: score.toFixed(4), status: score >= 1 ? "ready" : "in_progress", version: draft.version + 1 }).where(eq(draftsTable.id, draft.id)); }
    return { item: { ...item, resolved }, draftId: item.draftId };
  });
  if (!result) return null;
  return { ...result.item, draft: await getDraft(userId, result.draftId) };
}

export async function publishDraft(userId: string, draftId: string, channel: "export") {
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`publish:${userId}:${draftId}`}))`);
    const [draft] = await tx.select().from(draftsTable).where(and(eq(draftsTable.id, draftId), eq(draftsTable.userId, userId))).for("update");
    if (!draft) return { kind: "missing" as const };
    const [existing] = await tx.select().from(publicationsTable).where(and(eq(publicationsTable.draftId, draftId), eq(publicationsTable.userId, userId), eq(publicationsTable.channel, channel))).limit(1);
    if (existing) return { kind: "ok" as const, publication: existing, draft };
    if (draft.status !== "ready" || !draft.body.trim()) return { kind: "draft_not_ready" as const };
    const [angle] = await tx.select().from(anglesTable).where(and(eq(anglesTable.id, draft.angleId), eq(anglesTable.userId, userId))).limit(1);
    if (!angle) return { kind: "invalid" as const };
    const [publication] = await tx.insert(publicationsTable).values({ userId, draftId, channel }).returning();
    const [updated] = await tx.update(draftsTable).set({ status: "published", updatedAt: new Date() }).where(eq(draftsTable.id, draftId)).returning();
    await tx.update(anglesTable).set({ status: "written", updatedAt: new Date() }).where(and(eq(anglesTable.id, draft.angleId), eq(anglesTable.userId, userId)));
    await tx.update(planSlotsTable).set({ status: "published", updatedAt: new Date() }).where(and(eq(planSlotsTable.userId, userId), eq(planSlotsTable.draftId, draftId)));
    return { kind: "ok" as const, publication, draft: updated };
  });
}

export async function exportDraft(userId: string, draftId: string) {
  const [draft] = await db.select({ title: draftsTable.title, body: draftsTable.body, status: draftsTable.status }).from(draftsTable).where(and(eq(draftsTable.id, draftId), eq(draftsTable.userId, userId))).limit(1);
  return draft ?? null;
}

export async function listPublicationSummaries(userId: string, limit = 20) {
  const rows = await db.select({ id: publicationsTable.id, draftId: publicationsTable.draftId, channel: publicationsTable.channel, publishedAt: publicationsTable.publishedAt, title: draftsTable.title }).from(publicationsTable).innerJoin(draftsTable, eq(draftsTable.id, publicationsTable.draftId)).where(eq(publicationsTable.userId, userId)).orderBy(desc(publicationsTable.publishedAt)).limit(limit);
  return rows.map((row) => ({ id: row.id, draftId: row.draftId, title: row.title, channel: row.channel, publishedAt: row.publishedAt, downloadPath: `/drafts/${row.draftId}/export` }));
}
import { and, asc, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { db, anglesTable, capturesTable, draftsTable, generationsTable, jobsTable, planSlotsTable, plansTable, publicationsTable, seriesPartsTable, seriesTable, usersTable, sourcesTable, themesTable, themeEvidenceTable } from "@workspace/db";
import { queuePlanJob } from "./planWorker";
import { listPublicationSummaries } from "./draftCatalog";

function nextMonday(timezone = "UTC") {
  const now = new Date();
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit", weekday: "short" }).formatToParts(now);
  const value = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  const d = new Date(`${value.year}-${value.month}-${value.day}T00:00:00Z`);
  const delta = (8 - d.getUTCDay()) % 7 || 7;
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
}
async function enrichSlots(userId: string, rows: Array<typeof planSlotsTable.$inferSelect>) {
  return Promise.all(rows.map(async (slot) => {
    if (slot.draftId) {
      const [draft] = await db.select({ title: draftsTable.title, body: draftsTable.body }).from(draftsTable).where(and(eq(draftsTable.id, slot.draftId), eq(draftsTable.userId, userId))).limit(1);
      return { ...slot, contentTitle: draft?.title ?? null, contentSummary: draft?.body ? draft.body.slice(0, 280) : null };
    }
    if (slot.partId) {
      const [part] = await db.select({ title: seriesPartsTable.title, promise: seriesPartsTable.promise, partIndex: seriesPartsTable.partIndex }).from(seriesPartsTable).where(and(eq(seriesPartsTable.id, slot.partId), eq(seriesPartsTable.userId, userId))).limit(1);
      return { ...slot, contentTitle: part?.title ?? null, contentSummary: part?.promise ?? null, seriesPart: part ?? null };
    }
    if (slot.angleId) {
      const [angle] = await db.select({ title: anglesTable.title, premise: anglesTable.premise }).from(anglesTable).where(and(eq(anglesTable.id, slot.angleId), eq(anglesTable.userId, userId))).limit(1);
      return { ...slot, contentTitle: angle?.title ?? null, contentSummary: angle?.premise ?? null };
    }
    if (slot.captureId) {
      const [capture] = await db.select({ title: capturesTable.title, body: capturesTable.body }).from(capturesTable).where(and(eq(capturesTable.id, slot.captureId), eq(capturesTable.userId, userId))).limit(1);
      const body = capture?.body?.trim() ?? "";
      const firstSentence = body.split(/(?<=[.!?])\s+/)[0] ?? "";
      const title = capture?.title?.trim() || (firstSentence || body).slice(0, 80);
      return { ...slot, contentTitle: title || null, contentSummary: body ? body.slice(0, 280) : null };
    }
    return { ...slot, contentTitle: null, contentSummary: null };
  }));
}
export async function createOrGetPlan(userId: string, goal: "known_for_one_thing" | "engagement" | "attract_clients") {
  const result = await db.transaction(async (tx) => {
    const [user] = await tx.select().from(usersTable).where(eq(usersTable.id, userId)).for("update");
    if (!user) return null;
    const [pending] = await tx.select().from(plansTable).where(and(eq(plansTable.userId, userId), eq(plansTable.status, "pending"))).limit(1);
    if (pending) {
      const [job] = await tx.select().from(jobsTable).where(and(eq(jobsTable.planId, pending.id), eq(jobsTable.kind, "generate_plan"))).orderBy(desc(jobsTable.createdAt)).limit(1);
      return { plan: pending, job };
    }
    const [plan] = await tx.insert(plansTable).values({ userId, goal, startsOn: nextMonday(user.timezone), weeks: 2, status: "pending" }).returning();
    const [generation] = await tx.insert(generationsTable).values({ userId, kind: "plan_generation", inputRef: plan.id, promptVersion: "plan-v1", model: "gpt-5.4-mini" }).returning();
    const [job] = await tx.insert(jobsTable).values({ userId, kind: "generate_plan", planId: plan.id, generationId: generation.id }).returning();
    return { plan, job };
  });
  if (result?.job?.status === "queued") queuePlanJob(result.job.id);
  return result;
}
export async function getPlan(userId: string) {
  const [pending, active] = await Promise.all([
    db.select().from(plansTable).where(and(eq(plansTable.userId, userId), eq(plansTable.status, "pending"))).limit(1),
    db.select().from(plansTable).where(and(eq(plansTable.userId, userId), eq(plansTable.status, "active"))).limit(1),
  ]);
  const plan = active[0] ?? pending[0];
  if (!plan) return { plan: null, slots: [], job: null };
  const rawSlots = active[0] ? await db.select().from(planSlotsTable).where(and(eq(planSlotsTable.planId, plan.id), eq(planSlotsTable.userId, userId))).orderBy(asc(planSlotsTable.scheduledOn), asc(planSlotsTable.id)) : [];
  const slots = await enrichSlots(userId, rawSlots);
  const pendingPlan = pending[0] ?? null;
  const [job] = await db.select().from(jobsTable).where(and(eq(jobsTable.planId, pendingPlan?.id ?? plan.id), eq(jobsTable.kind, "generate_plan"))).orderBy(desc(jobsTable.createdAt)).limit(1);
  return { plan, slots, pendingPlan, job: job ?? null };
}
export async function draftSlot(userId: string, slotId: string, requestedPartId?: string) {
  const existing = await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`plan-slot:${userId}:${slotId}`}))`);
    const [slot] = await tx.select().from(planSlotsTable).where(and(eq(planSlotsTable.id, slotId), eq(planSlotsTable.userId, userId))).for("update");
    if (!slot) return { kind: "missing" as const };
     if (requestedPartId && slot.partId !== requestedPartId) return { kind: "conflict" as const };
     if (slot.partId) {
       const [part] = await tx.select().from(seriesPartsTable).where(and(eq(seriesPartsTable.id, slot.partId), eq(seriesPartsTable.userId, userId))).limit(1);
       const [series] = part ? await tx.select().from(seriesTable).where(eq(seriesTable.id, part.seriesId)).limit(1) : [];
       if (part && series) return slot.draftId ? { kind: "ok" as const, draft: (await tx.select().from(draftsTable).where(eq(draftsTable.id, slot.draftId)).limit(1))[0], job: (await tx.select().from(jobsTable).where(and(eq(jobsTable.draftId, slot.draftId), eq(jobsTable.kind, "build_brief"))).orderBy(desc(jobsTable.createdAt)).limit(1))[0] } : { kind: "new" as const, angleId: part.angleId ?? series.sourceAngleId, seriesPartId: part.id, slotId: slot.id };
     }
     if (slot.draftId) {
      const [draft] = await tx.select().from(draftsTable).where(eq(draftsTable.id, slot.draftId));
      const [job] = await tx.select().from(jobsTable).where(and(eq(jobsTable.draftId, slot.draftId), eq(jobsTable.kind, "build_brief"))).orderBy(desc(jobsTable.createdAt)).limit(1);
      return { kind: "ok" as const, draft, job };
    }
     if (!slot.angleId && slot.partId) {
       const [part] = await tx.select().from(seriesPartsTable).where(and(eq(seriesPartsTable.id, slot.partId), eq(seriesPartsTable.userId, userId))).limit(1);
       const [series] = part ? await tx.select().from(seriesTable).where(eq(seriesTable.id, part.seriesId)).limit(1) : [];
       return part && series ? { kind: "new" as const, angleId: series.sourceAngleId, seriesPartId: part.id, slotId: slot.id } : { kind: "missing" as const };
     }
     if (!slot.angleId) return { kind: slot.captureId ? "needs_angle" as const : "needs_capture" as const, captureId: slot.captureId };
     return { kind: "new" as const, angleId: slot.angleId, slotId: slot.id };
  });
  if (existing.kind !== "new") return existing;
  const { createOrQueueDraft } = await import("./draftCatalog");
   const result = await createOrQueueDraft(userId, existing.angleId, "seriesPartId" in existing ? existing.seriesPartId : undefined);
  if (!result) return { kind: "needs_angle" as const, captureId: null };
   await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`plan-slot:${userId}:${slotId}`}))`);
     await tx.update(planSlotsTable).set({ draftId: result.draft.id, status: "drafting", updatedAt: new Date() }).where(and(eq(planSlotsTable.id, existing.slotId), eq(planSlotsTable.userId, userId), isNull(planSlotsTable.draftId)));
  });
  return { kind: "ok" as const, draft: result.draft, job: result.job };
}
export async function getHome(userId: string) {
  const { plan, slots } = await getPlan(userId);
  const [profile] = await db.select({ timezone: usersTable.timezone }).from(usersTable).where(eq(usersTable.id, userId));
  const localParts = new Intl.DateTimeFormat("en-CA", { timeZone: profile?.timezone ?? "UTC", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hour12: false }).formatToParts(new Date());
  const local = Object.fromEntries(localParts.map((p) => [p.type, p.value]));
  const localToday = `${local.year}-${local.month}-${local.day}`;
  const localHour = Number(local.hour) % 24;
  const upcoming = (slots as Array<{ status: string; scheduledOn: string }>).filter((s) => s.status !== "skipped" && s.scheduledOn >= localToday).slice(0, 2);
  const day = new Date(`${localToday}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() - ((day.getUTCDay() + 6) % 7));
  const weekStart = day.toISOString().slice(0, 10);
  const [published] = await db.select({ count: sql<number>`count(*)::int` }).from(publicationsTable).where(and(eq(publicationsTable.userId, userId), sql`(${publicationsTable.publishedAt} AT TIME ZONE ${profile?.timezone ?? "UTC"})::date >= ${weekStart}::date`, sql`(${publicationsTable.publishedAt} AT TIME ZONE ${profile?.timezone ?? "UTC"})::date < (${weekStart}::date + 7)`));
  const [usedAngles] = await db.select({ count: sql<number>`count(distinct ${draftsTable.angleId})::int` }).from(publicationsTable).innerJoin(draftsTable, eq(draftsTable.id, publicationsTable.draftId)).innerJoin(anglesTable, eq(anglesTable.id, draftsTable.angleId)).where(and(eq(publicationsTable.userId, userId), sql`${anglesTable.status} <> 'dismissed'`, sql`(${publicationsTable.publishedAt} AT TIME ZONE ${profile?.timezone ?? "UTC"})::date >= ${weekStart}::date`, sql`(${publicationsTable.publishedAt} AT TIME ZONE ${profile?.timezone ?? "UTC"})::date < (${weekStart}::date + 7)`));
  const [angles] = await db.select({ count: sql<number>`count(*)::int` }).from(anglesTable).where(and(eq(anglesTable.userId, userId), inArray(anglesTable.status, ["proposed", "shortlisted", "written"])));
  const [thoughts] = await db.select({ count: sql<number>`count(*)::int` }).from(capturesTable).where(and(eq(capturesTable.userId, userId), eq(capturesTable.mode, "thought")));
  const [sourcesRead] = await db.select({ count: sql<number>`count(*)::int` }).from(sourcesTable).where(and(eq(sourcesTable.userId, userId), eq(sourcesTable.status, "read")));
  const [themesSupported] = await db.select({ count: sql<number>`count(distinct ${themesTable.id})::int` }).from(themesTable).innerJoin(themeEvidenceTable, eq(themeEvidenceTable.themeId, themesTable.id)).where(eq(themesTable.userId, userId));
  const [stories] = await db.select({ count: sql<number>`count(*)::int` }).from(capturesTable).where(and(eq(capturesTable.userId, userId), eq(capturesTable.mode, "story")));
  const [draftCount] = await db.select({ count: sql<number>`count(*)::int` }).from(draftsTable).where(eq(draftsTable.userId, userId));
  const recentPublications = await listPublicationSummaries(userId, 5);
  const shortlistedAngles = await db.select({ id: anglesTable.id, title: anglesTable.title, premise: anglesTable.premise, score: anglesTable.score, risk: anglesTable.risk }).from(anglesTable).where(and(eq(anglesTable.userId, userId), eq(anglesTable.status, "shortlisted"))).orderBy(desc(anglesTable.score), asc(anglesTable.title), asc(anglesTable.id)).limit(3);
  const [currentDraft] = await db.select({ id: draftsTable.id, title: draftsTable.title, status: draftsTable.status, updatedAt: draftsTable.updatedAt }).from(draftsTable).where(and(eq(draftsTable.userId, userId), inArray(draftsTable.status, ["in_progress", "ready"]))).orderBy(desc(draftsTable.updatedAt), desc(draftsTable.id)).limit(1);
  const [user] = await db.select({ weeklyPostTarget: usersTable.weeklyPostTarget, displayName: usersTable.displayName }).from(usersTable).where(eq(usersTable.id, userId));
  const activeSlots = slots as Array<{ weekIndex: number; weekTheme: string }>;
  return { greeting: `${localHour < 12 ? "Good morning" : localHour < 18 ? "Good afternoon" : "Good evening"}${user?.displayName ? `, ${user.displayName}` : ""}`, plan, nextSlots: upcoming, recentPublications, weeklyPublicationProgress: Number(published?.count ?? 0), weeklyPublicationTarget: user?.weeklyPostTarget ?? 3, catalogCount: Number(thoughts?.count ?? 0) + Number(stories?.count ?? 0) + Number(angles?.count ?? 0) + Number(draftCount?.count ?? 0), sourcesRead: Number(sourcesRead?.count ?? 0), themesSupported: Number(themesSupported?.count ?? 0), anglesFound: Number(angles?.count ?? 0), anglesUsed: Number(usedAngles?.count ?? 0), currentDraft: currentDraft ?? null, shortlistedAngles, weekThemes: activeSlots.filter((s) => s.weekIndex === 0 || s.weekIndex === 1).map((s) => s.weekTheme).filter((v, i, a) => a.indexOf(v) === i).slice(0, 2) };
}
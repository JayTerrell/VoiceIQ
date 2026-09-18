import { anglesTable, db, capturesTable, workspacesTable, draftsTable } from "@workspace/db";
import { and, desc, eq, lt, or, sql, type SQL } from "drizzle-orm";
import { listCatalogAngles } from "./angleCatalog";

const previewLength = 280;
const maxPageSize = 50;
type CatalogTab = "thoughts" | "stories" | "angles" | "drafts";

export class CaptureConflictError extends Error {}

function titleFromBody(body: string) {
  const normalized = body.trim().replace(/\s+/g, " ");
  return normalized.length <= 80 ? normalized : `${normalized.slice(0, 77)}…`;
}

function encodeCursor(createdAt: Date, id: string) {
  return Buffer.from(JSON.stringify({ createdAt: createdAt.toISOString(), id }), "utf8").toString("base64url");
}

function decodeCursor(cursor?: string) {
  if (!cursor) return undefined;
  try {
    const parsed = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8")) as { createdAt?: string; id?: string };
    const createdAt = parsed.createdAt ? new Date(parsed.createdAt) : null;
    if (!createdAt || Number.isNaN(createdAt.valueOf()) || !parsed.id) throw new Error("Invalid cursor");
    return { createdAt, id: parsed.id };
  } catch {
    throw new Error("Invalid catalog cursor.");
  }
}

function toCaptureResponse(capture: typeof capturesTable.$inferSelect) {
  return {
    ...capture,
    bodyPreview: capture.body.length > previewLength ? `${capture.body.slice(0, previewLength - 1)}…` : capture.body,
  };
}

export async function createCapture(userId: string, input: {
  mode: "thought" | "story";
  title?: string;
  body: string;
  inputKind?: "typed" | "voice" | "imported";
  audioKey?: string | null;
  transcript?: string | null;
  occurredOn?: Date | string | null;
  saveIntent?: "save" | "later";
  idempotencyKey?: string;
}) {
  const body = input.body;
  if (!body.trim()) throw new Error("Capture body cannot be blank.");
  const status = input.saveIntent === "later" && input.mode === "story" && body.trim().length < 200
    ? "incomplete"
    : input.mode === "story" && body.trim().length < 200 && input.saveIntent !== "save"
      ? "incomplete"
      : "draft";
  const values = {
    userId,
    mode: input.mode,
    title: input.title?.trim() || titleFromBody(body),
    body,
    inputKind: input.inputKind ?? "typed",
    audioKey: input.audioKey ?? null,
    transcript: input.transcript ?? null,
    occurredOn: input.occurredOn instanceof Date ? input.occurredOn.toISOString().slice(0, 10) : input.occurredOn ?? null,
    status,
    idempotencyKey: input.idempotencyKey ?? null,
  } as const;
  const [created] = await db.insert(capturesTable).values(values).onConflictDoNothing({
    target: [capturesTable.userId, capturesTable.idempotencyKey],
  }).returning();
  if (created) return toCaptureResponse(created);
  if (input.idempotencyKey) {
    const [existing] = await db.select().from(capturesTable).where(and(
      eq(capturesTable.userId, userId),
      eq(capturesTable.idempotencyKey, input.idempotencyKey),
    )).limit(1);
    if (existing) return toCaptureResponse(existing);
  }
  throw new Error("Unable to create capture.");
}

export async function getCapture(userId: string, id: string) {
  const [capture] = await db.select().from(capturesTable).where(and(
    eq(capturesTable.id, id),
    eq(capturesTable.userId, userId),
  )).limit(1);
  return capture ? toCaptureResponse(capture) : null;
}

export async function updateCapture(userId: string, id: string, input: {
  mode?: "thought" | "story";
  title?: string;
  body?: string;
  inputKind?: "typed" | "voice" | "imported";
  audioKey?: string | null;
  transcript?: string | null;
  occurredOn?: Date | string | null;
  saveIntent?: "save" | "later";
}) {
  const [current] = await db.select({ mode: capturesTable.mode, body: capturesTable.body })
    .from(capturesTable)
    .where(and(eq(capturesTable.id, id), eq(capturesTable.userId, userId)))
    .limit(1);
  if (!current) return null;
  const mode = input.mode ?? current.mode;
  const body = input.body ?? current.body;
  const status = mode === "thought"
    ? "draft"
    : input.saveIntent === "save" || body.trim().length >= 200
      ? "draft"
      : "incomplete";
  const changes: Partial<typeof capturesTable.$inferInsert> = {
    ...(input.title !== undefined ? { title: input.title.trim() || titleFromBody(body) } : {}),
    ...(input.body !== undefined ? { body } : {}),
    ...(input.mode !== undefined ? { mode } : {}),
    ...(input.inputKind !== undefined ? { inputKind: input.inputKind } : {}),
    ...(input.audioKey !== undefined ? { audioKey: input.audioKey } : {}),
    ...(input.transcript !== undefined ? { transcript: input.transcript } : {}),
    ...(input.occurredOn !== undefined ? { occurredOn: input.occurredOn instanceof Date ? input.occurredOn.toISOString().slice(0, 10) : input.occurredOn } : {}),
  };
  if (input.body !== undefined && !body.trim()) throw new Error("Capture body cannot be blank.");
  changes.status = status;
  const modePredicate = input.mode === "thought" ? eq(capturesTable.mode, "thought") : undefined;
  const [updated] = await db.update(capturesTable).set(changes).where(and(
    eq(capturesTable.id, id),
    eq(capturesTable.userId, userId),
    ...(modePredicate ? [modePredicate] : []),
  )).returning();
  if (updated) return toCaptureResponse(updated);
  const [conflict] = await db.select({ mode: capturesTable.mode }).from(capturesTable).where(and(
    eq(capturesTable.id, id),
    eq(capturesTable.userId, userId),
  )).limit(1);
  if (conflict && input.mode === "thought" && conflict.mode === "story") {
    throw new CaptureConflictError("Story captures cannot be demoted to thoughts.");
  }
  return null;
}

async function migrateLegacyWorkspaceCaptures(userId: string) {
  const [workspace] = await db.select({ id: workspacesTable.id, data: workspacesTable.data })
    .from(workspacesTable)
    .where(eq(workspacesTable.userId, userId))
    .limit(1);
  if (!workspace) return;
  const captures = (workspace.data as { captures?: unknown }).captures;
  if (!Array.isArray(captures)) return;
  for (const candidate of captures) {
    if (!candidate || typeof candidate !== "object") continue;
    const legacy = candidate as Record<string, unknown>;
    const legacyId = typeof legacy.id === "string" ? legacy.id : "";
    const body = typeof legacy.body === "string" ? legacy.body : "";
    if (!legacyId || legacyId === "night-drive" || !body.trim()) continue;
    const mode = legacy.kind === "Story" ? "story" : legacy.kind === "Thought" ? "thought" : null;
    if (!mode) continue;
    const createdAtValue = typeof legacy.createdAt === "string" ? new Date(legacy.createdAt) : null;
    const createdAt = createdAtValue && !Number.isNaN(createdAtValue.valueOf()) ? createdAtValue : new Date();
    await db.insert(capturesTable).values({
      userId,
      mode,
      title: typeof legacy.title === "string" && legacy.title.trim() ? legacy.title.trim() : titleFromBody(body),
      body,
      inputKind: "typed",
      status: mode === "story" && body.trim().length < 200 ? "incomplete" : "draft",
      idempotencyKey: `legacy-workspace:${legacyId}`,
      createdAt,
      updatedAt: createdAt,
    }).onConflictDoNothing({
      target: [capturesTable.userId, capturesTable.idempotencyKey],
    });
  }
}

export async function getCatalog(userId: string, tab: CatalogTab, cursor: string | undefined, requestedLimit: number) {
  await migrateLegacyWorkspaceCaptures(userId);
  const limit = Math.min(Math.max(requestedLimit || 20, 1), maxPageSize);
  const [draftTotal] = await db.select({ count: sql<number>`count(*)::int` }).from(draftsTable).where(eq(draftsTable.userId, userId));
  if (tab === "drafts") {
    const key = cursor ? JSON.parse(Buffer.from(cursor, "base64url").toString("utf8")) as { lastOpenedAt: string; updatedAt: string; id: string } : null;
    const rows = await db.select({ draft: draftsTable, angle: anglesTable, captureId: capturesTable.id }).from(draftsTable)
      .innerJoin(anglesTable, eq(anglesTable.id, draftsTable.angleId)).innerJoin(capturesTable, eq(capturesTable.id, anglesTable.captureId))
      .where(eq(draftsTable.userId, userId)).orderBy(desc(draftsTable.lastOpenedAt), desc(draftsTable.updatedAt), desc(draftsTable.id));
    const filtered = key ? rows.filter(({ draft }) => {
      const lo = draft.lastOpenedAt?.toISOString() ?? ""; const klo = key.lastOpenedAt ?? "";
      return lo < klo || (lo === klo && (draft.updatedAt.toISOString() < key.updatedAt || (draft.updatedAt.toISOString() === key.updatedAt && draft.id < key.id)));
    }) : rows;
    const page = filtered.slice(0, limit + 1), items = page.slice(0, limit), last = items.at(-1)?.draft, hasMore = page.length > limit;
    const counts = await catalogCounts(userId, Number(draftTotal?.count ?? 0));
    return { tab, items: items.map(({ draft, angle, captureId }) => ({ ...draft, completeness: Number(draft.completeness), captureId, bodyPreview: draft.body.slice(0, 280), angleTitle: angle.title })), counts, totalCount: counts.thoughts + counts.stories + counts.angles + counts.drafts, nextCursor: hasMore && last ? Buffer.from(JSON.stringify({ lastOpenedAt: last.lastOpenedAt?.toISOString() ?? "", updatedAt: last.updatedAt.toISOString(), id: last.id })).toString("base64url") : null, hasMore };
  }
  if (tab === "angles") {
    const [angles, captureCounts] = await Promise.all([
      listCatalogAngles(userId, cursor, limit),
      db.select({ mode: capturesTable.mode, count: sql<number>`count(*)::int` }).from(capturesTable)
        .where(and(eq(capturesTable.userId, userId), sql`${capturesTable.status} <> 'archived'`)).groupBy(capturesTable.mode),
    ]);
    const counts = await catalogCounts(userId, Number(draftTotal?.count ?? 0), angles.total);
    for (const row of captureCounts) counts[row.mode === "thought" ? "thoughts" : "stories"] = row.count;
    return { tab, items: angles.items, counts, totalCount: counts.thoughts + counts.stories + counts.angles + counts.drafts, nextCursor: angles.nextCursor, hasMore: angles.hasMore };
  }
  const decoded = decodeCursor(cursor);
  const tabMode = tab === "thoughts" ? "thought" : tab === "stories" ? "story" : undefined;
  const filters: SQL[] = [eq(capturesTable.userId, userId), sql`${capturesTable.status} <> 'archived'`];
  if (tabMode) filters.push(eq(capturesTable.mode, tabMode));
  if (decoded) filters.push(or(
    lt(capturesTable.createdAt, decoded.createdAt),
    and(eq(capturesTable.createdAt, decoded.createdAt), lt(capturesTable.id, decoded.id)),
  )!);
  const rows = tabMode
    ? await db.select().from(capturesTable).where(and(...filters)).orderBy(desc(capturesTable.createdAt), desc(capturesTable.id)).limit(limit + 1)
    : [];
  const hasMore = rows.length > limit;
  const items = rows.slice(0, limit);
  const countRows = await db.select({
    mode: capturesTable.mode,
    count: sql<number>`count(*)::int`,
  }).from(capturesTable).where(and(eq(capturesTable.userId, userId), sql`${capturesTable.status} <> 'archived'`)).groupBy(capturesTable.mode);
  const [angleCount] = await db.select({ count: sql<number>`count(*)::int` }).from(anglesTable)
    .where(and(eq(anglesTable.userId, userId), sql`${anglesTable.status} <> 'dismissed'`));
  const counts = await catalogCounts(userId, Number(draftTotal?.count ?? 0), Number(angleCount?.count ?? 0));
  for (const row of countRows) counts[row.mode === "thought" ? "thoughts" : "stories"] = row.count;
  const next = hasMore && items.at(-1) ? encodeCursor(items.at(-1)!.createdAt, items.at(-1)!.id) : null;
  return { tab, items: items.map(toCaptureResponse), counts, totalCount: counts.thoughts + counts.stories + counts.angles + counts.drafts, nextCursor: next, hasMore };
}

async function catalogCounts(userId: string, drafts: number, angleCount?: number) {
  const rows = await db.select({ mode: capturesTable.mode, count: sql<number>`count(*)::int` }).from(capturesTable).where(and(eq(capturesTable.userId, userId), sql`${capturesTable.status} <> 'archived'`)).groupBy(capturesTable.mode);
  if (angleCount === undefined) {
    const [result] = await db.select({ count: sql<number>`count(*)::int` }).from(anglesTable)
      .where(and(eq(anglesTable.userId, userId), sql`${anglesTable.status} <> 'dismissed'`));
    angleCount = Number(result?.count ?? 0);
  }
  return { thoughts: Number(rows.find((r) => r.mode === "thought")?.count ?? 0), stories: Number(rows.find((r) => r.mode === "story")?.count ?? 0), angles: angleCount, drafts };
}
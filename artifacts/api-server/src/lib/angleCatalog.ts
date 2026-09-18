import { createHash } from "crypto";
import { and, desc, eq, inArray, ne, or, lt, sql } from "drizzle-orm";
import {
  angleEvidenceTable,
  anglesTable,
  capturesTable,
  db,
  evidenceTable,
  generationsTable,
  jobsTable,
} from "@workspace/db";
import { queueAngleJob, queueCaptureExtractionJob } from "./angleWorker";

function hashBody(body: string) {
  return createHash("sha256").update(body).digest("hex");
}

export async function queueCaptureAngles(userId: string, captureId: string) {
  const [capture] = await db.select().from(capturesTable).where(and(eq(capturesTable.id, captureId), eq(capturesTable.userId, userId))).limit(1);
  if (!capture) return { kind: "not_found" as const };
  if (capture.mode !== "story" || !capture.body.trim()) return { kind: "ineligible" as const };
  const [active] = await db.select().from(jobsTable).where(and(eq(jobsTable.userId, userId), eq(jobsTable.captureId, captureId), eq(jobsTable.kind, "find_angles"), inArray(jobsTable.status, ["queued", "running"]))).limit(1);
  if (active) {
    queueAngleJob(active.id);
    return { kind: "queued" as const, job: active };
  }
  const currentHash = hashBody(capture.body);
  const needsExtraction = capture.evidenceBodyHash !== currentHash;
  const result = await db.transaction(async (tx) => {
    let extractionJob;
    if (needsExtraction) {
      const [generation] = await tx.insert(generationsTable).values({
        userId, kind: "capture_extraction", inputRef: captureId, promptVersion: "capture-evidence-v1", model: "gpt-5.4-mini",
      }).returning();
      [extractionJob] = await tx.insert(jobsTable).values({
        userId, kind: "extract_capture", captureId, generationId: generation.id,
      }).returning();
    }
    const [generation] = await tx.insert(generationsTable).values({
      userId, kind: "angle_generation", inputRef: captureId, promptVersion: "angles-evidence-v1", model: "gpt-5.4-mini",
    }).returning();
    const [job] = await tx.insert(jobsTable).values({
      userId, kind: "find_angles", captureId, generationId: generation.id,
    }).returning();
    await tx.update(capturesTable).set({ status: "processing" }).where(eq(capturesTable.id, captureId));
    return { job, extractionJob };
  });
  if (result.extractionJob) queueCaptureExtractionJob(result.extractionJob.id);
  queueAngleJob(result.job.id);
  return { kind: "queued" as const, job: result.job };
}

export async function listCaptureAngles(userId: string, captureId: string) {
  const rows = await db.select({
    angle: anglesTable,
    evidence: evidenceTable,
    role: angleEvidenceTable.role,
  }).from(anglesTable)
    .leftJoin(angleEvidenceTable, eq(angleEvidenceTable.angleId, anglesTable.id))
    .leftJoin(evidenceTable, eq(evidenceTable.id, angleEvidenceTable.evidenceId))
    .where(and(eq(anglesTable.userId, userId), eq(anglesTable.captureId, captureId), ne(anglesTable.status, "dismissed")))
    .orderBy(desc(anglesTable.status), desc(anglesTable.score), desc(anglesTable.createdAt));
  const byId = new Map<string, any>();
  for (const row of rows) {
    let item = byId.get(row.angle.id);
    if (!item) {
      item = { ...row.angle, score: Number(row.angle.score), evidence: [] };
      byId.set(row.angle.id, item);
    }
    if (row.evidence) item.evidence.push({
      id: row.evidence.id, statement: row.evidence.statement, quote: row.evidence.quote,
      locator: row.evidence.locator, role: row.role, title: row.evidence.sourceId ? "Background source" : "Capture evidence",
      confidence: Number(row.evidence.confidence),
    });
  }
  return [...byId.values()];
}

export async function listCatalogAngles(userId: string, cursor: string | undefined, limit: number) {
  const rows = await db.select({
    angle: anglesTable,
    evidence: evidenceTable,
    role: angleEvidenceTable.role,
  }).from(anglesTable)
    .leftJoin(angleEvidenceTable, eq(angleEvidenceTable.angleId, anglesTable.id))
    .leftJoin(evidenceTable, eq(evidenceTable.id, angleEvidenceTable.evidenceId))
    .where(and(eq(anglesTable.userId, userId), ne(anglesTable.status, "dismissed")))
    .orderBy(desc(sql`case when ${anglesTable.status} = 'shortlisted' then 1 else 0 end`), desc(anglesTable.score), desc(anglesTable.createdAt), desc(anglesTable.id));
  const byId = new Map<string, any>();
  for (const row of rows) {
    let item = byId.get(row.angle.id);
    if (!item) {
      item = { ...row.angle, score: Number(row.angle.score), evidence: [] };
      byId.set(row.angle.id, item);
    }
    if (row.evidence) item.evidence.push({ id: row.evidence.id, statement: row.evidence.statement, quote: row.evidence.quote, locator: row.evidence.locator, role: row.role, title: row.evidence.sourceId ? "Background source" : "Capture evidence", confidence: Number(row.evidence.confidence) });
  }
  const all = [...byId.values()];
  let start = 0;
  if (cursor) {
    try {
      const key = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8")) as { shortlisted: number; score: string; createdAt: string; id: string };
      const createdAt = new Date(key.createdAt);
      const score = Number(key.score);
      if (!Number.isFinite(score) || Number.isNaN(createdAt.valueOf()) || (key.shortlisted !== 0 && key.shortlisted !== 1) || !key.id) throw new Error("Invalid angle catalog cursor.");
      const cursorTime = createdAt.valueOf();
      start = all.findIndex((item) => {
        const rank = item.status === "shortlisted" ? 1 : 0;
        const itemTime = new Date(item.createdAt).valueOf();
        return rank < key.shortlisted
          || (rank === key.shortlisted && (Number(item.score) < score
            || (Number(item.score) === score && (itemTime < cursorTime
              || (itemTime === cursorTime && item.id < key.id)))));
      });
      if (start < 0) start = all.length;
    } catch { throw new Error("Invalid angle catalog cursor."); }
  }
  const items = all.slice(start, start + limit);
  const hasMore = start + limit < all.length;
  const last = items.at(-1);
  const nextCursor = hasMore && last ? Buffer.from(JSON.stringify({
    shortlisted: last.status === "shortlisted" ? 1 : 0, score: String(last.score), createdAt: last.createdAt.toISOString(), id: last.id,
  }), "utf8").toString("base64url") : null;
  return { items, nextCursor, hasMore, total: all.length };
}

export async function dismissAngle(userId: string, angleId: string, reason: string) {
  const [angle] = await db.update(anglesTable).set({ status: "dismissed", dismissedReason: reason, updatedAt: new Date() }).where(and(eq(anglesTable.id, angleId), eq(anglesTable.userId, userId))).returning();
  if (!angle) return null;
  const [capture] = await db.select({ id: anglesTable.captureId }).from(anglesTable).where(eq(anglesTable.id, angleId)).limit(1);
  const angles = capture ? await listCaptureAngles(userId, capture.id) : [];
  return angles.find((item) => item.id === angleId) ?? { ...angle, score: Number(angle.score), evidence: [] };
}

export function toAngleJobResponse(job: typeof jobsTable.$inferSelect) {
  return {
    id: job.id, kind: job.kind, sourceId: job.sourceId, captureId: job.captureId,
    generationId: job.generationId, status: job.status, attempts: job.attempts,
    error: job.error, createdAt: job.createdAt,
  };
}

export async function getCaptureAnglesStatus(userId: string, captureId: string) {
  const [job] = await db.select().from(jobsTable).where(and(
    eq(jobsTable.userId, userId), eq(jobsTable.captureId, captureId), eq(jobsTable.kind, "find_angles"),
  )).orderBy(desc(jobsTable.createdAt)).limit(1);
  return { angles: await listCaptureAngles(userId, captureId), latestJob: job ? toAngleJobResponse(job) : null };
}
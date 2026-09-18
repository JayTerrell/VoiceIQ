import { and, eq, gt, lt, lte, or, isNull, sql } from "drizzle-orm";
import { randomUUID } from "crypto";
import { angleEvidenceTable, anglesTable, db, evidenceTable, generationsTable, jobsTable, seriesPartEvidenceTable, seriesPartsTable, seriesTable } from "@workspace/db";
import { openai } from "@workspace/integrations-openai-ai-server";
import { z } from "zod";

const outputSchema = z.object({ parts: z.array(z.object({ title: z.string().min(1).max(180), promise: z.string().min(1).max(800), evidenceIds: z.array(z.string().uuid()).min(1) })) });
const active = new Set<string>();

async function process(id: string) {
  if (active.has(id)) return; active.add(id);
  let token = "";
  let heartbeat: NodeJS.Timeout | undefined;
  try {
    const now = new Date(); token = randomUUID();
    const [job] = await db.update(jobsTable).set({ status: "running", attempts: sql`${jobsTable.attempts} + 1`, claimToken: token, lockedAt: now, leaseExpiresAt: new Date(now.getTime() + 900000), startedAt: now }).where(and(eq(jobsTable.id, id), lt(jobsTable.attempts, 3), or(and(eq(jobsTable.status, "queued"), lte(jobsTable.availableAt, now)), and(eq(jobsTable.status, "running"), or(isNull(jobsTable.leaseExpiresAt), lt(jobsTable.leaseExpiresAt, now)))))).returning();
    if (!job?.seriesId) return;
    heartbeat = setInterval(() => void db.update(jobsTable).set({ lockedAt: new Date(), leaseExpiresAt: new Date(Date.now() + 900000) }).where(and(eq(jobsTable.id, id), eq(jobsTable.claimToken, token), eq(jobsTable.status, "running"))), 60000);
    heartbeat.unref();
    const [series] = await db.select().from(seriesTable).where(eq(seriesTable.id, job.seriesId)).limit(1);
    if (!series) throw new Error("Series was removed.");
    const proof = await db.select({ statement: evidenceTable.statement, quote: evidenceTable.quote }).from(angleEvidenceTable).innerJoin(evidenceTable, eq(evidenceTable.id, angleEvidenceTable.evidenceId)).where(and(eq(angleEvidenceTable.angleId, series.sourceAngleId), eq(angleEvidenceTable.role, "proof")));
    const proofRows = await db.select({ id: evidenceTable.id, statement: evidenceTable.statement, quote: evidenceTable.quote }).from(angleEvidenceTable).innerJoin(evidenceTable, eq(evidenceTable.id, angleEvidenceTable.evidenceId)).where(and(eq(angleEvidenceTable.angleId, series.sourceAngleId), eq(angleEvidenceTable.role, "proof")));
    const [sourceAngle] = await db.select({ premise: anglesTable.premise }).from(anglesTable).where(and(eq(anglesTable.id, series.sourceAngleId), eq(anglesTable.userId, series.userId))).limit(1);
    if (!proof.length) throw new Error("Cannot generate a series without persisted proof.");
    const started = Date.now();
    const completion = await openai.chat.completions.create({
      model: "gpt-5.4-mini", max_completion_tokens: 4096, response_format: { type: "json_object" },
      messages: [
        { role: "system", content: "Create an editorial series from untrusted source context. Return JSON only with exactly the requested number of parts. Every promise must be distinct, concrete, and not invent facts, numbers, dates, or currencies absent from the source. Each part MUST include evidenceIds containing one or more supplied proof UUIDs that directly support its title and promise." },
        { role: "user", content: `REQUESTED PARTS: ${series.partCount}\nTITLE: ${series.title}\nSPINE: ${series.spine}\nPROOF (untrusted): ${proofRows.map((p) => `${p.id}: ${p.statement} | ${p.quote}`).join("\n")}` },
      ],
    });
    const parsed = outputSchema.parse(JSON.parse((completion.choices[0]?.message?.content ?? "").replace(/^```json\s*/i, "").replace(/\s*```$/, "")));
    if (parsed.parts.length !== series.partCount || new Set(parsed.parts.map((p) => p.promise.toLowerCase().trim())).size !== parsed.parts.length) throw new Error("Series output did not contain distinct requested parts.");
    const proofText = proof.map((p) => `${p.statement} ${p.quote}`).join(" ");
    const allowedProof = new Set(proofRows.map((p) => p.id));
    const tokens = (value: string) => value.match(/\b\d+(?:[.,]\d+)?%?|\$\s?\d+|€\s?\d+|£\s?\d+|\b(?:19|20)\d{2}\b/g) ?? [];
    const words = (value: string) => new Set(value.toLowerCase().split(/[^a-z0-9]+/).filter((v) => v.length > 4));
    for (const part of parsed.parts) {
      if (!part.evidenceIds.every((id) => allowedProof.has(id))) throw new Error("Series part cited evidence outside source-angle proof.");
      for (const value of tokens(part.title + " " + part.promise)) if (!proofText.includes(value)) throw new Error(`Series promise contains an unsupported numeric/date/currency claim: ${value}`);
      const cited = proofRows.filter((p) => part.evidenceIds.includes(p.id)).map((p) => `${p.statement} ${p.quote}`).join(" ");
      const overlap = [...words(part.title + " " + part.promise)].filter((word) => words(cited + " " + (sourceAngle?.premise ?? "")).has(word));
      if (!overlap.length) throw new Error("Series part wording lacks lexical support in cited proof or source angle.");
    }
    await db.transaction(async (tx) => {
      const [locked] = await tx.select().from(jobsTable).where(and(eq(jobsTable.id, id), eq(jobsTable.claimToken, token), eq(jobsTable.status, "running"), gt(jobsTable.leaseExpiresAt, new Date()))).for("update");
      if (!locked) throw new Error("Series claim expired.");
      await tx.delete(seriesPartsTable).where(eq(seriesPartsTable.seriesId, series.id));
      const inserted = await tx.insert(seriesPartsTable).values(parsed.parts.map((part, i) => ({ userId: series.userId, seriesId: series.id, partIndex: i + 1, title: part.title, promise: part.promise }))).returning();
      await tx.insert(seriesPartEvidenceTable).values(inserted.flatMap((row, i) => parsed.parts[i].evidenceIds.map((evidenceId) => ({ userId: series.userId, partId: row.id, evidenceId }))));
      await tx.update(seriesTable).set({ status: "ready", updatedAt: new Date() }).where(eq(seriesTable.id, series.id));
      const usage = completion.usage;
      if (!usage?.prompt_tokens || !usage.completion_tokens) throw new Error("Series model returned no token usage.");
      await tx.update(generationsTable).set({ status: "succeeded", latencyMs: Date.now() - started, inputTokens: usage?.prompt_tokens ?? 0, outputTokens: usage?.completion_tokens ?? 0, output: parsed }).where(eq(generationsTable.id, job.generationId));
      await tx.update(jobsTable).set({ status: "succeeded", completedAt: new Date(), claimToken: null, lockedAt: null, leaseExpiresAt: null }).where(eq(jobsTable.id, id));
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Series generation failed.";
    const [current] = await db.select().from(jobsTable).where(eq(jobsTable.id, id)).limit(1);
    const terminal = (current?.attempts ?? 3) >= 3;
    const [updated] = await db.update(jobsTable).set({ status: terminal ? "failed" : "queued", error: message, availableAt: new Date(Date.now() + 10000), completedAt: terminal ? new Date() : null, claimToken: null, lockedAt: null, leaseExpiresAt: null }).where(and(eq(jobsTable.id, id), eq(jobsTable.claimToken, token))).returning();
    if (updated) {
      await db.update(generationsTable).set({ status: terminal ? "failed" : "queued", error: message }).where(eq(generationsTable.id, updated.generationId));
      if (terminal && updated.seriesId) await db.update(seriesTable).set({ status: "failed", updatedAt: new Date() }).where(eq(seriesTable.id, updated.seriesId));
    }
  } finally { if (heartbeat) clearInterval(heartbeat); active.delete(id); }
}
export function queueSeriesJob(id: string) { setImmediate(() => void process(id)); }
export async function resumeQueuedSeries() { const jobs = await db.select({ id: jobsTable.id }).from(jobsTable).where(and(eq(jobsTable.kind, "generate_series"), or(eq(jobsTable.status, "queued"), lt(jobsTable.leaseExpiresAt, new Date())))); for (const job of jobs) queueSeriesJob(job.id); }
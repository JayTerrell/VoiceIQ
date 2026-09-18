import { and, eq, gte, inArray, isNull, lt, lte, or } from "drizzle-orm";
import { db, generationsTable, jobsTable, plansTable } from "@workspace/db";
import { resumeQueuedExtractions } from "./extractionWorker";
import { queueAngleJob } from "./angleWorker";
import { queueBriefJob } from "./briefWorker";
import { resumeQueuedPlans, queuePlanJob } from "./planWorker";

let scheduled = false;
export async function resumeAllJobs() {
  await resumeQueuedExtractions();
  await resumeQueuedPlans();
  const now = new Date();
  const expired = await db.select().from(jobsTable).where(and(eq(jobsTable.status, "running"), or(isNull(jobsTable.leaseExpiresAt), lt(jobsTable.leaseExpiresAt, now))));
  for (const job of expired) {
    if (job.attempts >= 3) {
      await db.transaction(async (tx) => {
        const [done] = await tx.update(jobsTable).set({ status: "failed", completedAt: new Date(), error: "Job stopped after three attempts.", claimToken: null, lockedAt: null, leaseExpiresAt: null }).where(and(eq(jobsTable.id, job.id), eq(jobsTable.status, "running"), gte(jobsTable.attempts, 3))).returning();
        if (done) await tx.update(generationsTable).set({ status: "failed", error: done.error }).where(eq(generationsTable.id, done.generationId));
        if (done?.planId) await tx.update(plansTable).set({ status: "failed", updatedAt: new Date() }).where(and(eq(plansTable.id, done.planId), eq(plansTable.status, "pending")));
      });
    } else if (job.kind === "find_angles") queueAngleJob(job.id);
    else if (job.kind === "build_brief") queueBriefJob(job.id);
    else if (job.kind === "generate_plan") queuePlanJob(job.id);
  }
  const queued = await db.select().from(jobsTable).where(and(inArray(jobsTable.kind, ["find_angles", "build_brief", "generate_plan"]), eq(jobsTable.status, "queued"), lt(jobsTable.attempts, 3), lte(jobsTable.availableAt, now)));
  for (const job of queued) job.kind === "find_angles" ? queueAngleJob(job.id) : job.kind === "build_brief" ? queueBriefJob(job.id) : queuePlanJob(job.id);
}
export function startJobScheduler() {
  if (scheduled) return;
  scheduled = true;
  void resumeAllJobs();
  setInterval(() => void resumeAllJobs(), 30_000).unref();
}
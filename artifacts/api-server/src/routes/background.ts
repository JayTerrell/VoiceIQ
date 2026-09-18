import { Router, type IRouter } from "express";
import { and, eq } from "drizzle-orm";
import {
  CreateSourceBody,
  CreateSourceResponse,
  GetBackgroundResponse,
  GetJobParams,
  GetJobResponse,
  RetrySourceParams,
  RetrySourceResponse,
} from "@workspace/api-zod";
import { db, jobsTable } from "@workspace/db";
import { requireAuth } from "../middlewares/auth";
import { getOrCreateUser } from "../lib/users";
import {
  createCatalogSource,
  ensureOnboardingSource,
  getBackgroundCatalog,
  retryCatalogSource,
  toJobResponse,
} from "../lib/sourceCatalog";
import { queueExtraction } from "../lib/extractionWorker";

const router: IRouter = Router();
router.use(["/background", "/sources", "/jobs"], requireAuth);

router.get("/background", async (_req, res): Promise<void> => {
  const user = await getOrCreateUser(res.locals.clerkUserId as string);
  const migratedJob = await ensureOnboardingSource(user);
  if (migratedJob) queueExtraction(migratedJob.id);
  res.json(GetBackgroundResponse.parse(await getBackgroundCatalog(user.id)));
});

router.post("/sources", async (req, res): Promise<void> => {
  const parsed = CreateSourceBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const user = await getOrCreateUser(res.locals.clerkUserId as string);
  try {
    const { source, job } = await createCatalogSource(user.id, parsed.data);
    const catalog = await getBackgroundCatalog(user.id);
    const catalogSource = catalog.sources.find((item) => item.id === source.id);
    if (!catalogSource) throw new Error("Unable to read the created source.");
    queueExtraction(job.id);
    res.status(201).json(CreateSourceResponse.parse({
      source: catalogSource,
      job: toJobResponse(job),
    }));
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to create source.";
    res.status(400).json({ error: message });
  }
});

router.post("/sources/:sourceId/retry", async (req, res): Promise<void> => {
  const parsed = RetrySourceParams.safeParse(req.params);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const user = await getOrCreateUser(res.locals.clerkUserId as string);
  const job = await retryCatalogSource(user.id, parsed.data.sourceId);
  if (!job) {
    res.status(404).json({ error: "Source not found." });
    return;
  }
  queueExtraction(job.id);
  res.status(202).json(RetrySourceResponse.parse(toJobResponse(job)));
});

router.get("/jobs/:jobId", async (req, res): Promise<void> => {
  const parsed = GetJobParams.safeParse(req.params);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const user = await getOrCreateUser(res.locals.clerkUserId as string);
  const [job] = await db.select().from(jobsTable).where(
    and(eq(jobsTable.id, parsed.data.jobId), eq(jobsTable.userId, user.id)),
  ).limit(1);
  if (!job) {
    res.status(404).json({ error: "Job not found." });
    return;
  }
  res.json(GetJobResponse.parse(toJobResponse(job)));
});

export default router;
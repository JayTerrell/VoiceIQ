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
import { db, jobsTable, sourcesTable } from "@workspace/db";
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
import { ObjectStorageService } from "../lib/objectStorage";
import { listRepositories, verifyRepositoryChoiceSlugs } from "../lib/repositoryIngestion";
import { canonicalizeUrl } from "../lib/linkParser";

const router: IRouter = Router();
const storage = new ObjectStorageService();
router.use(["/background", "/sources", "/jobs", "/repositories"], requireAuth);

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
  if (parsed.data.kind === "external_link" || parsed.data.kind === "repository") {
    res.status(400).json({ error: "Use the dedicated link or repository source endpoint." });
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

router.post("/sources/link", async (req, res): Promise<void> => {
  const body = req.body as { title?: string; url?: string; idempotencyKey?: string };
  if (!body.url || typeof body.url !== "string" || body.url.length > 2048) {
    res.status(422).json({ error: "A valid URL is required.", failureCode: "invalid_url", pasteTextSuggested: true });
    return;
  }
  const user = await getOrCreateUser(res.locals.clerkUserId as string);
  try {
    const canonicalUrl = await canonicalizeUrl(body.url);
    const result = await createCatalogSource(user.id, {
      kind: "external_link", title: String(body.title || canonicalUrl).slice(0, 180), url: canonicalUrl,
      idempotencyKey: body.idempotencyKey || `link:${canonicalUrl}`, deferAcquisition: true,
    });
    queueExtraction(result.job.id);
    const catalog = await getBackgroundCatalog(user.id);
    const source = catalog.sources.find((item) => item.id === result.source.id);
    res.status(202).json(CreateSourceResponse.parse({ source, job: toJobResponse(result.job) }));
  } catch (error) {
    res.status(422).json({ error: error instanceof Error ? error.message : "Unable to queue link.", failureCode: "link_unreadable", pasteTextSuggested: true });
  }
});

router.get("/repositories", async (_req, res): Promise<void> => {
  try {
    res.json({ repositories: await listRepositories() });
  } catch {
    res.status(502).json({ error: "GitHub connection unavailable.", failureCode: "connector_unavailable" });
  }
});

router.post("/sources/repository", async (req, res): Promise<void> => {
  const body = req.body as { title?: string; owner?: string; repo?: string; idempotencyKey?: string; url?: unknown };
  if (body.url !== undefined || !body.owner || !body.repo) {
    res.status(422).json({ error: "Owner and repository slugs are required.", failureCode: "invalid_repository" });
    return;
  }
  const user = await getOrCreateUser(res.locals.clerkUserId as string);
  try {
    const selected = await verifyRepositoryChoiceSlugs(body.owner, body.repo);
    const canonicalUrl = selected.url;
    const result = await createCatalogSource(user.id, {
      kind: "repository", title: `${selected.fullName} repository`, url: canonicalUrl,
      idempotencyKey: body.idempotencyKey || `repository:${canonicalUrl.toLowerCase()}`, deferAcquisition: true,
    });
    queueExtraction(result.job.id);
    const catalog = await getBackgroundCatalog(user.id);
    const source = catalog.sources.find((item) => item.id === result.source.id);
    res.status(202).json(CreateSourceResponse.parse({ source, job: toJobResponse(result.job) }));
  } catch (error) {
    const conflict = String(error).includes("one_repository");
    res.status(conflict ? 409 : 422).json({ error: conflict ? "Only one current repository is allowed." : "Unable to queue repository.", failureCode: conflict ? "repository_exists" : "repository_unavailable" });
  }
});

router.delete("/sources/:sourceId/repository", async (req, res): Promise<void> => {
  const user = await getOrCreateUser(res.locals.clerkUserId as string);
  const [deleted] = await db.delete(sourcesTable).where(and(
    eq(sourcesTable.id, req.params.sourceId), eq(sourcesTable.userId, user.id), eq(sourcesTable.kind, "repository"),
  )).returning({ id: sourcesTable.id });
  if (!deleted) { res.status(404).json({ error: "Repository source not found." }); return; }
  res.status(204).end();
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

router.get("/sources/:sourceId/screenshot", async (req, res): Promise<void> => {
  const user = await getOrCreateUser(res.locals.clerkUserId as string);
  const [source] = await db.select().from(sourcesTable).where(
    and(eq(sourcesTable.id, req.params.sourceId), eq(sourcesTable.userId, user.id)),
  ).limit(1);
  const key = (source?.meta as { screenshotKey?: string } | null)?.screenshotKey;
  if (!source || source.kind !== "external_link" || !key) {
    res.status(404).json({ error: "Screenshot not found." });
    return;
  }
  const file = await storage.getObjectEntityFile(key);
  if (!(await storage.canAccessObjectEntity({ userId: user.id, objectFile: file }))) {
    res.status(404).json({ error: "Screenshot not found." });
    return;
  }
  res.status(200).type("png");
  file.createReadStream().pipe(res);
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
import { Router, type IRouter } from "express";
import { and, eq } from "drizzle-orm";
import { db, planSlotsTable } from "@workspace/db";
import { requireAuth } from "../middlewares/auth";
import { getOrCreateUser } from "../lib/users";
import { createSeries, getSeries, listSeries, scheduleSeries } from "../lib/seriesCatalog";
import { draftSlot } from "../lib/planCatalog";
import { CreateSeriesResponse, GetSeriesResponse, ListSeriesResponse, CreateSeriesPartDraftResponse } from "@workspace/api-zod";
const router: IRouter = Router();
router.use(requireAuth);
router.post("/series", async (req, res) => {
  const input = req.body ?? {};
  if (typeof input.title !== "string" || typeof input.spine !== "string" || typeof input.sourceAngleId !== "string" || !Number.isInteger(input.partCount) || input.partCount < 2 || input.partCount > 8) {
    res.status(400).json({ error: "title, spine, sourceAngleId, and partCount (2-8) are required." }); return;
  }
  const user = await getOrCreateUser(res.locals.clerkUserId as string);
  const result = await createSeries(user.id, input);
  if (!result) { res.status(409).json({ error: "Source angle not found or not shortlisted." }); return; }
  res.status(202).json(CreateSeriesResponse.parse(result));
});
router.get("/series/:seriesId", async (req, res) => {
  const user = await getOrCreateUser(res.locals.clerkUserId as string);
  const result = await getSeries(user.id, req.params.seriesId);
  if (!result) { res.status(404).json({ error: "Series not found." }); return; }
  res.json(GetSeriesResponse.parse(result));
});
router.get("/series", async (req, res) => {
  const user = await getOrCreateUser(res.locals.clerkUserId as string);
  res.json(ListSeriesResponse.parse({ series: await listSeries(user.id) }));
});
router.post("/series/:seriesId/schedule", async (req, res) => {
  const user = await getOrCreateUser(res.locals.clerkUserId as string);
  let result;
  try {
    result = await scheduleSeries(user.id, req.params.seriesId);
  } catch (error) {
    req.log?.warn?.({ err: error }, "Series scheduling integrity conflict");
    res.status(409).json({ error: "series_schedule_conflict" }); return;
  }
  if (result.kind === "missing") { res.status(404).json({ error: "Series not found or not ready." }); return; }
  if (result.kind === "no_active_plan") { res.status(409).json({ error: "no_active_plan" }); return; }
  if (result.kind === "not_enough_slots") { res.status(409).json({ error: "not_enough_slots", ...result }); return; }
  res.json(result);
});
router.post("/series-parts/:partId/draft", async (req, res) => {
  const user = await getOrCreateUser(res.locals.clerkUserId as string);
  const [slot] = await db.select().from(planSlotsTable).where(and(eq(planSlotsTable.partId, req.params.partId), eq(planSlotsTable.userId, user.id))).limit(1);
  const result = slot ? await draftSlot(user.id, slot.id, req.params.partId) : { kind: "missing" as const };
  if (result.kind === "missing") { res.status(404).json({ error: "Series part is not scheduled." }); return; }
  if (result.kind === "conflict") { res.status(409).json({ error: "part_conflict" }); return; }
  if (!result.draft || !result.job) { res.status(409).json({ error: result.kind }); return; }
  res.status(202).json(CreateSeriesPartDraftResponse.parse({ draftId: result.draft.id, job: result.job }));
});
export default router;
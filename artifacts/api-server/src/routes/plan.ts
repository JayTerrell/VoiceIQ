import { Router, type IRouter } from "express";
import { requireAuth } from "../middlewares/auth";
import { getOrCreateUser } from "../lib/users";
import { createOrGetPlan, draftSlot, getHome, getPlan } from "../lib/planCatalog";
const router: IRouter = Router();
router.use(requireAuth);
router.get("/plan", async (req, res): Promise<void> => {
  const user = await getOrCreateUser(res.locals.clerkUserId as string);
  res.json(await getPlan(user.id));
});
router.post("/plan", async (req, res): Promise<void> => {
  const goal = req.body?.goal;
  if (!["known_for_one_thing", "engagement", "attract_clients"].includes(goal)) {
    res.status(400).json({ error: "goal must be known_for_one_thing, engagement, or attract_clients" }); return;
  }
  const user = await getOrCreateUser(res.locals.clerkUserId as string);
  const result = await createOrGetPlan(user.id, goal);
  if (!result) { res.status(404).json({ error: "User not found" }); return; }
  res.status(202).json(result);
});
router.post("/plan-slots/:slotId/draft", async (req, res): Promise<void> => {
  const user = await getOrCreateUser(res.locals.clerkUserId as string);
  const result = await draftSlot(user.id, String(req.params.slotId), typeof req.body?.partId === "string" ? req.body.partId : undefined);
  if (result.kind === "missing") { res.status(404).json({ error: "Slot not found" }); return; }
  if (result.kind === "needs_angle") { res.status(409).json({ error: "needs_angle", captureId: result.captureId }); return; }
  if (result.kind === "needs_capture") { res.status(409).json({ error: "needs_capture" }); return; }
  if (result.kind === "conflict") { res.status(409).json({ error: "part_conflict" }); return; }
  if (!result.draft || !result.job) { res.status(500).json({ error: "Draft could not be loaded" }); return; }
  res.status(202).json({ draftId: result.draft.id, job: result.job });
});
router.get("/home", async (_req, res): Promise<void> => {
  const user = await getOrCreateUser(res.locals.clerkUserId as string);
  res.json(await getHome(user.id));
});
export default router;
import { Router, type IRouter } from "express";
import { and, asc, eq } from "drizzle-orm";
import { db, revisionsTable } from "@workspace/db";
import { CreateDraftResponse, GetDraftResponse, UpdateDraftBody, UpdateDraftResponse, UpdateBriefItemBody, GetDraftRevisionsResponse } from "@workspace/api-zod";
import { requireAuth } from "../middlewares/auth";
import { getOrCreateUser } from "../lib/users";
import { createOrQueueDraft, getDraft, resolveBriefItem, updateDraft } from "../lib/draftCatalog";

const router: IRouter = Router();
router.use(requireAuth);
router.post("/angles/:angleId/draft", async (req, res) => {
  const user = await getOrCreateUser(res.locals.clerkUserId as string);
  const result = await createOrQueueDraft(user.id, req.params.angleId);
  if (!result) { res.status(404).json({ error: "Angle not found." }); return; }
  res.status(202).json(CreateDraftResponse.parse({ draftId: result.draft.id, job: result.job }));
});
router.get("/drafts/:draftId", async (req, res) => {
  const user = await getOrCreateUser(res.locals.clerkUserId as string);
  const draft = await getDraft(user.id, req.params.draftId, true);
  if (!draft) { res.status(404).json({ error: "Draft not found." }); return; }
  res.json(GetDraftResponse.parse(draft));
});
router.put("/drafts/:draftId", async (req, res) => {
  const user = await getOrCreateUser(res.locals.clerkUserId as string);
  const parsed = UpdateDraftBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }
  const result = await updateDraft(user.id, req.params.draftId, parsed.data.baseVersion, parsed.data.title, parsed.data.body);
  if (result.kind === "missing") { res.status(404).json({ error: "Draft not found." }); return; }
  if (result.kind === "conflict") { res.status(409).json({ error: "Draft has changed.", currentVersion: result.draft.version }); return; }
  res.json(UpdateDraftResponse.parse(result.draft));
});
router.patch("/brief-items/:briefItemId", async (req, res) => {
  const user = await getOrCreateUser(res.locals.clerkUserId as string);
  const parsed = UpdateBriefItemBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }
  const item = await resolveBriefItem(user.id, req.params.briefItemId, parsed.data.resolved);
  if (!item) { res.status(404).json({ error: "Open question not found." }); return; }
  res.json(GetDraftResponse.parse(item.draft));
});
router.get("/drafts/:draftId/revisions", async (req, res) => {
  const user = await getOrCreateUser(res.locals.clerkUserId as string);
  const draft = await getDraft(user.id, req.params.draftId);
  if (!draft) { res.status(404).json({ error: "Draft not found." }); return; }
  const revisions = await db.select().from(revisionsTable).where(and(eq(revisionsTable.draftId, draft.id), eq(revisionsTable.userId, user.id))).orderBy(asc(revisionsTable.version));
  res.json(GetDraftRevisionsResponse.parse({ revisions }));
});
export default router;
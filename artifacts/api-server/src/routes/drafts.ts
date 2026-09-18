import { Router, type IRouter } from "express";
import { and, asc, eq } from "drizzle-orm";
import { db, revisionsTable } from "@workspace/db";
import { CreateDraftResponse, GetDraftResponse, UpdateDraftBody, UpdateDraftResponse, UpdateBriefItemBody, GetDraftRevisionsResponse, ListPublicationsResponse, PublishDraftResponse } from "@workspace/api-zod";
import { requireAuth } from "../middlewares/auth";
import { getOrCreateUser } from "../lib/users";
import { createOrQueueDraft, exportDraft, getDraft, listPublicationSummaries, publishDraft, resolveBriefItem, updateDraft } from "../lib/draftCatalog";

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
  if (result.kind === "locked") { res.status(409).json({ error: "Published drafts are locked." }); return; }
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
router.post("/drafts/:draftId/publish", async (req, res) => {
  const channel = req.body?.channel;
  if (channel !== "export") { res.status(400).json({ error: "Only export publication is supported." }); return; }
  const user = await getOrCreateUser(res.locals.clerkUserId as string);
  const result = await publishDraft(user.id, req.params.draftId, "export");
  if (result.kind === "missing") { res.status(404).json({ error: "Draft not found." }); return; }
  if (result.kind === "draft_not_ready") { res.status(409).json({ error: "draft_not_ready" }); return; }
  if (result.kind === "invalid") { res.status(409).json({ error: "Draft cannot be published." }); return; }
  res.status(200).json(PublishDraftResponse.parse({ publication: result.publication, draft: { ...result.draft, completeness: Number(result.draft.completeness) } }));
});
router.get("/drafts/:draftId/export", async (req, res) => {
  const user = await getOrCreateUser(res.locals.clerkUserId as string);
  const draft = await exportDraft(user.id, req.params.draftId);
  if (!draft) { res.status(404).json({ error: "Draft not found." }); return; }
  const base = (draft.title || "voice-iq-draft").normalize("NFKD").replace(/[^\w\s-]/g, "").trim().replace(/\s+/g, "-").slice(0, 80) || "voice-iq-draft";
  const markdown = `# ${draft.title}\n\n${draft.body}`;
  res.setHeader("Content-Type", "text/markdown; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="${base}.md"`);
  res.send(Buffer.from(markdown, "utf8"));
});
router.get("/publications", async (req, res) => {
  const user = await getOrCreateUser(res.locals.clerkUserId as string);
  const publications = await listPublicationSummaries(user.id);
  res.json(ListPublicationsResponse.parse({ publications }));
});
export default router;
import { Router, type IRouter } from "express";
import {
  CreateCaptureBody,
  CreateCaptureResponse,
  GetCaptureParams,
  GetCaptureResponse,
  GetCatalogQueryParams,
  GetCatalogResponse,
  UpdateCaptureBody,
  UpdateCaptureParams,
  UpdateCaptureResponse,
} from "@workspace/api-zod";
import { requireAuth } from "../middlewares/auth";
import { getOrCreateUser } from "../lib/users";
import { CaptureConflictError, createCapture, getCapture, getCatalog, updateCapture } from "../lib/captureCatalog";

const router: IRouter = Router();
router.use(["/captures", "/catalog"], requireAuth);

router.post("/captures", async (req, res): Promise<void> => {
  const parsed = CreateCaptureBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const user = await getOrCreateUser(res.locals.clerkUserId as string);
  try {
    const capture = await createCapture(user.id, parsed.data);
    res.status(201).json(CreateCaptureResponse.parse(capture));
  } catch (error) {
    res.status(400).json({ error: error instanceof Error ? error.message : "Unable to create capture." });
  }
});

router.get("/captures/:captureId", async (req, res): Promise<void> => {
  const params = GetCaptureParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const user = await getOrCreateUser(res.locals.clerkUserId as string);
  const capture = await getCapture(user.id, params.data.captureId);
  if (!capture) {
    res.status(404).json({ error: "Capture not found." });
    return;
  }
  res.json(GetCaptureResponse.parse(capture));
});

router.patch("/captures/:captureId", async (req, res): Promise<void> => {
  const params = UpdateCaptureParams.safeParse(req.params);
  const body = UpdateCaptureBody.safeParse(req.body);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }
  const user = await getOrCreateUser(res.locals.clerkUserId as string);
  try {
    const capture = await updateCapture(user.id, params.data.captureId, body.data);
    if (!capture) {
      res.status(404).json({ error: "Capture not found." });
      return;
    }
    res.json(UpdateCaptureResponse.parse(capture));
  } catch (error) {
    res.status(error instanceof CaptureConflictError ? 409 : 400).json({
      error: error instanceof Error ? error.message : "Unable to update capture.",
    });
  }
});

router.get("/catalog", async (req, res): Promise<void> => {
  const parsed = GetCatalogQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const user = await getOrCreateUser(res.locals.clerkUserId as string);
  try {
    const catalog = await getCatalog(user.id, parsed.data.tab ?? "thoughts", parsed.data.cursor, parsed.data.limit);
    res.json(GetCatalogResponse.parse(catalog));
  } catch (error) {
    res.status(400).json({ error: error instanceof Error ? error.message : "Unable to read catalog." });
  }
});

export default router;
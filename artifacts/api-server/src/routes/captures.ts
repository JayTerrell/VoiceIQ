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
  CreateCaptureAnglesParams,
  CreateCaptureAnglesResponse,
  GetCaptureAnglesParams,
  GetCaptureAnglesResponse,
  DismissAngleParams,
  DismissAngleBody,
  DismissAngleResponse,
} from "@workspace/api-zod";
import { requireAuth } from "../middlewares/auth";
import { getOrCreateUser } from "../lib/users";
import { CaptureConflictError, createCapture, getCapture, getCatalog, updateCapture } from "../lib/captureCatalog";
import { dismissAngle, getCaptureAnglesStatus, listCaptureAngles, queueCaptureAngles, toAngleJobResponse } from "../lib/angleCatalog";

const router: IRouter = Router();
router.use(["/captures", "/catalog"], requireAuth);
router.use("/angles", requireAuth);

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

router.post("/captures/:captureId/angles", async (req, res): Promise<void> => {
  const params = CreateCaptureAnglesParams.safeParse(req.params);
  if (!params.success) { res.status(400).json({ error: params.error.message }); return; }
  const user = await getOrCreateUser(res.locals.clerkUserId as string);
  const result = await queueCaptureAngles(user.id, params.data.captureId);
  if (result.kind === "not_found") { res.status(404).json({ error: "Capture not found." }); return; }
  if (result.kind === "ineligible") { res.status(409).json({ error: "Only nonblank Story captures can generate angles." }); return; }
  res.status(202).json(CreateCaptureAnglesResponse.parse({ job: toAngleJobResponse(result.job) }));
});

router.get("/captures/:captureId/angles", async (req, res): Promise<void> => {
  const params = GetCaptureAnglesParams.safeParse(req.params);
  if (!params.success) { res.status(400).json({ error: params.error.message }); return; }
  const user = await getOrCreateUser(res.locals.clerkUserId as string);
  res.json(GetCaptureAnglesResponse.parse(await listCaptureAngles(user.id, params.data.captureId)));
});

router.get("/captures/:captureId/angles/status", async (req, res): Promise<void> => {
  const params = GetCaptureAnglesParams.safeParse(req.params);
  if (!params.success) { res.status(400).json({ error: params.error.message }); return; }
  const user = await getOrCreateUser(res.locals.clerkUserId as string);
  res.json(await getCaptureAnglesStatus(user.id, params.data.captureId));
});

router.post("/angles/:angleId/dismiss", async (req, res): Promise<void> => {
  const params = DismissAngleParams.safeParse(req.params);
  const body = DismissAngleBody.safeParse(req.body);
  if (!params.success) { res.status(400).json({ error: params.error.message }); return; }
  if (!body.success) { res.status(400).json({ error: body.error.message }); return; }
  const user = await getOrCreateUser(res.locals.clerkUserId as string);
  const angle = await dismissAngle(user.id, params.data.angleId, body.data.reason);
  if (!angle) { res.status(404).json({ error: "Angle not found." }); return; }
  res.json(DismissAngleResponse.parse(angle));
});

export default router;
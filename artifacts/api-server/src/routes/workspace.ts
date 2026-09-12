import { randomUUID } from "node:crypto";
import { Router, type IRouter, type Request, type Response, type NextFunction } from "express";
import { db, workspacesTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import {
  GetWorkspaceResponse,
  SaveWorkspaceBody,
  SaveWorkspaceResponse,
} from "@workspace/api-zod";

const router: IRouter = Router();
const COOKIE_NAME = "voice_iq_session";

function sessionWorkspace(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  let ownerKey = req.signedCookies?.[COOKIE_NAME] as string | undefined;
  if (!ownerKey) {
    ownerKey = randomUUID();
    res.cookie(COOKIE_NAME, ownerKey, {
      signed: true,
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      maxAge: 1000 * 60 * 60 * 24 * 365,
    });
  }
  res.locals.ownerKey = ownerKey;
  next();
}

router.use(sessionWorkspace);

const defaultData = {
  captures: [
    {
      id: "night-drive",
      title: "The 2am night drive",
      body: "A quiet drive that made the next decision obvious.",
      kind: "Story" as const,
      createdAt: "2026-07-12T02:00:00.000Z",
    },
  ],
  draft:
    "I told myself I was waiting for the right moment. Two years of the same sentence, and the moment never came, because it was never a moment. It was a decision I kept postponing by calling it timing.",
  planGoal: "Stay visible",
  sources: [
    { id: "resume", name: "Résumé", meta: "PDF · uploaded Jul 12", state: "Read" },
    { id: "projects", name: "Four project write-ups", meta: "Pasted · Jul 12", state: "Read" },
    { id: "intake", name: "Intake conversation", meta: "18 minutes · Jul 12", state: "Read" },
    { id: "samples", name: "Writing samples", meta: "Would let us match your rhythm", state: "Not added" },
  ],
  published: [],
  selectedCaptureId: "night-drive",
  selectedAngle: "The False Wait",
};

router.get("/workspace", async (_req, res): Promise<void> => {
  const ownerKey = res.locals.ownerKey as string;
  let [workspace] = await db
    .select()
    .from(workspacesTable)
    .where(eq(workspacesTable.ownerKey, ownerKey))
    .limit(1);
  if (!workspace) {
    [workspace] = await db
      .insert(workspacesTable)
      .values({ ownerKey, data: defaultData })
      .returning();
  }
  const normalizedData = {
    ...defaultData,
    ...(workspace.data as Partial<typeof defaultData>),
  };
  if (
    typeof (workspace.data as Record<string, unknown>).published === "undefined"
  ) {
    [workspace] = await db
      .update(workspacesTable)
      .set({ data: normalizedData })
      .where(eq(workspacesTable.ownerKey, ownerKey))
      .returning();
  }
  res.json(GetWorkspaceResponse.parse(workspace));
});

router.put("/workspace", async (req, res): Promise<void> => {
  const ownerKey = res.locals.ownerKey as string;
  const parsed = SaveWorkspaceBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const [existing] = await db
    .select()
    .from(workspacesTable)
    .where(eq(workspacesTable.ownerKey, ownerKey))
    .limit(1);
  const [workspace] = existing
    ? await db
        .update(workspacesTable)
        .set({ data: parsed.data.data, updatedAt: new Date() })
        .where(eq(workspacesTable.id, existing.id))
        .returning()
    : await db
        .insert(workspacesTable)
        .values({ ownerKey, data: parsed.data.data })
        .returning();
  res.json(SaveWorkspaceResponse.parse(workspace));
});

export default router;
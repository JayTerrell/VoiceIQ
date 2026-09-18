import { Router, type IRouter } from "express";
import { db, workspacesTable } from "@workspace/db";
import { and, eq, isNull } from "drizzle-orm";
import {
  GetWorkspaceResponse,
  SaveWorkspaceBody,
  SaveWorkspaceResponse,
} from "@workspace/api-zod";
import { requireAuth } from "../middlewares/auth";
import { getOrCreateUser } from "../lib/users";

const router: IRouter = Router();
router.use("/workspace", requireAuth);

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

router.get("/workspace", async (req, res): Promise<void> => {
  const ownerKey = res.locals.clerkUserId as string;
  const user = await getOrCreateUser(ownerKey);
  let [workspace] = await db
    .select()
    .from(workspacesTable)
    .where(eq(workspacesTable.userId, user.id))
    .limit(1);
  if (!workspace) {
    const legacyOwnerKey = req.signedCookies?.voice_iq_session as string | undefined;
    const [legacy] = legacyOwnerKey
      ? await db.select().from(workspacesTable).where(
          and(eq(workspacesTable.ownerKey, legacyOwnerKey), isNull(workspacesTable.userId)),
        ).limit(1)
      : [];
    if (legacy) {
      [workspace] = await db.update(workspacesTable)
        .set({ ownerKey, userId: user.id, updatedAt: new Date() })
        .where(eq(workspacesTable.id, legacy.id))
        .returning();
    } else {
      [workspace] = await db
        .insert(workspacesTable)
        .values({ ownerKey, userId: user.id, data: defaultData })
        .onConflictDoNothing({ target: workspacesTable.userId })
        .returning();
      if (!workspace) {
        [workspace] = await db.select().from(workspacesTable)
          .where(eq(workspacesTable.userId, user.id))
          .limit(1);
      }
    }
  }
  if (!workspace) throw new Error("Unable to provision authenticated workspace");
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
      .where(eq(workspacesTable.userId, user.id))
      .returning();
  }
  res.json(GetWorkspaceResponse.parse(workspace));
});

router.put("/workspace", async (req, res): Promise<void> => {
  const ownerKey = res.locals.clerkUserId as string;
  const user = await getOrCreateUser(ownerKey);
  const parsed = SaveWorkspaceBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const [existing] = await db
    .select()
    .from(workspacesTable)
    .where(eq(workspacesTable.userId, user.id))
    .limit(1);
  const [workspace] = existing
    ? await db
        .update(workspacesTable)
        .set({ data: parsed.data.data, updatedAt: new Date() })
        .where(eq(workspacesTable.id, existing.id))
        .returning()
    : await db
        .insert(workspacesTable)
        .values({ ownerKey, userId: user.id, data: parsed.data.data })
        .returning();
  res.json(SaveWorkspaceResponse.parse(workspace));
});

export default router;
import { Router, type IRouter } from "express";
import { and, eq, ne } from "drizzle-orm";
import { db, sourcesTable, usersTable } from "@workspace/db";
import { GetMeResponse, UpdateMeBody, UpdateMeResponse } from "@workspace/api-zod";
import { requireAuth } from "../middlewares/auth";
import { getOrCreateUser } from "../lib/users";
import { createCatalogSource } from "../lib/sourceCatalog";
import { queueExtraction } from "../lib/extractionWorker";

const router: IRouter = Router();
router.use("/me", requireAuth);

router.get("/me", async (_req, res): Promise<void> => {
  const user = await getOrCreateUser(res.locals.clerkUserId as string);
  res.json(GetMeResponse.parse(user));
});

router.patch("/me", async (req, res): Promise<void> => {
  const parsed = UpdateMeBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const clerkUserId = res.locals.clerkUserId as string;
  const current = await getOrCreateUser(clerkUserId);
  const data = parsed.data;
  const changes: Partial<typeof usersTable.$inferInsert> = {};

  if (data.displayName !== undefined) changes.displayName = data.displayName;
  if (data.timezone !== undefined) changes.timezone = data.timezone;

  const onboardingData = (current.onboardingData ?? {}) as Record<string, unknown>;
  const stateRank = {
    signed_up: 0,
    sources_added: 1,
    intake_complete: 2,
    ready: 3,
  } as const;
  if (data.action === "add_source") {
    if (stateRank[current.onboardingState] < 1 && !data.source) {
      res.status(409).json({ error: "Add a source before continuing." });
      return;
    }
    if (stateRank[current.onboardingState] < 1) {
      const sourceInput = data.source!;
      const normalizedSource = await createCatalogSource(current.id, {
        title: sourceInput.title,
        kind: "project_writeup",
        rawText: sourceInput.rawText,
        idempotencyKey: `onboarding:${current.id}:first-source`,
      });
      if (normalizedSource.source.status === "failed") {
        res.status(409).json({ error: "Add a nonfailed source before continuing.", currentState: current.onboardingState });
        return;
      }
      if (normalizedSource.job) queueExtraction(normalizedSource.job.id);
      changes.onboardingState = "sources_added";
      changes.onboardingData = {
        ...onboardingData,
        source: data.source,
        sourceId: normalizedSource.source.id,
      };
    }
  } else if (data.action === "complete_intake") {
    if (stateRank[current.onboardingState] < 2 && !data.intakeAnswer) {
      res.status(409).json({ error: "Complete the intake before continuing." });
      return;
    }
    if (stateRank[current.onboardingState] < 2) {
      const completed = await db.transaction(async (tx) => {
        const [lockedUser] = await tx.select().from(usersTable).where(
          and(eq(usersTable.id, current.id), eq(usersTable.clerkUserId, clerkUserId)),
        ).for("update");
        if (!lockedUser || stateRank[lockedUser.onboardingState] >= 2) return lockedUser;
        const [ownedSource] = await tx.select({ id: sourcesTable.id }).from(sourcesTable).where(and(
          eq(sourcesTable.userId, lockedUser.id), ne(sourcesTable.status, "failed"),
        )).limit(1);
        if (!ownedSource) return null;
        const [updatedUser] = await tx.update(usersTable).set({
          onboardingState: "intake_complete",
          onboardingData: { ...(lockedUser.onboardingData as Record<string, unknown> ?? {}), sourceId: ownedSource.id, intakeAnswer: data.intakeAnswer },
          updatedAt: new Date(),
        }).where(eq(usersTable.id, lockedUser.id)).returning();
        return updatedUser;
      });
      if (!completed) {
        res.status(409).json({ error: "Add a source before completing intake.", currentState: current.onboardingState });
        return;
      }
      res.json(UpdateMeResponse.parse(completed));
      return;
    }
  } else if (data.action === "finish") {
    if (stateRank[current.onboardingState] < 2) {
      res.status(409).json({ error: "Complete the intake before finishing." });
      return;
    }
    if (stateRank[current.onboardingState] < 3) changes.onboardingState = "ready";
  } else if (data.action === "acknowledge_explainer") {
    if (current.onboardingState !== "ready") {
      res.status(409).json({ error: "Onboarding is not complete." });
      return;
    }
    changes.hasSeenExplainer = true;
  }

  const [updated] = await db.update(usersTable).set({ ...changes, updatedAt: new Date() }).where(
    and(eq(usersTable.id, current.id), eq(usersTable.clerkUserId, clerkUserId)),
  ).returning();
  res.json(UpdateMeResponse.parse(updated));
});

export default router;
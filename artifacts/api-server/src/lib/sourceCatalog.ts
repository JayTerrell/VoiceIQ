import {
  db,
  evidenceTable,
  generationsTable,
  jobsTable,
  sourcesTable,
  themeEvidenceTable,
  themesTable,
  uploadTicketsTable,
  usersTable,
} from "@workspace/db";
import { and, desc, eq, gt } from "drizzle-orm";
import { randomUUID } from "crypto";
import { ObjectStorageService } from "./objectStorage";
import { acquireLink } from "./linkParser";
import { acquireRepository } from "./repositoryIngestion";

export type NewSourceInput = {
  title: string;
  kind: typeof sourcesTable.$inferInsert.kind;
  rawText?: string;
  storageKey?: string;
  mimeType?: string;
  byteSize?: number;
  idempotencyKey?: string;
  url?: string;
  deferAcquisition?: boolean;
};

const storage = new ObjectStorageService();

export async function createCatalogSource(userId: string, input: NewSourceInput) {
  if ((input.kind === "external_link" || input.kind === "repository") && !input.url) {
    throw new Error("A URL is required for this source.");
  }
  if (!input.deferAcquisition && input.kind === "external_link" && input.url) {
    const acquired = await acquireLink(input.url, userId);
    input = { ...input, title: input.title.trim() || acquired.title, rawText: acquired.rawText, meta: acquired.meta } as NewSourceInput & { meta: object };
  } else if (!input.deferAcquisition && input.kind === "repository" && input.url) {
    const acquired = await acquireRepository(input.url);
    input = { ...input, title: input.title.trim() || acquired.title, rawText: acquired.rawText, meta: acquired.meta } as NewSourceInput & { meta: object };
  }
  const rawText = input.rawText?.trim();
  const hasText = Boolean(rawText);
  const hasObject = Boolean(input.storageKey);
  if (!input.deferAcquisition && hasText === hasObject) {
    throw new Error("Provide either pasted text or one uploaded file.");
  }
  let uploadTicket: typeof uploadTicketsTable.$inferSelect | undefined;
  let finalizedUpload: {
    objectPath: string;
    generation: string;
    size: number;
    contentType: string;
  } | undefined;
  let uploadClaimToken: string | undefined;
  try {
  if (input.storageKey) {
    uploadClaimToken = randomUUID();
    [uploadTicket] = await db.update(uploadTicketsTable).set({
      status: "finalizing",
      claimToken: uploadClaimToken,
    }).where(and(
      eq(uploadTicketsTable.userId, userId),
      eq(uploadTicketsTable.objectPath, input.storageKey),
      eq(uploadTicketsTable.status, "pending"),
      gt(uploadTicketsTable.expiresAt, new Date()),
    )).returning();
    if (!uploadTicket) throw new Error("This upload is invalid, expired, or already used.");
    const file = await storage.getObjectEntityFile(input.storageKey);
    const [metadata] = await file.getMetadata();
    const actualSize = Number(metadata.size ?? 0);
    const actualType = String(metadata.contentType ?? "");
    const actualGeneration = String(metadata.generation ?? "");
    if (!actualGeneration) throw new Error("The uploaded file has no stable generation.");
    const expectedSize = Number(uploadTicket.expectedSize);
    if (!actualSize || actualSize > 10 * 1024 * 1024 || actualSize !== expectedSize) {
      throw new Error("The uploaded file size does not match the approved upload.");
    }
    if (actualType !== uploadTicket.expectedContentType) {
      throw new Error("The uploaded file type does not match the approved upload.");
    }
    const [sample] = await file.download({ start: 0, end: Math.min(actualSize - 1, 4095) });
    if (actualType === "application/pdf" && sample.subarray(0, 5).toString("ascii") !== "%PDF-") {
      throw new Error("The uploaded file is not a valid PDF.");
    }
    if (actualType.startsWith("text/") && sample.includes(0)) {
      throw new Error("The uploaded file is not valid text.");
    }
    finalizedUpload = await storage.finalizeObjectEntity(input.storageKey, actualGeneration);
    if (
      finalizedUpload.size !== actualSize ||
      finalizedUpload.contentType !== actualType
    ) {
      throw new Error("The finalized file does not match the verified upload.");
    }
    const finalFile = await storage.getObjectEntityFile(finalizedUpload.objectPath, finalizedUpload.generation);
    const [finalSample] = await finalFile.download({
      start: 0,
      end: Math.min(finalizedUpload.size - 1, 4095),
    });
    if (
      finalizedUpload.contentType === "application/pdf" &&
      finalSample.subarray(0, 5).toString("ascii") !== "%PDF-"
    ) {
      throw new Error("The finalized file is not a valid PDF.");
    }
    if (finalizedUpload.contentType.startsWith("text/") && finalSample.includes(0)) {
      throw new Error("The finalized file is not valid text.");
    }
    await storage.trySetObjectEntityAclPolicy(finalizedUpload.objectPath, {
      owner: userId,
      visibility: "private",
    });
  }

  const result = await db.transaction(async (tx) => {
    const insert = tx.insert(sourcesTable).values({
      userId,
      title: input.title.trim(),
      kind: input.kind,
      rawText: rawText || null,
      storageKey: finalizedUpload?.objectPath || null,
      idempotencyKey: input.idempotencyKey || null,
       meta: {
        mimeType: finalizedUpload?.contentType ?? (hasText ? "text/plain" : "application/octet-stream"),
        byteSize: finalizedUpload?.size ?? (rawText ? Buffer.byteLength(rawText, "utf8") : null),
        storageGeneration: finalizedUpload?.generation ?? null,
         ...((input as NewSourceInput & { meta?: object }).meta ?? {}),
         ...(input.deferAcquisition && input.url ? { sourceUrl: input.url } : {}),
      },
      status: "uploaded",
    });
    const [createdSource] = input.idempotencyKey
      ? await insert.onConflictDoNothing({
          target: [sourcesTable.userId, sourcesTable.idempotencyKey],
        }).returning()
      : await insert.returning();
    if (!createdSource && input.idempotencyKey) {
      const [existingSource] = await tx.select().from(sourcesTable).where(and(
        eq(sourcesTable.userId, userId),
        eq(sourcesTable.idempotencyKey, input.idempotencyKey),
      )).limit(1);
      if (!existingSource) throw new Error("Unable to read idempotent source.");
      const [existingJob] = await tx.select().from(jobsTable).where(
        eq(jobsTable.sourceId, existingSource.id),
      ).orderBy(desc(jobsTable.createdAt)).limit(1);
      if (!existingJob) throw new Error("Unable to read idempotent extraction job.");
      return { source: existingSource, job: existingJob };
    }
    const source = createdSource;
    if (!source) throw new Error("Unable to create source.");
    if (uploadTicket) {
      const [claimedUpload] = await tx.update(uploadTicketsTable).set({
        status: "consumed",
        consumedAt: new Date(),
        claimToken: null,
      }).where(and(
        eq(uploadTicketsTable.id, uploadTicket.id),
        eq(uploadTicketsTable.status, "finalizing"),
        eq(uploadTicketsTable.claimToken, uploadClaimToken!),
      )).returning();
      if (!claimedUpload) throw new Error("This upload has already been used.");
    }

    const [generation] = await tx.insert(generationsTable).values({
      userId,
      kind: "source_extraction",
      inputRef: source.id,
      promptVersion: "source-evidence-v1",
      model: "gpt-5.4-mini",
    }).returning();
    if (!generation) throw new Error("Unable to create extraction audit record.");
    await tx.update(sourcesTable).set({ currentGenerationId: generation.id })
      .where(eq(sourcesTable.id, source.id));

    const [job] = await tx.insert(jobsTable).values({
      userId,
      kind: "extract_source",
      sourceId: source.id,
      generationId: generation.id,
    }).returning();
    if (!job) throw new Error("Unable to queue extraction.");

    return { source, job };
  });

  return result;
  } catch (error) {
    if (uploadTicket && uploadClaimToken) {
      if (finalizedUpload) {
        await storage.deleteObjectEntity(finalizedUpload.objectPath).catch(() => undefined);
      }
      await db.update(uploadTicketsTable).set({
        status: "failed",
        claimToken: null,
      }).where(and(
        eq(uploadTicketsTable.id, uploadTicket.id),
        eq(uploadTicketsTable.claimToken, uploadClaimToken),
      ));
    }
    throw error;
  }
}

export async function retryCatalogSource(userId: string, sourceId: string) {
  const [source] = await db.select().from(sourcesTable).where(
    and(
      eq(sourcesTable.id, sourceId),
      eq(sourcesTable.userId, userId),
      eq(sourcesTable.status, "failed"),
    ),
  ).limit(1);
  if (!source) return null;

  const result = await db.transaction(async (tx) => {
    await tx.update(sourcesTable).set({
      status: "uploaded",
      failureReason: null,
      meta: { ...(source.meta as Record<string, unknown>), failureCode: null, pasteTextSuggested: false },
      updatedAt: new Date(),
    }).where(eq(sourcesTable.id, source.id));
    const [generation] = await tx.insert(generationsTable).values({
      userId,
      kind: "source_extraction",
      inputRef: source.id,
      promptVersion: "source-evidence-v1",
      model: "gpt-5.4-mini",
    }).returning();
    if (!generation) throw new Error("Unable to create extraction audit record.");
    await tx.update(sourcesTable).set({ currentGenerationId: generation.id })
      .where(eq(sourcesTable.id, source.id));
    const [job] = await tx.insert(jobsTable).values({
      userId,
      kind: "extract_source",
      sourceId: source.id,
      generationId: generation.id,
    }).returning();
    if (!job) throw new Error("Unable to queue extraction.");
    return job;
  });
  return result;
}

export async function getBackgroundCatalog(userId: string) {
  const [sources, evidence, themes, links] = await Promise.all([
    db.select().from(sourcesTable).where(eq(sourcesTable.userId, userId)).orderBy(desc(sourcesTable.createdAt)),
    db.select().from(evidenceTable).where(eq(evidenceTable.userId, userId)).orderBy(desc(evidenceTable.createdAt)),
    db.select().from(themesTable).where(eq(themesTable.userId, userId)).orderBy(desc(themesTable.strength)),
    db.select({ themeId: themeEvidenceTable.themeId, evidenceId: themeEvidenceTable.evidenceId })
      .from(themeEvidenceTable)
      .innerJoin(themesTable, eq(themeEvidenceTable.themeId, themesTable.id))
      .where(eq(themesTable.userId, userId)),
  ]);

  const evidenceBySource = new Map<string, typeof evidence>();
  for (const item of evidence) {
    if (!item.sourceId) continue;
    const group = evidenceBySource.get(item.sourceId) ?? [];
    group.push(item);
    evidenceBySource.set(item.sourceId, group);
  }
  const themeCounts = new Map<string, number>();
  for (const link of links) themeCounts.set(link.themeId, (themeCounts.get(link.themeId) ?? 0) + 1);

  return {
    sources: sources.map((source) => {
      const items = evidenceBySource.get(source.id) ?? [];
      return {
        id: source.id,
        title: source.title,
        kind: source.kind,
        status: source.status,
        evidenceCount: items.length,
        evidence: items.map((item) => ({
          id: item.id,
          statement: item.statement,
          quote: item.quote,
          locator: item.locator as Record<string, unknown>,
          occurredOn: item.occurredOn,
          confidence: Number(item.confidence),
        })),
        failureReason: source.failureReason,
         failureCode: (source.meta as { failureCode?: string }).failureCode ?? null,
         pasteTextSuggested: Boolean((source.meta as { pasteTextSuggested?: boolean }).pasteTextSuggested),
         metadata: source.kind === "external_link"
           ? { canonicalUrl: (source.meta as { canonicalUrl?: string }).canonicalUrl ?? null, finalUrl: (source.meta as { finalUrl?: string }).finalUrl ?? null, siteName: (source.meta as { ogSiteName?: string }).ogSiteName ?? null, ogTitle: (source.meta as { ogTitle?: string }).ogTitle ?? null, ogDescription: (source.meta as { ogDescription?: string }).ogDescription ?? null, screenshotAvailable: Boolean((source.meta as { screenshotKey?: string }).screenshotKey) }
           : source.kind === "repository"
             ? { fullName: (source.meta as { fullName?: string }).fullName ?? null, repositoryUrl: (source.meta as { repositoryUrl?: string }).repositoryUrl ?? null, defaultBranch: (source.meta as { defaultBranch?: string }).defaultBranch ?? null, commitCount: Number((source.meta as { commitCount?: number }).commitCount ?? 0), pullRequestCount: Number((source.meta as { pullRequestCount?: number }).pullRequestCount ?? 0), hasReadme: Boolean((source.meta as { hasReadme?: boolean }).hasReadme), hasChangelog: Boolean((source.meta as { hasChangelog?: boolean }).hasChangelog), private: Boolean((source.meta as { private?: boolean }).private) }
             : {},
        createdAt: source.createdAt,
      };
    }),
    themes: themes.filter((theme) => (themeCounts.get(theme.id) ?? 0) > 0).map((theme) => ({
      id: theme.id,
      label: theme.label,
      description: theme.description,
      strength: themeCounts.get(theme.id) ?? 0,
      evidenceCount: themeCounts.get(theme.id) ?? 0,
    })),
    totals: {
      sourcesRead: sources.filter((source) => source.status === "read").length,
      evidenceItems: evidence.length,
      themesSupported: themes.filter((theme) => (themeCounts.get(theme.id) ?? 0) > 0).length,
    },
  };
}

export async function ensureOnboardingSource(user: typeof usersTable.$inferSelect) {
  const onboarding = (user.onboardingData ?? {}) as {
    sourceId?: string;
    source?: { title?: string; rawText?: string };
  };
  if (onboarding.sourceId || !onboarding.source?.title || !onboarding.source.rawText) return;
  const [existing] = await db.select().from(sourcesTable).where(
    and(
      eq(sourcesTable.userId, user.id),
      eq(sourcesTable.title, onboarding.source.title),
      eq(sourcesTable.rawText, onboarding.source.rawText),
    ),
  ).limit(1);
  const result = existing
    ? { source: existing, job: null }
    : await createCatalogSource(user.id, {
        title: onboarding.source.title,
        kind: "project_writeup",
        rawText: onboarding.source.rawText,
        idempotencyKey: `onboarding:${user.id}:first-source`,
      });
  await db.update(usersTable).set({
    onboardingData: { ...onboarding, sourceId: result.source.id },
    updatedAt: new Date(),
  }).where(eq(usersTable.id, user.id));
  return result.job;
}

export function toJobResponse(job: typeof jobsTable.$inferSelect) {
  return {
    id: job.id,
    kind: job.kind,
    sourceId: job.sourceId,
    captureId: job.captureId,
    draftId: job.draftId,
    planId: job.planId,
    seriesId: job.seriesId,
    generationId: job.generationId,
    status: job.status,
    attempts: job.attempts,
    error: job.error,
    createdAt: job.createdAt,
  };
}
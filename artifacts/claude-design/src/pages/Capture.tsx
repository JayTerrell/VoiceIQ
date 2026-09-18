import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation, useSearch } from "wouter";
import {
  getGetCaptureQueryKey,
  getGetCatalogQueryKey,
  useCreateCaptureAngles,
  useCreateCapture,
  useGetCapture,
  useUpdateCapture,
} from "@workspace/api-client-react";
import type { CaptureMode, CaptureRecord } from "@workspace/api-client-react/schemas";
import { useQueryClient } from "@tanstack/react-query";

type SaveIntent = "save" | "later";
type SaveState = "idle" | "saving" | "saved" | "error";
type DraftSnapshot = { title: string; body: string; mode: CaptureMode };

const newIdempotencyKey = () => crypto.randomUUID();

function sameDraft(left: DraftSnapshot, right: DraftSnapshot) {
  return left.title === right.title && left.body === right.body && left.mode === right.mode;
}

export default function Capture() {
  const [, setLocation] = useLocation();
  const search = useSearch();
  const queryClient = useQueryClient();
  const captureId = new URLSearchParams(search).get("id");
  const [mode, setMode] = useState<CaptureMode>("thought");
  const [content, setContent] = useState("");
  const [title, setTitle] = useState("");
  const [initialized, setInitialized] = useState(!captureId);
  const [persistedMode, setPersistedMode] = useState<CaptureMode | null>(captureId ? null : null);
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [serverStatus, setServerStatus] = useState<CaptureRecord["status"] | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const draftRef = useRef<DraftSnapshot>({ title: "", body: "", mode: "thought" });
  const savedSnapshotRef = useRef<DraftSnapshot | null>(null);
  const currentCaptureIdRef = useRef<string | null>(captureId);
  const hydratedCaptureIdRef = useRef<string | null>(null);
  const previousRouteIdRef = useRef<string | null>(captureId);
  const idempotencyKeyRef = useRef(newIdempotencyKey());
  const pendingIntentRef = useRef<SaveIntent | undefined>(undefined);
  const workerPromiseRef = useRef<Promise<CaptureRecord | null> | null>(null);
  const createCapture = useCreateCapture();
  const updateCapture = useUpdateCapture();
  const createAngles = useCreateCaptureAngles();
  const [angleQueueError, setAngleQueueError] = useState<string | null>(null);
  const loaded = useGetCapture(captureId ?? "", {
    query: {
      enabled: Boolean(captureId),
      queryKey: getGetCaptureQueryKey(captureId ?? ""),
    },
  });

  const invalidateCatalog = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: getGetCatalogQueryKey() });
  }, [queryClient]);

  const setDraft = useCallback((next: DraftSnapshot) => {
    draftRef.current = next;
    setTitle(next.title);
    setContent(next.body);
    setMode(next.mode);
  }, []);

  // A route change starts a new local draft; a refetch on the same route never does.
  useEffect(() => {
    if (previousRouteIdRef.current === captureId) return;
    previousRouteIdRef.current = captureId;
    currentCaptureIdRef.current = captureId;
    hydratedCaptureIdRef.current = null;
    savedSnapshotRef.current = null;
    idempotencyKeyRef.current = newIdempotencyKey();
    setServerStatus(null);
    setPersistedMode(null);
    if (!captureId) {
      setDraft({ title: "", body: "", mode: "thought" });
      setInitialized(true);
    } else {
      setInitialized(false);
    }
  }, [captureId, setDraft]);

  useEffect(() => {
    if (!loaded.data || !captureId || loaded.data.id !== captureId || hydratedCaptureIdRef.current === captureId) return;
    const snapshot: DraftSnapshot = {
      title: loaded.data.title,
      body: loaded.data.body,
      mode: loaded.data.mode,
    };
    hydratedCaptureIdRef.current = captureId;
    currentCaptureIdRef.current = loaded.data.id;
    savedSnapshotRef.current = snapshot;
    setDraft(snapshot);
    setPersistedMode(loaded.data.mode);
    setServerStatus(loaded.data.status);
    setSaveState("idle");
    setErrorMessage(null);
    setInitialized(true);
  }, [captureId, loaded.data, setDraft]);

  const requestSave = useCallback((intent?: SaveIntent): Promise<CaptureRecord | null> => {
    if (intent) pendingIntentRef.current = intent;
    if (!draftRef.current.body.trim()) return Promise.resolve(null);
    if (workerPromiseRef.current) return workerPromiseRef.current;

    const worker = (async () => {
      let lastResult: CaptureRecord | null = null;
      try {
        while (true) {
          const snapshot = { ...draftRef.current };
          if (!snapshot.body.trim()) break;
          const saveIntent = pendingIntentRef.current;
          pendingIntentRef.current = undefined;
          setSaveState("saving");
          setErrorMessage(null);
          const payload = {
            title: snapshot.title.trim() || undefined,
            body: snapshot.body,
            mode: snapshot.mode,
            ...(saveIntent ? { saveIntent } : {}),
          };
          const existingId = currentCaptureIdRef.current;
          const result = existingId
            ? await updateCapture.mutateAsync({ captureId: existingId, data: payload })
            : await createCapture.mutateAsync({
                data: {
                  ...payload,
                  idempotencyKey: idempotencyKeyRef.current,
                },
              });
          lastResult = result;
          currentCaptureIdRef.current = result.id;
          savedSnapshotRef.current = snapshot;
          setServerStatus(result.status);
          setPersistedMode(result.mode);
          invalidateCatalog();
          void queryClient.invalidateQueries({ queryKey: getGetCaptureQueryKey(result.id) });

          // Edits made while POST/PATCH was in flight are intentionally sent
          // immediately as a follow-up PATCH, never lost or copied into state
          // from the server response.
          const changedDuringSave = !sameDraft(snapshot, draftRef.current);
          if (!changedDuringSave && !pendingIntentRef.current) break;
        }
        setSaveState("saved");
        return lastResult;
      } catch (cause) {
        const status = typeof cause === "object" && cause !== null && "status" in cause
          ? (cause as { status?: number }).status
          : undefined;
        if (status === 409 && draftRef.current.mode === "thought") {
          const storyDraft = { ...draftRef.current, mode: "story" as CaptureMode };
          draftRef.current = storyDraft;
          setMode("story");
          setPersistedMode("story");
        }
        setSaveState("error");
        setErrorMessage(cause instanceof Error ? cause.message : "Could not save this capture.");
        return null;
      }
    })();
    workerPromiseRef.current = worker;
    void worker.finally(() => {
      if (workerPromiseRef.current === worker) workerPromiseRef.current = null;
    });
    return worker;
  }, [createCapture, invalidateCatalog, queryClient, updateCapture]);

  useEffect(() => {
    if (!initialized || !draftRef.current.body.trim()) return;
    const timer = window.setTimeout(() => {
      void requestSave();
    }, 700);
    return () => window.clearTimeout(timer);
  }, [content, initialized, mode, requestSave, title]);

  const submit = async (saveIntent: SaveIntent) => {
    if (!draftRef.current.body.trim()) return;
    setAngleQueueError(null);
    const result = await requestSave(saveIntent);
    if (!result) return;
    if (saveIntent === "save" && draftRef.current.mode === "story") {
      try {
        const queued = await createAngles.mutateAsync({ captureId: result.id });
        setLocation(`/angles?captureId=${encodeURIComponent(result.id)}&jobId=${encodeURIComponent(queued.job.id)}`);
      } catch (cause) {
        setAngleQueueError(cause instanceof Error ? cause.message : "Could not queue angle generation.");
      }
      return;
    }
    setLocation(`/catalog?tab=${draftRef.current.mode === "story" ? "stories" : "thoughts"}`);
  };

  if (loaded.isLoading) {
    return <main className="animate-v5in" style={{ padding: "60px 56px" }}><p>Loading capture…</p></main>;
  }
  if (loaded.error) {
    return <main className="animate-v5in" style={{ padding: "60px 56px" }}><p role="alert">We could not load this capture.</p></main>;
  }

  const story = mode === "story";
  const hasContent = Boolean(content.trim());
  const saving = saveState === "saving" || createCapture.isPending || updateCapture.isPending;
  const queueingAngles = createAngles.isPending;
  const statusLabel = saveState === "saving"
    ? "Saving…"
    : saveState === "error"
      ? "Could not save"
      : saveState === "saved" && serverStatus === "incomplete"
        ? "Saved · Unfinished"
        : saveState === "saved" ? "Saved" : "";

  return (
    <main className="animate-v5in" style={{ maxWidth: "800px", padding: "60px 56px 130px" }}>
      <p style={{ margin: "0 0 10px", fontSize: "11px", letterSpacing: "0.18em", textTransform: "uppercase", color: "var(--color-accent-700)" }}>Step one · Capture</p>
      <h1 style={{ margin: "0 0 12px", fontFamily: "var(--font-heading)", fontWeight: "600", fontSize: "46px", lineHeight: "1.05", letterSpacing: "-0.03em" }}>{story ? "What happened?" : "What's on your mind?"}</h1>
      <p style={{ margin: "0 0 34px", fontSize: "19px", color: "var(--color-neutral-700)", maxWidth: "44ch" }}>{story ? "One thing that actually happened. Save it now; angles come next." : "One line is enough. We'll come back to it."}</p>

      <div role="tablist" aria-label="Capture mode" style={{ display: "flex", gap: "26px", borderBottom: "1px solid var(--color-text)", marginBottom: "26px" }}>
        {(["thought", "story"] as CaptureMode[]).map((nextMode) => {
          const isActive = mode === nextMode;
          const blocked = persistedMode === "story" && nextMode === "thought";
          return (
            <button key={nextMode} type="button" role="tab" aria-selected={isActive} aria-disabled={blocked} data-testid={`tab-capture-${nextMode}`} disabled={blocked} onClick={() => {
              const next = { ...draftRef.current, mode: nextMode };
              draftRef.current = next;
              setMode(nextMode);
            }} style={{ padding: "0 0 10px", border: "0", borderBottom: `2px solid ${isActive ? "#0088b0" : "transparent"}`, background: "none", cursor: blocked ? "not-allowed" : "pointer", fontFamily: "var(--font-body)", fontSize: "17px", fontWeight: isActive ? 600 : 400, color: isActive ? "var(--color-text)" : "var(--color-neutral-700)", marginBottom: "-1px", opacity: blocked ? 0.45 : 1 }}>
              {nextMode === "thought" ? "Thought" : "Story"}
            </button>
          );
        })}
      </div>

      <label htmlFor="capture-title" style={{ display: "block", marginBottom: "7px", fontSize: "13px", color: "var(--color-neutral-700)" }}>Title <span style={{ color: "var(--color-neutral-500)" }}>(optional)</span></label>
      <input id="capture-title" data-testid="input-capture-title" value={title} onChange={(event) => { const value = event.target.value; setTitle(value); draftRef.current = { ...draftRef.current, title: value }; }} placeholder="We'll name it if you leave this blank" maxLength={180} style={{ width: "100%", marginBottom: "16px", padding: "13px 16px", border: "1px solid var(--color-neutral-300)", borderRadius: "8px", background: "#fff", fontSize: "16px", color: "var(--color-text)" }} />
      <label htmlFor="capture-body" style={{ display: "block", marginBottom: "7px", fontSize: "13px", color: "var(--color-neutral-700)" }}>{story ? "Your story" : "Your thought"}</label>
      <textarea id="capture-body" data-testid="textarea-capture-body" value={content} onChange={(event) => { const value = event.target.value; setContent(value); draftRef.current = { ...draftRef.current, body: value }; }} placeholder={story ? "Start where it started — the moment, the place, who was there." : "A sentence, a half-thought, a question."} style={{ width: "100%", minHeight: story ? "260px" : "150px", padding: "24px", border: "1px solid var(--color-neutral-300)", borderRadius: "10px", background: "#fff", fontSize: "19px", lineHeight: "1.65", color: "var(--color-text)", resize: "vertical", boxShadow: "inset 0 1px 2px rgba(32,30,29,0.05)" }} />

      <div style={{ display: "flex", alignItems: "center", gap: "14px", margin: "18px 0 34px", minHeight: "22px" }}>
        {statusLabel && <span data-testid="status-capture-save" role={saveState === "error" ? "alert" : "status"} style={{ fontSize: "14px", color: saveState === "error" ? "#a33a32" : "var(--color-neutral-600)" }}>{statusLabel}</span>}
        {errorMessage && <span style={{ fontSize: "14px", color: "#a33a32" }}>{errorMessage}</span>}
        {angleQueueError && <span data-testid="status-angle-queue-error" role="alert" style={{ fontSize: "14px", color: "#a33a32" }}>{angleQueueError}</span>}
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", gap: "18px", alignItems: "center" }}>
        <button type="button" data-testid="button-save-capture" disabled={!hasContent || queueingAngles} onClick={() => void submit("save")} className="btn btn-primary" style={{ borderRadius: "8px", fontSize: "17px", padding: "12px 26px" }}>{saving || queueingAngles ? (queueingAngles ? "Finding angles…" : "Saving…") : story ? "Find my angles" : "Save to catalog"}</button>
        <button type="button" data-testid="button-save-capture-later" disabled={!hasContent} onClick={() => void submit("later")} style={{ background: "none", border: "0", padding: "0", cursor: hasContent ? "pointer" : "not-allowed", fontFamily: "var(--font-body)", fontSize: "15px", color: hasContent ? "var(--color-text)" : "var(--color-neutral-400)" }}>Save for later</button>
      </div>
    </main>
  );
}
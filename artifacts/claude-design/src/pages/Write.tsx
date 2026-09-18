import { useEffect, useRef, useState } from "react";
import { useLocation, useSearch } from "wouter";
import {
  getGetCatalogQueryKey,
  getGetDraftQueryKey,
  useCreateDraft,
  useGetDraft,
  useUpdateBriefItem,
  useUpdateDraft,
  getGetHomeQueryKey,
  getGetPlanQueryKey,
  getListPublicationsQueryKey,
  usePublishDraft,
  exportDraft,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import type { BriefItem } from "@workspace/api-client-react/schemas";

function errorText(error: unknown) {
  return error instanceof Error ? error.message : "Something went wrong. Please try again.";
}

export default function Write() {
  const [, setLocation] = useLocation();
  const params = new URLSearchParams(useSearch());
  const draftId = params.get("draftId") ?? "";
  const queryClient = useQueryClient();
  const draft = useGetDraft(draftId, { query: { enabled: Boolean(draftId), queryKey: getGetDraftQueryKey(draftId) } });
  const update = useUpdateDraft();
  const updateItem = useUpdateBriefItem();
  const create = useCreateDraft();
  const publish = usePublishDraft();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const versionRef = useRef(0);
  const [dirty, setDirty] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const local = useRef({ title: "", body: "", dirty: false });
  const timer = useRef<number | undefined>(undefined);
  const saving = useRef(false);
  const savePromise = useRef<Promise<void> | null>(null);

  useEffect(() => {
    const value = draft.data;
    if (!value) return;
    versionRef.current = value.version;
    if (!local.current.dirty && !saving.current) {
      setTitle(value.title); setBody(value.body);
      local.current = { title: value.title, body: value.body, dirty: false };
    }
  }, [draft.data]);

  const save = async () => {
    if (savePromise.current) return savePromise.current;
    const run = async () => {
      if (!draftId || !local.current.dirty) return;
      saving.current = true; setSaveError(null);
      let conflicts = 0;
      try {
        while (local.current.dirty && conflicts <= 2) {
          const snapshot = { title: local.current.title, body: local.current.body };
          try {
            const result = await update.mutateAsync({ draftId, data: { baseVersion: versionRef.current, ...snapshot } });
            versionRef.current = result.version;
            if (local.current.title === snapshot.title && local.current.body === snapshot.body) {
              local.current.dirty = false; setDirty(false);
            }
            queryClient.setQueryData(getGetDraftQueryKey(draftId), (old: typeof draft.data) => old ? { ...old, ...result } : result);
            void queryClient.invalidateQueries({ queryKey: getGetCatalogQueryKey({ tab: "drafts", limit: 15 }) });
          } catch (cause) {
            const conflict = cause as { status?: number; data?: { currentVersion?: number } };
            if (conflict.status !== 409) throw cause;
            conflicts += 1;
            if (typeof conflict.data?.currentVersion === "number") { versionRef.current = conflict.data.currentVersion; }
            else {
              const current = await draft.refetch();
              if (typeof current.data?.version === "number") { versionRef.current = current.data.version; }
            }
          }
        }
        if (local.current.dirty) throw new Error("This draft changed elsewhere. Your edits are still here; try Save again.");
      } catch (cause) {
        setSaveError(errorText(cause));
      } finally {
        saving.current = false;
        savePromise.current = null;
      }
    };
    savePromise.current = run();
    return savePromise.current;
  };
  const edit = (nextTitle: string, nextBody: string) => {
    setTitle(nextTitle); setBody(nextBody);
    local.current = { title: nextTitle, body: nextBody, dirty: true }; setDirty(true);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void save(), 700);
  };
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const job = draft.data?.latestJob;
  useEffect(() => {
    if (!draftId || !job || (job.status !== "queued" && job.status !== "running")) return;
    const interval = window.setInterval(() => void draft.refetch(), 2000);
    return () => window.clearInterval(interval);
  }, [draftId, job?.status, draft.refetch]);

  const retry = async () => {
    if (!draft.data?.angleId) return;
    try {
      const result = await create.mutateAsync({ angleId: draft.data.angleId });
      setLocation(`/write?draftId=${encodeURIComponent(result.draftId)}&jobId=${encodeURIComponent(result.job.id)}`);
      void draft.refetch();
    } catch (cause) { setSaveError(errorText(cause)); }
  };
  const resolve = async (item: BriefItem) => {
    await save();
    const previous = queryClient.getQueryData<typeof draft.data>(getGetDraftQueryKey(draftId));
    queryClient.setQueryData(getGetDraftQueryKey(draftId), (old: typeof draft.data) => old ? {
      ...old,
      items: old.items.map(candidate => candidate.id === item.id ? { ...candidate, resolved: !item.resolved } : candidate),
    } : old);
    try {
      const result = await updateItem.mutateAsync({ briefItemId: item.id, data: { resolved: !item.resolved } });
      const detail = result as unknown as { version?: number; completeness?: number; items?: BriefItem[] };
      if (typeof detail.version === "number") { versionRef.current = detail.version; }
      if (detail.items) queryClient.setQueryData(getGetDraftQueryKey(draftId), (old: typeof draft.data) => old ? { ...old, ...detail } : old);
      else await queryClient.invalidateQueries({ queryKey: getGetDraftQueryKey(draftId) });
      void queryClient.invalidateQueries({ queryKey: getGetCatalogQueryKey({ tab: "drafts", limit: 15 }) });
      if (local.current.dirty) void save();
    } catch (cause) {
      queryClient.setQueryData(getGetDraftQueryKey(draftId), previous);
      setSaveError(errorText(cause));
    }
  };

  if (!draftId) return <main style={{ padding: 60 }}><p role="alert">Choose an angle to start a draft.</p></main>;
  if (draft.isLoading) return <main style={{ padding: 60 }}><p>Loading your draft…</p></main>;
  if (draft.error || !draft.data) return <main style={{ padding: 60 }}><p role="alert">We could not load this draft.</p></main>;
  const d = draft.data;
  const published = d.status === "published";
  const preparing = job?.status === "queued" || job?.status === "running";
  const publishNow = async () => {
    await save();
    try {
      const result = await publish.mutateAsync({ draftId, data: { channel: "export" } });
      queryClient.setQueryData(getGetDraftQueryKey(draftId), (old: typeof draft.data) =>
        old ? { ...old, ...result.draft } : old
      );
      setTitle(result.draft.title); setBody(result.draft.body);
      local.current = { title: result.draft.title, body: result.draft.body, dirty: false };
      setDirty(false);
      await queryClient.invalidateQueries({ queryKey: getGetDraftQueryKey(draftId) });
      await queryClient.invalidateQueries({ queryKey: getGetHomeQueryKey() });
      await queryClient.invalidateQueries({ queryKey: getGetPlanQueryKey() });
      await queryClient.invalidateQueries({ queryKey: getListPublicationsQueryKey() });
    } catch (cause) {
      const typed = cause as { data?: { error?: string; code?: string } };
      setSaveError(typed.data?.code === "draft_not_ready" || typed.data?.error === "draft_not_ready" ? "This draft is not ready to publish yet." : errorText(cause));
    }
  };
  const download = async () => {
    let markdown: string;
    try { markdown = await exportDraft(draftId); } catch { setSaveError("Export could not be downloaded."); return; }
    const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob); link.download = `${d.title || "voice-iq-draft"}.md`; link.click(); URL.revokeObjectURL(link.href);
  };
  return (
    <main className="animate-v5in" style={{ maxWidth: "1140px", padding: "44px 56px 130px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 20, marginBottom: 36, alignItems: "center" }}>
        <button type="button" onClick={() => d.angle?.captureId && setLocation(`/angles?captureId=${encodeURIComponent(d.angle.captureId)}`)} style={{ background: "none", border: 0, padding: 0, cursor: "pointer", font: "inherit", color: "var(--color-neutral-700)" }}>← Angles</button>
        <span data-testid="status-draft-save" style={{ fontSize: 12, letterSpacing: ".12em", textTransform: "uppercase", color: saveError ? "#a33a32" : "var(--color-neutral-600)" }}>{saveError ? "Save failed" : saving.current || update.isPending ? "Saving…" : dirty ? "Unsaved changes" : "Saved"}</span>
      </div>
      {saveError && <p role="alert" data-testid="status-draft-error" style={{ color: "#a33a32" }}>{saveError}</p>}
      {preparing && <div role="status" data-testid="status-brief-preparing" style={{ padding: "16px 18px", border: "1px solid var(--color-neutral-300)", marginBottom: 24 }}>Preparing your evidence-backed brief…</div>}
      {job?.status === "failed" && !d.items.length && <div role="alert" data-testid="status-brief-failed" style={{ padding: "16px 18px", border: "1px solid #d7aaa3", marginBottom: 24 }}>Brief generation failed. <button type="button" className="btn btn-secondary" onClick={() => void retry()} disabled={create.isPending}>{create.isPending ? "Retrying…" : "Retry brief"}</button></div>}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 56 }}>
        <section style={{ flex: "2 1 480px", minWidth: 320 }}>
          <p style={{ margin: "0 0 10px", fontSize: 11, letterSpacing: ".18em", textTransform: "uppercase", color: "var(--color-accent-700)" }}>Step three · Write</p>
          {published && <p role="status" style={{ padding: "12px 16px", border: "1px solid #9abda3", color: "#317044" }}>Published via Markdown export. This draft is read-only.</p>}
          <input disabled={published} aria-label="Draft title" data-testid="input-draft-title" value={title} onChange={e => edit(e.target.value, body)} style={{ width: "100%", border: 0, background: "transparent", fontFamily: "var(--font-heading)", fontSize: 44, fontWeight: 600, marginBottom: 24, outline: "none" }} />
          <textarea disabled={published} aria-label="Draft body" data-testid="textarea-draft-body" value={body} onChange={e => edit(title, e.target.value)} placeholder="Start with the moment it happened." style={{ width: "100%", minHeight: 440, padding: 30, border: "1px solid var(--color-neutral-300)", borderRadius: 10, background: "#fff", font: "19px/1.75 var(--font-body)", resize: "vertical" }} />
          <div style={{ display: "flex", gap: 10, marginTop: 14 }}>
            {!published && <button type="button" className="btn btn-primary" onClick={() => void publishNow()} disabled={publish.isPending || dirty || preparing || d.status !== "ready"}>{publish.isPending ? "Publishing…" : "Publish as Markdown"}</button>}
            {!published && d.status !== "ready" && <span style={{ alignSelf: "center", fontSize: 13, color: "var(--color-neutral-600)" }}>Finish the draft before publishing.</span>}
            {published && <button type="button" className="btn btn-secondary" onClick={() => void download()}>Download Markdown</button>}
          </div>
          <p data-testid="text-draft-metrics" style={{ color: "var(--color-neutral-600)" }}>{d.wordCount} words · {Math.round(d.completeness * 100)}% complete · {d.revisionCount} revision {d.revisionCount === 1 ? "snapshot" : "snapshots"} · version {d.version}</p>
        </section>
        <aside style={{ flex: "1 1 250px", minWidth: 240, borderLeft: "1px solid var(--color-divider)", paddingLeft: 28 }}>
          <p style={{ margin: "0 0 22px", fontSize: 11, letterSpacing: ".18em", textTransform: "uppercase", color: "var(--color-neutral-600)" }}>Your brief</p>
          {!d.items.length && <p>{preparing ? "Your brief will appear here shortly." : "No brief items yet."}</p>}
          {[...d.items].sort((a, b) => a.position - b.position).map(item => <BriefItemView key={item.id} item={item} onResolve={() => void resolve(item)} />)}
        </aside>
      </div>
    </main>
  );
}

function BriefItemView({ item, onResolve }: { item: BriefItem; onResolve: () => void }) {
  return <div data-testid={`brief-item-${item.id}`} style={{ marginBottom: 26, opacity: item.resolved ? .65 : 1 }}>
    <p style={{ margin: "0 0 4px", fontSize: 11, letterSpacing: ".14em", textTransform: "uppercase", color: item.kind === "angle" ? "var(--color-accent-700)" : "var(--color-neutral-600)" }}>{item.label}</p>
    <p style={{ margin: 0, fontSize: 17, lineHeight: 1.5 }}>{item.body}</p>
    {item.kind === "proof" && <p style={{ margin: "8px 0 0", fontSize: 14, fontStyle: "italic", color: "var(--color-neutral-600)" }}>Persisted evidence</p>}
    {item.kind === "open_question" && <label style={{ display: "block", marginTop: 9, fontSize: 14 }}><input type="checkbox" checked={item.resolved} onChange={onResolve} /> Answered</label>}
  </div>;
}
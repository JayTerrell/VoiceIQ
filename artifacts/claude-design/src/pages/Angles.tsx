import { useEffect, useMemo, useState } from "react";
import { useLocation, useSearch } from "wouter";
import {
  getGetCaptureAnglesQueryKey,
  getGetCaptureAnglesStatusQueryKey,
  getGetCaptureQueryKey,
  getGetCatalogQueryKey,
  getGetJobQueryKey,
  useCreateCaptureAngles,
  useDismissAngle,
  useGetCapture,
  useGetCaptureAngles,
  useGetCaptureAnglesStatus,
  useGetJob,
  useCreateDraft,
  useCreateSeries,
} from "@workspace/api-client-react";
import type { Angle } from "@workspace/api-client-react/schemas";
import { useQueryClient } from "@tanstack/react-query";

function statusCopy(kind: string | undefined, status: string | undefined) {
  if (status === "failed") return "Angle generation stopped. Your capture is safe; retry when you’re ready.";
  if (status === "succeeded") return "Your defensible angles are ready.";
  if (kind === "extract_capture") return "Reading the story for evidence…";
  if (kind === "find_angles") return "Finding angles grounded in your evidence…";
  return "Queued for evidence review…";
}

function AngleCard({
  angle,
  onDismiss,
  dismissing,
  onDraft,
  drafting,
  onSeries,
  creatingSeries,
}: {
  angle: Angle;
  onDismiss: (angle: Angle) => void;
  dismissing: boolean;
  onDraft: (angle: Angle) => void;
  drafting: boolean;
  onSeries: (angle: Angle) => void;
  creatingSeries: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [showForm, setShowForm] = useState(false);
  return (
    <article data-testid={`card-angle-${angle.id}`} style={{ padding: "30px 0", borderTop: "1px solid var(--color-text)" }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: "20px", alignItems: "flex-start" }}>
        <div style={{ flex: "1 1 500px" }}>
          <div style={{ display: "flex", gap: "10px", alignItems: "center", marginBottom: "9px" }}>
            <span style={{ fontSize: "11px", letterSpacing: "0.15em", textTransform: "uppercase", color: "var(--color-accent-700)" }}>{angle.risk === "exposed" ? "Exposed" : "Safe"} angle</span>
            <span style={{ fontSize: "12px", color: "var(--color-neutral-600)" }}>Score {Math.round(angle.score * 100)}%</span>
          </div>
          <h2 data-testid={`title-angle-${angle.id}`} style={{ margin: "0 0 9px", fontFamily: "var(--font-heading)", fontSize: "30px", lineHeight: "1.12", letterSpacing: "-0.025em" }}>{angle.title}</h2>
          <p data-testid={`premise-angle-${angle.id}`} style={{ margin: "0 0 18px", fontSize: "18px", lineHeight: "1.5", color: "var(--color-neutral-800)" }}>{angle.premise}</p>
          <button type="button" data-testid={`button-why-angle-${angle.id}`} onClick={() => setOpen((value) => !value)} style={{ padding: "0", border: "0", background: "none", color: "var(--color-accent-700)", cursor: "pointer", font: "inherit", fontSize: "15px" }}>
            {open ? "Hide why you can say this" : "Why you can say this"} {open ? "↑" : "↓"}
          </button>
          {open && (
            <div data-testid={`evidence-angle-${angle.id}`} style={{ marginTop: "18px", paddingLeft: "18px", borderLeft: "2px solid var(--color-accent-200)" }}>
              <p style={{ margin: "0 0 18px", fontStyle: "italic", fontSize: "17px", lineHeight: "1.5", color: "var(--color-neutral-800)" }}>{angle.rationale}</p>
              {angle.evidence.map((evidence) => (
                <div key={evidence.id} data-testid={`proof-angle-${angle.id}-${evidence.id}`} style={{ marginTop: "16px", paddingTop: "13px", borderTop: "1px solid var(--color-divider)" }}>
                  <p style={{ margin: "0 0 5px", fontSize: "12px", letterSpacing: "0.08em", textTransform: "uppercase", color: "var(--color-neutral-600)" }}>{evidence.title} · {evidence.role}</p>
                  <p style={{ margin: "0 0 6px", fontSize: "15px", color: "var(--color-neutral-800)" }}>{evidence.statement}</p>
                  <p style={{ margin: "0", fontSize: "15px", lineHeight: "1.5", fontStyle: "italic", color: "var(--color-neutral-700)" }}>“{evidence.quote}”</p>
                </div>
              ))}
            </div>
          )}
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: "12px", alignItems: "flex-end" }}>
           <button type="button" data-testid={`button-draft-angle-${angle.id}`} onClick={() => onDraft(angle)} disabled={drafting} className="btn btn-primary" style={{ fontSize: "14px" }}>{drafting ? "Starting…" : "Draft this angle"}</button>
          <button type="button" data-testid={`button-series-angle-${angle.id}`} onClick={() => onSeries(angle)} disabled={creatingSeries} className="btn btn-secondary" style={{ fontSize: "14px" }}>{creatingSeries ? "Building…" : "Turn into a series"}</button>
          <button type="button" data-testid={`button-dismiss-angle-${angle.id}`} onClick={() => setShowForm((value) => !value)} className="btn btn-ghost" style={{ fontSize: "14px" }}>Dismiss</button>
        </div>
      </div>
      {showForm && (
        <form onSubmit={(event) => { event.preventDefault(); if (reason.trim()) onDismiss(angle); }} style={{ display: "flex", gap: "10px", alignItems: "center", marginTop: "18px", justifyContent: "flex-end" }}>
          <label htmlFor={`dismiss-reason-${angle.id}`} style={{ fontSize: "13px", color: "var(--color-neutral-700)" }}>Reason</label>
          <input id={`dismiss-reason-${angle.id}`} data-testid={`input-dismiss-reason-${angle.id}`} value={reason} onChange={(event) => setReason(event.target.value)} maxLength={500} placeholder="Not useful right now" style={{ minWidth: "220px", padding: "9px 12px", border: "1px solid var(--color-neutral-300)", borderRadius: "6px", background: "#fff" }} />
          <button type="submit" data-testid={`button-confirm-dismiss-${angle.id}`} disabled={!reason.trim() || dismissing} className="btn btn-secondary">{dismissing ? "Dismissing…" : "Confirm"}</button>
        </form>
      )}
    </article>
  );
}

export default function Angles() {
  const [, setLocation] = useLocation();
  const search = useSearch();
  const query = new URLSearchParams(search);
  const captureId = query.get("captureId");
  const initialJobId = query.get("jobId");
  const queryClient = useQueryClient();
  const [jobId, setJobId] = useState(initialJobId);
  const [showMore, setShowMore] = useState(false);
  const [queueError, setQueueError] = useState<string | null>(null);
  const [dismissError, setDismissError] = useState<string | null>(null);
  const capture = useGetCapture(captureId ?? "", { query: { enabled: Boolean(captureId), queryKey: getGetCaptureQueryKey(captureId ?? "") } });
  const angles = useGetCaptureAngles(captureId ?? "", { query: { enabled: Boolean(captureId), queryKey: getGetCaptureAnglesQueryKey(captureId ?? "") } });
  const angleStatus = useGetCaptureAnglesStatus(captureId ?? "", { query: { enabled: Boolean(captureId), queryKey: getGetCaptureAnglesStatusQueryKey(captureId ?? "") } });
  const urlJob = useGetJob(initialJobId ?? "", { query: { enabled: Boolean(initialJobId), queryKey: getGetJobQueryKey(initialJobId ?? "") } });
  const job = useGetJob(jobId ?? "", { query: { enabled: Boolean(jobId), queryKey: getGetJobQueryKey(jobId ?? "") } });
  const createAngles = useCreateCaptureAngles();
  const dismissAngle = useDismissAngle();
  const createDraft = useCreateDraft();
  const createSeries = useCreateSeries();
  const [draftingAngleId, setDraftingAngleId] = useState<string | null>(null);
  const [seriesAngleId, setSeriesAngleId] = useState<string | null>(null);

  useEffect(() => {
    if (!captureId) {
      setJobId(null);
      return;
    }
    if (!initialJobId) {
      setJobId(angleStatus.data?.latestJob?.id ?? null);
      return;
    }
    if (urlJob.data) {
      setJobId(urlJob.data.captureId === captureId ? urlJob.data.id : (angleStatus.data?.latestJob?.id ?? null));
    } else if (urlJob.error || !urlJob.isLoading) {
      setJobId(angleStatus.data?.latestJob?.id ?? null);
    }
  }, [angleStatus.data?.latestJob?.id, captureId, initialJobId, urlJob.data, urlJob.error, urlJob.isLoading]);
  useEffect(() => {
    if (!jobId || !job.data || (job.data.status !== "queued" && job.data.status !== "running")) return;
    const timer = window.setInterval(() => {
      void queryClient.invalidateQueries({ queryKey: getGetJobQueryKey(jobId) });
      void queryClient.invalidateQueries({ queryKey: getGetCaptureAnglesStatusQueryKey(captureId ?? "") });
    }, 2000);
    return () => window.clearInterval(timer);
  }, [captureId, job.data, jobId, queryClient]);
  useEffect(() => {
    if (job.data?.status === "succeeded" || angleStatus.data?.latestJob?.status === "succeeded") {
      void queryClient.invalidateQueries({ queryKey: getGetCaptureAnglesQueryKey(captureId ?? "") });
      void queryClient.invalidateQueries({ queryKey: getGetCatalogQueryKey({ tab: "angles", limit: 15 }) });
    }
  }, [angleStatus.data?.latestJob?.status, captureId, job.data?.status, queryClient]);

  const listed = angles.data ?? angleStatus.data?.angles ?? [];
  const shortlisted = useMemo(() => listed.filter((angle) => angle.status === "shortlisted"), [listed]);
  const proposed = useMemo(() => listed.filter((angle) => angle.status !== "shortlisted"), [listed]);
  const visibleProposed = showMore ? proposed : proposed.slice(0, 0);
  const currentJob = job.data?.captureId === captureId ? job.data : angleStatus.data?.latestJob;
  const activeJob = currentJob?.status === "queued" || currentJob?.status === "running";

  const queue = async () => {
    if (!captureId) return;
    setQueueError(null);
    try {
      const result = await createAngles.mutateAsync({ captureId });
      setJobId(result.job.id);
      setLocation(`/angles?captureId=${encodeURIComponent(captureId)}&jobId=${encodeURIComponent(result.job.id)}`);
      void queryClient.invalidateQueries({ queryKey: getGetCaptureAnglesQueryKey(captureId) });
    } catch (cause) {
      setQueueError(cause instanceof Error ? cause.message : "Could not queue angle generation.");
    }
  };
  const dismiss = async (angle: Angle, reason: string) => {
    setDismissError(null);
    try {
      await dismissAngle.mutateAsync({ angleId: angle.id, data: { reason } });
      await queryClient.invalidateQueries({ queryKey: getGetCaptureAnglesQueryKey(captureId ?? "") });
      await queryClient.invalidateQueries({ queryKey: getGetCatalogQueryKey({ tab: "angles", limit: 15 }) });
      await queryClient.invalidateQueries({ queryKey: getGetCatalogQueryKey({ tab: "thoughts", limit: 1 }) });
    } catch (cause) {
      setDismissError(cause instanceof Error ? cause.message : "Could not dismiss this angle.");
    }
  };
  const draft = async (angle: Angle) => {
    setDraftingAngleId(angle.id);
    try {
      const result = await createDraft.mutateAsync({ angleId: angle.id });
      setLocation(`/write?draftId=${encodeURIComponent(result.draftId)}&jobId=${encodeURIComponent(result.job.id)}`);
      void queryClient.invalidateQueries({ queryKey: getGetCatalogQueryKey({ tab: "drafts", limit: 15 }) });
    } catch (cause) {
      setQueueError(cause instanceof Error ? cause.message : "Could not start this draft.");
    } finally { setDraftingAngleId(null); }
  };
  const series = async (angle: Angle) => {
    setSeriesAngleId(angle.id);
    try {
      const result = await createSeries.mutateAsync({ data: { title: angle.title, spine: angle.premise, sourceAngleId: angle.id, partCount: 3 } });
      setLocation(`/series?seriesId=${encodeURIComponent(result.series.id)}`);
    } catch (cause) {
      setQueueError(cause instanceof Error ? cause.message : "Could not start the series.");
    } finally { setSeriesAngleId(null); }
  };

  if (!captureId) return <main className="animate-v5in" style={{ padding: "60px 56px" }}><p role="alert">Choose a story to find angles from.</p></main>;
  if (capture.isLoading) return <main className="animate-v5in" style={{ padding: "60px 56px" }}><p>Loading your story…</p></main>;

  return (
    <main className="animate-v5in" style={{ maxWidth: "920px", padding: "60px 56px 130px" }}>
      <button type="button" data-testid="button-angles-back" onClick={() => setLocation(`/capture?id=${encodeURIComponent(captureId)}`)} style={{ background: "none", border: "0", padding: "0", marginBottom: "22px", cursor: "pointer", fontFamily: "var(--font-body)", fontSize: "15px", color: "var(--color-neutral-700)" }}>← Story</button>
      <p style={{ margin: "0 0 10px", fontSize: "11px", letterSpacing: "0.18em", textTransform: "uppercase", color: "var(--color-accent-700)" }}>Step two · Choose an angle</p>
      <h1 data-testid="heading-angles" style={{ margin: "0 0 12px", fontFamily: "var(--font-heading)", fontWeight: "600", fontSize: "46px", lineHeight: "1.05", letterSpacing: "-0.03em" }}>{capture.data?.title ?? "Your story"}</h1>
      <p style={{ margin: "0 0 36px", fontSize: "19px", color: "var(--color-neutral-700)", maxWidth: "58ch" }}>Specific, defensible ways to turn this story into a post — each one backed by something you can prove.</p>

      {(activeJob || currentJob?.status === "failed" || queueError || (jobId && job.isLoading) || angleStatus.isLoading) && (
        <div data-testid="status-angle-job" role={currentJob?.status === "failed" || queueError ? "alert" : "status"} style={{ marginBottom: "28px", padding: "18px 20px", border: "1px solid var(--color-neutral-300)", borderRadius: "8px", background: "#fdfdfc" }}>
          <p style={{ margin: "0 0 10px", color: currentJob?.status === "failed" || queueError ? "#a33a32" : "var(--color-neutral-700)" }}>{job.isLoading || angleStatus.isLoading ? "Checking generation status…" : statusCopy(currentJob?.kind, currentJob?.status)}</p>
          {currentJob?.status === "failed" && <button type="button" data-testid="button-retry-angles" onClick={() => void queue()} className="btn btn-secondary">Retry angle generation</button>}
          {queueError && <button type="button" data-testid="button-retry-angles-error" onClick={() => void queue()} className="btn btn-secondary">Try again</button>}
        </div>
      )}
      {dismissError && <p data-testid="status-dismiss-error" role="alert" style={{ color: "#a33a32" }}>{dismissError}</p>}
      {!activeJob && currentJob?.status === "succeeded" && !listed.length && <div data-testid="empty-angles-defensible" style={{ padding: "28px 0", borderTop: "1px solid var(--color-text)" }}><h2 style={{ fontFamily: "var(--font-heading)", fontSize: "28px" }}>No defensible angles yet.</h2><p>We couldn’t find a claim we could support with your evidence. Add more context to the story or try again later.</p></div>}

       {shortlisted.map((angle) => <AngleCard key={angle.id} angle={angle} drafting={draftingAngleId === angle.id} onDraft={draft} onSeries={series} creatingSeries={seriesAngleId === angle.id} dismissing={dismissAngle.isPending} onDismiss={(item) => { const form = document.getElementById(`dismiss-reason-${item.id}`) as HTMLInputElement | null; void dismiss(item, form?.value ?? ""); }} />)}
      {proposed.length > 0 && (
        <div style={{ marginTop: shortlisted.length ? "12px" : "0" }}>
          <button type="button" data-testid="button-toggle-proposed-angles" onClick={() => setShowMore((value) => !value)} className="btn btn-ghost">{showMore ? "Show fewer angles" : `Show ${proposed.length} more angle${proposed.length === 1 ? "" : "s"}`}</button>
           {visibleProposed.map((angle) => <AngleCard key={angle.id} angle={angle} drafting={draftingAngleId === angle.id} onDraft={draft} onSeries={series} creatingSeries={seriesAngleId === angle.id} dismissing={dismissAngle.isPending} onDismiss={(item) => { const form = document.getElementById(`dismiss-reason-${item.id}`) as HTMLInputElement | null; void dismiss(item, form?.value ?? ""); }} />)}
        </div>
      )}
      {!activeJob && currentJob?.status !== "failed" && (
        <div style={{ marginTop: "38px", paddingTop: "20px", borderTop: "1px solid var(--color-divider)" }}>
          <button type="button" data-testid="button-find-more-angles" onClick={() => void queue()} disabled={createAngles.isPending} className="btn btn-secondary">{createAngles.isPending ? "Queuing…" : listed.length ? "Find more angles" : "Find angles"}</button>
        </div>
      )}
    </main>
  );
}
import { useEffect, useState } from "react";
import { useLocation, useSearch } from "wouter";
import {
  getGetSeriesQueryKey,
  getListSeriesQueryKey,
  getGetPlanQueryKey,
  useGetSeries,
  useListSeries,
  useScheduleSeries,
  useCreateSeriesPartDraft,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import type { Series as SeriesModel, SeriesDetail } from "@workspace/api-client-react/schemas";

const buttonStyle = { fontSize: 14, borderRadius: 7 };

function SeriesCard({ series, onOpen }: { series: SeriesModel; onOpen: () => void }) {
  return <article data-testid={`card-series-${series.id}`} style={{ padding: "22px 0", borderTop: "1px solid var(--color-text)" }}>
    <div style={{ display: "flex", justifyContent: "space-between", gap: 20 }}>
      <div>
        <p style={{ margin: "0 0 5px", fontSize: 11, letterSpacing: ".14em", textTransform: "uppercase", color: "var(--color-accent-700)" }}>{series.status} · {series.partCount} parts</p>
        <h2 style={{ margin: "0 0 7px", fontFamily: "var(--font-heading)", fontSize: 28 }}>{series.title}</h2>
        <p style={{ margin: 0, color: "var(--color-neutral-700)" }}>{series.spine}</p>
      </div>
      <button className="btn btn-secondary" style={buttonStyle} onClick={onOpen}>Open series</button>
    </div>
  </article>;
}

function SeriesDetailView({ id }: { id: string }) {
  const [, setLocation] = useLocation();
  const queryClient = useQueryClient();
  const detail = useGetSeries(id, { query: { queryKey: getGetSeriesQueryKey(id) } });
  const schedule = useScheduleSeries();
  const createPartDraft = useCreateSeriesPartDraft();
  const [message, setMessage] = useState<string | null>(null);
  const series = detail.data as SeriesDetail | undefined;
  const busy = series?.job?.status === "queued" || series?.job?.status === "running" || series?.status === "pending" || series?.status === "generating";
  useEffect(() => {
    if (!busy) return;
    const timer = window.setInterval(() => void detail.refetch(), 2000);
    return () => window.clearInterval(timer);
  }, [busy, detail.refetch]);
  if (detail.isLoading) return <p>Loading series…</p>;
  if (!series) return <p role="alert">Series not found.</p>;
  const scheduleIt = async () => {
    setMessage(null);
    try {
      const result = await schedule.mutateAsync({ seriesId: id });
      setMessage(`${result.slots.length} parts scheduled in your plan.`);
      void queryClient.invalidateQueries({ queryKey: getGetPlanQueryKey() });
      void queryClient.invalidateQueries({ queryKey: getListSeriesQueryKey() });
      void detail.refetch();
    } catch (error) {
      const typed = error as { data?: { code?: string; error?: string; available?: number; required?: number } };
      const code = typed.data?.code ?? typed.data?.error;
      setMessage(code === "no_active_plan" ? "Create an active plan before scheduling a series." : code === "not_enough_slots" ? `This plan has ${typed.data?.available ?? 0} open slots, but this series needs ${typed.data?.required ?? series.partCount}.` : error instanceof Error ? error.message : "Could not schedule this series.");
    }
  };
  return <div>
    <button className="btn btn-ghost" onClick={() => setLocation("/series")}>← All series</button>
    <p style={{ margin: "22px 0 8px", fontSize: 11, letterSpacing: ".16em", textTransform: "uppercase", color: "var(--color-accent-700)" }}>{series.status}</p>
    <h1 style={{ margin: "0 0 10px", fontFamily: "var(--font-heading)", fontSize: 46 }}>{series.title}</h1>
    <p style={{ fontSize: 19, color: "var(--color-neutral-700)" }}>{series.spine}</p>
    {busy && <p role="status">Building the parts from your evidence…</p>}
    {series.status === "ready" && <button className="btn btn-primary" onClick={() => void scheduleIt()} disabled={schedule.isPending}>{schedule.isPending ? "Scheduling…" : "Schedule this series"}</button>}
    {message && <p role="status" style={{ color: message.includes("Could") ? "#a33a32" : "var(--color-neutral-700)" }}>{message}</p>}
    <section style={{ marginTop: 35 }}>
      <h2 style={{ fontFamily: "var(--font-heading)", fontSize: 26 }}>Parts</h2>
      {series.parts.map((part) => <article key={part.id} style={{ padding: "18px 0", borderTop: "1px solid var(--color-divider)", display: "flex", justifyContent: "space-between", gap: 16 }}>
        <div><p style={{ margin: 0, fontSize: 11, letterSpacing: ".13em", textTransform: "uppercase", color: "var(--color-neutral-600)" }}>Part {part.partIndex}</p><h3 style={{ margin: "4px 0", fontFamily: "var(--font-heading)", fontSize: 21 }}>{part.title}</h3><p style={{ margin: 0, color: "var(--color-neutral-700)" }}>{part.promise}</p><small>{part.proofCount} proof items</small></div>
        {part.draftId ? <button className="btn btn-secondary" style={buttonStyle} onClick={() => setLocation(`/write?draftId=${encodeURIComponent(part.draftId!)}`)}>Open draft</button> : <button className="btn btn-secondary" style={buttonStyle} disabled={createPartDraft.isPending} onClick={async () => { try { const result = await createPartDraft.mutateAsync({ partId: part.id }); setLocation(`/write?draftId=${encodeURIComponent(result.draftId)}&jobId=${encodeURIComponent(result.job.id)}`); } catch (error) { setMessage(error instanceof Error ? error.message : "Schedule this series before drafting a part."); } }}>{createPartDraft.isPending ? "Starting…" : "Draft part"}</button>}
      </article>)}
    </section>
  </div>;
}

export default function Series() {
  const params = new URLSearchParams(useSearch());
  const id = params.get("seriesId");
  const [, setLocation] = useLocation();
  const list = useListSeries({ query: { queryKey: getListSeriesQueryKey() } });
  return <main className="animate-v5in" style={{ maxWidth: 920, padding: "60px 56px 130px" }}>
    {id ? <SeriesDetailView id={id} /> : <>
      <p style={{ margin: "0 0 10px", fontSize: 11, letterSpacing: ".18em", textTransform: "uppercase", color: "var(--color-accent-700)" }}>Publishing system</p>
      <h1 style={{ margin: "0 0 12px", fontFamily: "var(--font-heading)", fontSize: 48 }}>Series</h1>
      <p style={{ fontSize: 19, color: "var(--color-neutral-700)", marginBottom: 36 }}>Build a connected body of work from one defensible angle.</p>
      {list.isLoading && <p>Loading series…</p>}
      {!list.isLoading && !(list.data?.series?.length) && <p style={{ borderTop: "1px solid var(--color-text)", paddingTop: 22 }}>No series yet. Start one from a shortlisted angle.</p>}
      {list.data?.series?.map((series) => <SeriesCard key={series.id} series={series} onOpen={() => setLocation(`/series?seriesId=${encodeURIComponent(series.id)}`)} />)}
    </>}
  </main>;
}
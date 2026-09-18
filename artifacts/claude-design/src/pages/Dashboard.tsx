import { Link, useLocation } from "wouter";
import { useWorkspace } from "@/lib/workspace";
import { getGetCatalogQueryKey, getGetHomeQueryKey, useCreatePlanSlotDraft, useGetHome } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";

export default function Dashboard({ displayName = "Writer" }: { displayName?: string }) {
  const [_, setLocation] = useLocation();
  const { data } = useWorkspace();
  const queryClient = useQueryClient();
  const home = useGetHome({ query: { queryKey: getGetHomeQueryKey() } });

  const readyAngles = home.data?.shortlistedAngles ?? [];
  const unfinishedDraft = home.data?.currentDraft;
  const createSlotDraft = useCreatePlanSlotDraft();
  
  const published = home.data?.recentPublications ?? [];
  const download = async (path: string, title: string) => {
    const response = await fetch(path, { credentials: "include" });
    if (!response.ok) return;
    const blob = await response.blob();
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob); link.download = `${title || "voice-iq-draft"}.md`; link.click(); URL.revokeObjectURL(link.href);
  };

  return (
    <main className="animate-v5in" style={{ maxWidth: '1020px', padding: '60px 56px 130px' }}>
      <p style={{ margin: '0 0 10px', fontSize: '11px', letterSpacing: '0.18em', textTransform: 'uppercase', color: 'var(--color-accent-700)' }}>Home</p>
      <h1 data-testid="text-home-greeting" style={{ margin: '0 0 18px', fontFamily: 'var(--font-heading)', fontWeight: '600', fontSize: '54px', lineHeight: '1.02', letterSpacing: '-0.03em', maxWidth: '20ch' }}>
        {home.data?.greeting ?? (home.isLoading ? "Preparing your home…" : `Welcome back, ${displayName.split(/\s+/)[0]}.`)}
      </h1>
      <div style={{ borderBottom: '3px solid var(--color-text)', marginBottom: '4px' }}></div>
      <div style={{ borderBottom: '1px solid var(--color-text)', marginBottom: '48px' }}></div>

      {home.isLoading ? <p data-testid="status-home-plan-loading" style={{ marginBottom: 40 }}>Checking your plan…</p> : home.error ? <p role="alert" data-testid="status-home-plan-error" style={{ color: "#a33a32", marginBottom: 40 }}>We couldn’t load your plan right now.</p> : (
        <section data-testid="section-home-plan" style={{ marginBottom: 52 }}>
          <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 20, borderBottom: "1px solid var(--color-text)", paddingBottom: 10, marginBottom: 20 }}>
            <h2 style={{ margin: 0, fontFamily: "var(--font-heading)", fontSize: 25 }}>Next in your plan</h2>
            <button type="button" data-testid="button-home-plan" onClick={() => setLocation("/plan")} style={{ border: 0, background: "none", color: "var(--color-accent-700)", cursor: "pointer", font: "inherit" }}>{home.data?.plan ? "Open plan →" : "Build a plan →"}</button>
          </div>
          {home.data?.nextSlots.length ? <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))", gap: 18 }}>
            {home.data.nextSlots.map((slot) => {
              const angle = slot.angleId ? readyAngles.find((item) => item.id === slot.angleId) : undefined;
              const title = slot.contentTitle ?? angle?.title ?? (slot.partId ? "Series part" : slot.captureId ? "Saved thought" : slot.angleId ? "Assigned angle" : "Unassigned slot");
              const open = async () => {
                if (slot.draftId) return setLocation(`/write?draftId=${encodeURIComponent(slot.draftId)}`);
                try {
                  if (slot.partId || slot.angleId) {
                    const result = await createSlotDraft.mutateAsync({ slotId: slot.id });
                    void queryClient.invalidateQueries({ queryKey: getGetHomeQueryKey() });
                    void queryClient.invalidateQueries({ queryKey: getGetCatalogQueryKey({ tab: "drafts", limit: 15 }) });
                    setLocation(`/write?draftId=${encodeURIComponent(result.draftId)}&jobId=${encodeURIComponent(result.job.id)}`);
                    return;
                  }
                  if (slot.captureId) {
                    setLocation(`/angles?captureId=${encodeURIComponent(slot.captureId)}`);
                    return;
                  }
                  setLocation("/capture");
                } catch {
                  return;
                }
              };
              return <button key={slot.id} type="button" data-testid={`card-home-plan-slot-${slot.id}`} onClick={() => void open()} style={{ textAlign: "left", padding: "18px", border: "1px solid var(--color-neutral-300)", borderRadius: 9, background: "#fdfdfc", cursor: "pointer", font: "inherit" }}>
                <span style={{ display: "block", fontSize: 11, letterSpacing: ".12em", textTransform: "uppercase", color: "var(--color-neutral-600)" }}>{new Date(`${slot.scheduledOn}T12:00:00`).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })}</span>
                <strong style={{ display: "block", marginTop: 8, fontFamily: "var(--font-heading)", fontSize: 21 }}>{title}</strong>
                {slot.contentSummary && <span style={{ display: "block", marginTop: 6, color: "var(--color-neutral-700)", fontSize: 14, lineHeight: 1.4 }}>{slot.contentSummary}</span>}
                {slot.partId && <span style={{ display: "block", marginTop: 7, color: "var(--color-accent-700)", fontSize: 11, letterSpacing: ".1em", textTransform: "uppercase" }}>Series · Part {slot.partIndex ?? ""}</span>}
                <span style={{ display: "block", marginTop: 7, color: "var(--color-accent-700)", fontSize: 14 }}>{slot.draftId ? "Continue draft" : slot.partId ? "Start series part" : slot.angleId ? "Start draft" : slot.captureId ? "Find an angle" : "Capture an idea"}</span>
              </button>;
            })}
          </div> : <p data-testid="empty-home-plan" style={{ margin: 0, color: "var(--color-neutral-700)" }}>No plan yet. Choose a goal to arrange the ideas in your catalog.</p>}
          {home.data && <p data-testid="text-home-weekly-progress" style={{ margin: "18px 0 0", color: "var(--color-neutral-600)", fontSize: 14 }}>This week: {home.data.weeklyPublicationProgress} / {home.data.weeklyPublicationTarget} posts · {home.data.anglesFound} angles found · {home.data.anglesUsed} used</p>}
        </section>
      )}

      {home.isLoading ? <p data-testid="status-home-drafts-loading" style={{ marginBottom: 48 }}>Checking unfinished drafts…</p> : home.error ? <p role="alert" style={{ color: "#a33a32", marginBottom: 48 }}>We couldn’t load your drafts right now.</p> : unfinishedDraft && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '28px', alignItems: 'flex-end', justifyContent: 'space-between', padding: '30px 32px', border: '1px solid var(--color-neutral-300)', borderRadius: '12px', background: '#fdfdfc', boxShadow: '0 1px 3px rgba(32,30,29,0.04)', marginBottom: '56px' }}>
          <div style={{ flex: '1 1 320px', minWidth: '260px' }}>
            <p style={{ margin: '0 0 10px', fontSize: '11px', letterSpacing: '0.18em', textTransform: 'uppercase', color: 'var(--color-accent-700)' }}>Unfinished</p>
            <h2 style={{ margin: '0 0 4px', fontFamily: 'var(--font-heading)', fontWeight: '600', fontSize: '32px', lineHeight: '1.1', letterSpacing: '-0.025em' }}>{unfinishedDraft.title}</h2>
            <p style={{ margin: '0 0 16px', fontSize: '16px', color: 'var(--color-neutral-700)' }}>{unfinishedDraft.status === "ready" ? "Ready to review" : "In progress"} · updated {new Date(unfinishedDraft.updatedAt).toLocaleDateString(undefined, { month: "short", day: "numeric" })}</p>
          </div>
          <Link href={`/write?draftId=${encodeURIComponent(unfinishedDraft.id)}`} className="btn btn-primary" style={{ borderRadius: '8px', fontSize: '17px', padding: '12px 26px' }}>Continue writing</Link>
        </div>
      )}

      {home.isLoading ? (
        <p data-testid="status-home-angles-loading" style={{ margin: "0 0 48px", color: "var(--color-neutral-700)" }}>Checking your angles…</p>
      ) : home.error ? (
        <p data-testid="status-home-angles-error" role="alert" style={{ margin: "0 0 48px", color: "#a33a32" }}>We couldn’t load your angles right now.</p>
      ) : readyAngles.length > 0 ? (
        <>
          <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: '20px', borderBottom: '1px solid var(--color-text)', paddingBottom: '10px', marginBottom: '26px' }}>
            <h3 style={{ margin: '0', fontFamily: 'var(--font-heading)', fontWeight: '600', fontSize: '24px', letterSpacing: '-0.02em' }}>Ready to write</h3>
            <button data-testid="button-home-all-angles" onClick={() => setLocation("/catalog?tab=angles")} style={{ background: 'none', border: '0', padding: '0', cursor: 'pointer', fontFamily: 'var(--font-body)', fontSize: '15px', color: 'var(--color-accent-700)' }}>All {home.data?.anglesFound ?? 0} angles →</button>
          </div>
          
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(250px, 1fr))', gap: '32px', marginBottom: '60px' }}>
            {readyAngles.map((a) => (
              <div key={a.id} data-testid={`card-home-angle-${a.id}`} style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <span style={{ fontSize: '11px', letterSpacing: '0.14em', textTransform: 'uppercase', color: 'var(--color-neutral-600)' }}>Shortlisted angle</span>
                <p style={{ margin: '0', fontFamily: 'var(--font-heading)', fontWeight: '600', fontSize: '24px', lineHeight: '1.15', letterSpacing: '-0.02em' }}>{a.title}</p>
                <p style={{ margin: '0', fontSize: '16px', lineHeight: '1.5', color: 'var(--color-neutral-700)' }}>{a.premise}</p>
                <span style={{ flex: 1 }}></span>
                <button data-testid={`button-home-angle-${a.id}`} onClick={() => setLocation(`/angles?captureId=${a.captureId}`)} className="btn btn-secondary" style={{ borderRadius: '8px', fontSize: '15px', alignSelf: 'flex-start', marginTop: '8px' }}>Review angle</button>
              </div>
            ))}
          </div>
        </>
      ) : (
        <div data-testid="empty-home-angles" style={{ margin: "0 0 48px", padding: "22px 0", borderTop: "1px solid var(--color-text)" }}>
          <h3 style={{ margin: "0 0 7px", fontFamily: "var(--font-heading)", fontSize: "24px" }}>No angles ready yet.</h3>
          <p style={{ margin: 0, color: "var(--color-neutral-700)" }}>Save a Story and find angles grounded in your evidence. They’ll appear here when ready.</p>
        </div>
      )}

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '56px' }}>
        <div style={{ flex: '1 1 300px', minWidth: '270px' }}>
          <h3 style={{ margin: '0 0 4px', fontFamily: 'var(--font-heading)', fontWeight: '600', fontSize: '24px', letterSpacing: '-0.02em', borderBottom: '1px solid var(--color-text)', paddingBottom: '10px' }}>Published</h3>
          {published.length === 0 ? (
            <p style={{ margin: '16px 0', fontSize: '16px', color: 'var(--color-neutral-700)' }}>No posts published yet.</p>
          ) : (
            published.map((p) => (
              <div key={p.id} style={{ display: 'flex', gap: '18px', alignItems: 'baseline', padding: '16px 0', borderBottom: '1px solid var(--color-divider)' }}>
                <span style={{ flex: '0 0 70px', fontSize: '12px', letterSpacing: '0.12em', textTransform: 'uppercase', color: 'var(--color-neutral-600)' }}>
                  {new Date(p.publishedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                </span>
                <span style={{ flex: 1, fontFamily: 'var(--font-heading)', fontSize: '19px', lineHeight: '1.25' }}>{p.title}</span>
                <button type="button" className="btn btn-ghost" onClick={() => void download(p.downloadPath, p.title)} style={{ fontSize: 13 }}>Download</button>
              </div>
            ))
          )}
          <button onClick={() => setLocation("/catalog")} style={{ marginTop: '18px', background: 'none', border: '0', padding: '0', cursor: 'pointer', fontFamily: 'var(--font-body)', fontSize: '15px', color: 'var(--color-accent-700)' }}>Open catalog →</button>
        </div>

        <div style={{ flex: '1 1 280px', minWidth: '260px' }}>
          <h3 style={{ margin: '0 0 20px', fontFamily: 'var(--font-heading)', fontWeight: '600', fontSize: '24px', letterSpacing: '-0.02em', borderBottom: '1px solid var(--color-text)', paddingBottom: '10px' }}>Your background</h3>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '18px' }}>
            {(home.data?.weekThemes ?? []).map((t, i) => (
              <span key={i} className="tag tag-neutral" style={{ borderRadius: '99px', fontSize: '14px' }}>{t}</span>
            ))}
          </div>
          <p style={{ margin: '0 0 18px', fontSize: '16px', color: 'var(--color-neutral-700)' }}>
            {data.sources?.length || 0} sources read. Writing samples would let us match your rhythm.
          </p>
          <Link href="/background" className="btn btn-secondary" style={{ borderRadius: '8px', fontSize: '15px' }}>Manage sources</Link>
        </div>
      </div>
    </main>
  );
}
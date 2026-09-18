import { Link, useLocation } from "wouter";
import { useWorkspace } from "@/lib/workspace";
import { THEMES } from "@/lib/dummy";
import { useGetCatalog } from "@workspace/api-client-react";
import type { Angle, Draft } from "@workspace/api-client-react/schemas";

export default function Dashboard({ displayName = "Writer" }: { displayName?: string }) {
  const [_, setLocation] = useLocation();
  const { data } = useWorkspace();

  const angleCatalog = useGetCatalog({ tab: "angles", limit: 3 });
  const draftCatalog = useGetCatalog({ tab: "drafts", limit: 3 });
  const readyAngles = angleCatalog.data?.items
    .filter((item): item is Angle => "premise" in item && item.status === "shortlisted")
    .slice(0, 3) ?? [];

  const unfinishedDraft = draftCatalog.data?.items.find((item): item is Draft => "completeness" in item && (item.status === "in_progress" || item.status === "ready"));
  
  const published = data.published || [];

  return (
    <main className="animate-v5in" style={{ maxWidth: '1020px', padding: '60px 56px 130px' }}>
      <p style={{ margin: '0 0 10px', fontSize: '11px', letterSpacing: '0.18em', textTransform: 'uppercase', color: 'var(--color-accent-700)' }}>Home</p>
      <h1 style={{ margin: '0 0 18px', fontFamily: 'var(--font-heading)', fontWeight: '600', fontSize: '54px', lineHeight: '1.02', letterSpacing: '-0.03em', maxWidth: '20ch' }}>
        Good evening, {displayName.split(/\s+/)[0]}.
      </h1>
      <div style={{ borderBottom: '3px solid var(--color-text)', marginBottom: '4px' }}></div>
      <div style={{ borderBottom: '1px solid var(--color-text)', marginBottom: '48px' }}></div>

      {draftCatalog.isLoading ? <p data-testid="status-home-drafts-loading" style={{ marginBottom: 48 }}>Checking unfinished drafts…</p> : draftCatalog.error ? <p role="alert" style={{ color: "#a33a32", marginBottom: 48 }}>We couldn’t load your drafts right now.</p> : unfinishedDraft && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '28px', alignItems: 'flex-end', justifyContent: 'space-between', padding: '30px 32px', border: '1px solid var(--color-neutral-300)', borderRadius: '12px', background: '#fdfdfc', boxShadow: '0 1px 3px rgba(32,30,29,0.04)', marginBottom: '56px' }}>
          <div style={{ flex: '1 1 320px', minWidth: '260px' }}>
            <p style={{ margin: '0 0 10px', fontSize: '11px', letterSpacing: '0.18em', textTransform: 'uppercase', color: 'var(--color-accent-700)' }}>Unfinished</p>
            <h2 style={{ margin: '0 0 4px', fontFamily: 'var(--font-heading)', fontWeight: '600', fontSize: '32px', lineHeight: '1.1', letterSpacing: '-0.025em' }}>{unfinishedDraft.title}</h2>
            <p style={{ margin: '0 0 16px', fontSize: '16px', color: 'var(--color-neutral-700)' }}>{unfinishedDraft.wordCount} words · {Math.round(unfinishedDraft.completeness * 100)}% complete · {unfinishedDraft.status === "ready" ? "ready to review" : "in progress"}</p>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', maxWidth: '300px' }}>
              <div style={{ flex: 1, height: '3px', background: 'var(--color-neutral-300)' }}>
                <div style={{ width: `${Math.round(unfinishedDraft.completeness * 100)}%`, height: '100%', background: '#0088b0' }}></div>
              </div>
              <span style={{ fontSize: '14px', color: 'var(--color-neutral-600)' }}>{Math.round(unfinishedDraft.completeness * 100)}%</span>
            </div>
          </div>
          <Link href={`/write?draftId=${encodeURIComponent(unfinishedDraft.id)}`} className="btn btn-primary" style={{ borderRadius: '8px', fontSize: '17px', padding: '12px 26px' }}>Continue writing</Link>
        </div>
      )}

      {angleCatalog.isLoading ? (
        <p data-testid="status-home-angles-loading" style={{ margin: "0 0 48px", color: "var(--color-neutral-700)" }}>Checking your angles…</p>
      ) : angleCatalog.error ? (
        <p data-testid="status-home-angles-error" role="alert" style={{ margin: "0 0 48px", color: "#a33a32" }}>We couldn’t load your angles right now.</p>
      ) : readyAngles.length > 0 ? (
        <>
          <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: '20px', borderBottom: '1px solid var(--color-text)', paddingBottom: '10px', marginBottom: '26px' }}>
            <h3 style={{ margin: '0', fontFamily: 'var(--font-heading)', fontWeight: '600', fontSize: '24px', letterSpacing: '-0.02em' }}>Ready to write</h3>
            <button data-testid="button-home-all-angles" onClick={() => setLocation("/catalog?tab=angles")} style={{ background: 'none', border: '0', padding: '0', cursor: 'pointer', fontFamily: 'var(--font-body)', fontSize: '15px', color: 'var(--color-accent-700)' }}>All {angleCatalog.data?.counts.angles ?? 0} angles →</button>
          </div>
          
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(250px, 1fr))', gap: '32px', marginBottom: '60px' }}>
            {readyAngles.map((a) => (
              <div key={a.id} data-testid={`card-home-angle-${a.id}`} style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <span style={{ fontSize: '11px', letterSpacing: '0.14em', textTransform: 'uppercase', color: 'var(--color-neutral-600)' }}>{a.risk === "exposed" ? "Exposed angle" : "Safe angle"} · {a.evidence.length} proof{a.evidence.length === 1 ? "" : "s"}</span>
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
            published.map((p, i) => (
              <div key={i} style={{ display: 'flex', gap: '18px', alignItems: 'baseline', padding: '16px 0', borderBottom: '1px solid var(--color-divider)' }}>
                <span style={{ flex: '0 0 70px', fontSize: '12px', letterSpacing: '0.12em', textTransform: 'uppercase', color: 'var(--color-neutral-600)' }}>
                  {new Date(p.publishedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                </span>
                <span style={{ flex: 1, fontFamily: 'var(--font-heading)', fontSize: '19px', lineHeight: '1.25' }}>{p.title}</span>
              </div>
            ))
          )}
          <button onClick={() => setLocation("/catalog")} style={{ marginTop: '18px', background: 'none', border: '0', padding: '0', cursor: 'pointer', fontFamily: 'var(--font-body)', fontSize: '15px', color: 'var(--color-accent-700)' }}>Open catalog →</button>
        </div>

        <div style={{ flex: '1 1 280px', minWidth: '260px' }}>
          <h3 style={{ margin: '0 0 20px', fontFamily: 'var(--font-heading)', fontWeight: '600', fontSize: '24px', letterSpacing: '-0.02em', borderBottom: '1px solid var(--color-text)', paddingBottom: '10px' }}>Your background</h3>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '18px' }}>
            {THEMES.map((t, i) => (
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
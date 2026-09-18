import { Link, useLocation } from "wouter";
import { useWorkspace } from "@/lib/workspace";
import { THEMES } from "@/lib/dummy";

export default function Dashboard({ displayName = "Writer" }: { displayName?: string }) {
  const [_, setLocation] = useLocation();
  const { data, saveData } = useWorkspace();

  const angleCount = data.captures?.length ? data.captures.length * 3 : 0;
  
  const readyAngles = data.captures?.filter(c => !data.published?.some(p => p.id === c.id)).slice(0, 3).map(c => ({
    id: c.id,
    title: c.title, 
    point: c.body.slice(0, 80) + (c.body.length > 80 ? "..." : ""), 
    source: `Captured ${new Date(c.createdAt).toLocaleDateString()}`
  })) || [];

  const handleWriteAngle = async (captureId: string, angleTitle: string) => {
    const selected = data.captures.find(c => c.id === captureId);
    await saveData({
      selectedCaptureId: captureId,
      selectedAngle: angleTitle,
      ...(selected ? { draft: selected.body } : {}),
    });
    setLocation("/write");
  };

  const activeDraftCapture = data.selectedCaptureId ? data.captures?.find(c => c.id === data.selectedCaptureId) : null;
  const draftTitle = data.selectedAngle || activeDraftCapture?.title || "Untitled Draft";
  const draftWordCount = (data.draft || "").split(/\s+/).filter(Boolean).length;
  
  const published = data.published || [];

  return (
    <main className="animate-v5in" style={{ maxWidth: '1020px', padding: '60px 56px 130px' }}>
      <p style={{ margin: '0 0 10px', fontSize: '11px', letterSpacing: '0.18em', textTransform: 'uppercase', color: 'var(--color-accent-700)' }}>Home</p>
      <h1 style={{ margin: '0 0 18px', fontFamily: 'var(--font-heading)', fontWeight: '600', fontSize: '54px', lineHeight: '1.02', letterSpacing: '-0.03em', maxWidth: '20ch' }}>
        Good evening, {displayName.split(/\s+/)[0]}.
      </h1>
      <div style={{ borderBottom: '3px solid var(--color-text)', marginBottom: '4px' }}></div>
      <div style={{ borderBottom: '1px solid var(--color-text)', marginBottom: '48px' }}></div>

      {data.draft && data.draft.trim().length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '28px', alignItems: 'flex-end', justifyContent: 'space-between', padding: '30px 32px', border: '1px solid var(--color-neutral-300)', borderRadius: '12px', background: '#fdfdfc', boxShadow: '0 1px 3px rgba(32,30,29,0.04)', marginBottom: '56px' }}>
          <div style={{ flex: '1 1 320px', minWidth: '260px' }}>
            <p style={{ margin: '0 0 10px', fontSize: '11px', letterSpacing: '0.18em', textTransform: 'uppercase', color: 'var(--color-accent-700)' }}>Unfinished</p>
            <h2 style={{ margin: '0 0 4px', fontFamily: 'var(--font-heading)', fontWeight: '600', fontSize: '32px', lineHeight: '1.1', letterSpacing: '-0.025em' }}>{draftTitle}</h2>
            <p style={{ margin: '0 0 16px', fontSize: '16px', color: 'var(--color-neutral-700)' }}>{draftWordCount} words · unsaved changes</p>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', maxWidth: '300px' }}>
              <div style={{ flex: 1, height: '3px', background: 'var(--color-neutral-300)' }}>
                <div style={{ width: `${Math.min(90, (draftWordCount / 500) * 100)}%`, height: '100%', background: '#0088b0' }}></div>
              </div>
              <span style={{ fontSize: '14px', color: 'var(--color-neutral-600)' }}>{Math.min(90, Math.round((draftWordCount / 500) * 100))}%</span>
            </div>
          </div>
          <Link href="/write" className="btn btn-primary" style={{ borderRadius: '8px', fontSize: '17px', padding: '12px 26px' }}>Continue writing</Link>
        </div>
      )}

      {readyAngles.length > 0 && (
        <>
          <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: '20px', borderBottom: '1px solid var(--color-text)', paddingBottom: '10px', marginBottom: '26px' }}>
            <h3 style={{ margin: '0', fontFamily: 'var(--font-heading)', fontWeight: '600', fontSize: '24px', letterSpacing: '-0.02em' }}>Ready to write</h3>
            <button onClick={() => setLocation("/catalog")} style={{ background: 'none', border: '0', padding: '0', cursor: 'pointer', fontFamily: 'var(--font-body)', fontSize: '15px', color: 'var(--color-accent-700)' }}>All {angleCount} angles →</button>
          </div>
          
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(250px, 1fr))', gap: '32px', marginBottom: '60px' }}>
            {readyAngles.map((a, i) => (
              <div key={i} style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <span style={{ fontSize: '11px', letterSpacing: '0.14em', textTransform: 'uppercase', color: 'var(--color-neutral-600)' }}>{a.source}</span>
                <p style={{ margin: '0', fontFamily: 'var(--font-heading)', fontWeight: '600', fontSize: '24px', lineHeight: '1.15', letterSpacing: '-0.02em' }}>{a.title}</p>
                <p style={{ margin: '0', fontSize: '16px', lineHeight: '1.5', color: 'var(--color-neutral-700)' }}>{a.point}</p>
                <span style={{ flex: 1 }}></span>
                <button onClick={() => handleWriteAngle(a.id, a.title)} className="btn btn-secondary" style={{ borderRadius: '8px', fontSize: '15px', alignSelf: 'flex-start', marginTop: '8px' }}>Write this</button>
              </div>
            ))}
          </div>
        </>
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
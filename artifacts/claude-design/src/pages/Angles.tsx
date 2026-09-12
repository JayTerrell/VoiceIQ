import { useLocation } from "wouter";
import { useWorkspace } from "@/lib/workspace";
import { ANGLES } from "@/lib/dummy";

export default function Angles() {
  const [_, setLocation] = useLocation();
  const { data, saveData } = useWorkspace();

  const captureId = data.selectedCaptureId;
  const capture = data.captures?.find(c => c.id === captureId);

  const title = capture ? capture.title : "The 2am night drive";

  const handleWrite = async (angleTitle: string) => {
    await saveData({
      selectedAngle: angleTitle,
      ...(capture ? { draft: capture.body } : {}),
    });
    setLocation("/write");
  };

  return (
    <main className="animate-v5in" style={{ maxWidth: '920px', padding: '60px 56px 130px' }}>
      <button onClick={() => setLocation("/catalog")} style={{ background: 'none', border: '0', padding: '0', marginBottom: '22px', cursor: 'pointer', fontFamily: 'var(--font-body)', fontSize: '15px', color: 'var(--color-neutral-700)' }}>← Catalog</button>
      <p style={{ margin: '0 0 10px', fontSize: '11px', letterSpacing: '0.18em', textTransform: 'uppercase', color: 'var(--color-accent-700)' }}>Step two · Choose an angle</p>
      <h1 style={{ margin: '0 0 12px', fontFamily: 'var(--font-heading)', fontWeight: '600', fontSize: '46px', lineHeight: '1.05', letterSpacing: '-0.03em' }}>{title}</h1>
      <p style={{ margin: '0 0 44px', fontSize: '19px', color: 'var(--color-neutral-700)' }}>Four angles. Each one is a different post.</p>

      {ANGLES.map((a, i) => (
        <div key={i} style={{ display: 'flex', flexWrap: 'wrap', gap: '28px', alignItems: 'flex-start', justifyContent: 'space-between', padding: '30px 0', borderTop: '1px solid var(--color-text)' }}>
          <div style={{ flex: '1 1 360px', minWidth: '280px' }}>
            <h2 style={{ margin: '0 0 8px', fontFamily: 'var(--font-heading)', fontWeight: '600', fontSize: '28px', lineHeight: '1.12', letterSpacing: '-0.025em' }}>{a.title}</h2>
            <p style={{ margin: '0 0 18px', fontSize: '18px', lineHeight: '1.55', color: 'var(--color-neutral-800)', maxWidth: '48ch' }}>{a.point}</p>
            <p style={{ margin: '0 0 4px', fontSize: '11px', letterSpacing: '0.16em', textTransform: 'uppercase', color: 'var(--color-accent-700)' }}>Why you can say this</p>
            <p style={{ margin: '0', paddingLeft: '16px', borderLeft: '1px solid var(--color-neutral-400)', fontStyle: 'italic', fontSize: '17px', lineHeight: '1.5', color: 'var(--color-neutral-800)', maxWidth: '46ch' }}>{a.why}</p>
          </div>
          <button onClick={() => handleWrite(a.title)} className="btn btn-primary" style={{ borderRadius: '8px', fontSize: '16px', padding: '11px 22px' }}>Write this</button>
        </div>
      ))}
    </main>
  );
}
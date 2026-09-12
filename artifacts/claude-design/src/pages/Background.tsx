import { useState } from "react";
import { useWorkspace } from "@/lib/workspace";
import { THEMES } from "@/lib/dummy";

export default function Background() {
  const { data, saveData } = useWorkspace();
  const [showForm, setShowForm] = useState(false);
  const [sourceName, setSourceName] = useState("");

  const handleAddSource = async () => {
    if (!sourceName.trim()) return;
    const newSource = {
      id: crypto.randomUUID(),
      name: sourceName,
      meta: "Added just now",
      state: "Read"
    };
    await saveData({ sources: [...(data.sources || []), newSource] });
    setSourceName("");
    setShowForm(false);
  };

  const stats = [
    { value: String(data.sources?.length || 0), label: "Sources read" },
    { value: String(data.captures?.length ? data.captures.length * 3 : 0), label: "Angles found" },
    { value: String(data.published?.length || 0), label: "Posts published" }
  ];

  const getTint = (state: string) => state === "Not added" ? '#a8005a' : 'var(--color-accent-700)';

  return (
    <main className="animate-v5in" style={{ maxWidth: '920px', padding: '60px 56px 130px' }}>
      <p style={{ margin: '0 0 10px', fontSize: '11px', letterSpacing: '0.18em', textTransform: 'uppercase', color: 'var(--color-accent-700)' }}>Your background</p>
      <h1 style={{ margin: '0 0 12px', fontFamily: 'var(--font-heading)', fontWeight: '600', fontSize: '46px', lineHeight: '1.05', letterSpacing: '-0.03em' }}>What we can back up.</h1>
      <p style={{ margin: '0 0 48px', fontSize: '19px', color: 'var(--color-neutral-700)', maxWidth: '46ch' }}>Every angle we suggest has to point back to something here.</p>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '48px', borderTop: '3px solid var(--color-text)', borderBottom: '1px solid var(--color-text)', padding: '26px 0', marginBottom: '52px' }}>
        {stats.map((s, i) => (
          <div key={i} style={{ flex: '0 1 auto' }}>
            <p style={{ margin: '0', fontFamily: 'var(--font-heading)', fontWeight: '600', fontSize: '42px', lineHeight: '1', letterSpacing: '-0.04em' }}>{s.value}</p>
            <p style={{ margin: '4px 0 0', fontSize: '12px', letterSpacing: '0.14em', textTransform: 'uppercase', color: 'var(--color-neutral-600)' }}>{s.label}</p>
          </div>
        ))}
      </div>

      <h3 style={{ margin: '0 0 20px', fontFamily: 'var(--font-heading)', fontWeight: '600', fontSize: '24px', letterSpacing: '-0.02em' }}>Themes we can support</h3>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', marginBottom: '56px' }}>
        {THEMES.map((t, i) => (
          <span key={i} className="tag tag-accent" style={{ borderRadius: '99px', fontSize: '15px' }}>{t}</span>
        ))}
      </div>

      <h3 style={{ margin: '0 0 8px', fontFamily: 'var(--font-heading)', fontWeight: '600', fontSize: '24px', letterSpacing: '-0.02em', borderBottom: '1px solid var(--color-text)', paddingBottom: '10px' }}>Sources</h3>
      {data.sources?.map((s, i) => (
        <div key={i} style={{ display: 'flex', flexWrap: 'wrap', gap: '20px', alignItems: 'baseline', justifyContent: 'space-between', padding: '20px 0', borderBottom: '1px solid var(--color-divider)' }}>
          <span style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
            <span style={{ fontFamily: 'var(--font-heading)', fontWeight: '600', fontSize: '20px', letterSpacing: '-0.015em' }}>{s.name}</span>
            <span style={{ fontSize: '15px', color: 'var(--color-neutral-700)' }}>{s.meta}</span>
          </span>
          <span style={{ fontSize: '12px', letterSpacing: '0.12em', textTransform: 'uppercase', color: getTint(s.state) }}>{s.state}</span>
        </div>
      ))}
      
      {showForm ? (
        <div style={{ display: 'flex', gap: '10px', marginTop: '28px', alignItems: 'center' }}>
          <input 
            value={sourceName} 
            onChange={e => setSourceName(e.target.value)} 
            placeholder="Source name..." 
            autoFocus
            style={{ 
              flex: 1,
              maxWidth: '300px',
              padding: '8px 12px', 
              fontSize: '15px', 
              color: 'var(--color-text)', 
              background: 'var(--color-surface)',
              border: '1px solid var(--color-divider)', 
              borderRadius: 'var(--radius-md)' 
            }} 
          />
          <button onClick={handleAddSource} className="btn btn-primary" style={{ borderRadius: '8px', fontSize: '15px' }}>Save</button>
          <button onClick={() => setShowForm(false)} className="btn btn-ghost" style={{ borderRadius: '8px', fontSize: '15px' }}>Cancel</button>
        </div>
      ) : (
        <button onClick={() => setShowForm(true)} className="btn btn-secondary" style={{ borderRadius: '8px', fontSize: '15px', marginTop: '28px' }}>Add a source</button>
      )}
    </main>
  );
}
import { useState } from "react";
import { useLocation } from "wouter";
import { useWorkspace } from "@/lib/workspace";

export default function Catalog() {
  const [_, setLocation] = useLocation();
  const { data, saveData } = useWorkspace();
  const [tab, setTab] = useState("Thoughts");
  
  const apiCaptures = data.captures || [];
  
  const thoughts = apiCaptures.filter(c => c.kind === "Thought").map(c => ({
    id: c.id, title: c.title, meta: `Saved ${new Date(c.createdAt).toLocaleDateString()}`, status: "New", to: "write", tint: 'var(--color-accent-700)'
  }));
  const stories = apiCaptures.filter(c => c.kind === "Story").map(c => ({
    id: c.id, title: c.title, meta: `Saved ${new Date(c.createdAt).toLocaleDateString()}`, status: "New", to: "write", tint: 'var(--color-accent-700)'
  }));
  const angles = apiCaptures.map(c => ({
    id: c.id, title: c.title, meta: `From "${c.title}"`, status: "New", to: "angles", tint: 'var(--color-accent-700)'
  }));
  
  const published = (data.published || []).map(p => ({
    id: null, title: p.title, meta: `Published ${new Date(p.publishedAt).toLocaleDateString()}`, status: "Live", to: "", tint: 'var(--color-accent-700)'
  }));
  
  const drafts = data.draft && data.draft.trim().length > 0 ? [{
    id: data.selectedCaptureId, title: data.selectedAngle || "Untitled Draft", meta: "Unsaved changes", status: "Writing", to: "write", tint: 'var(--color-accent-700)'
  }] : [];
  
  const allDrafts = [...drafts, ...published];

  const catalogItems: Record<string, any[]> = {
    Thoughts: thoughts,
    Stories: stories,
    Angles: angles,
    Drafts: allDrafts
  };

  const tabs = ['Thoughts', 'Stories', 'Angles', 'Drafts'].map(label => ({
    label,
    count: catalogItems[label].length
  }));

  const itemsToDisplay = catalogItems[tab] || [];

  const handleOpen = async (it: any) => {
    if (!it.to) return;
    if (it.id) {
      const selected = data.captures.find(c => c.id === it.id);
      await saveData({
        selectedCaptureId: it.id,
        selectedAngle: it.to === "angles" ? data.selectedAngle : null,
        ...(selected ? { draft: selected.body } : {}),
      });
    }
    setLocation(`/${it.to}`);
  };

  return (
    <main className="animate-v5in" style={{ maxWidth: '1020px', padding: '60px 56px 130px' }}>
      <p style={{ margin: '0 0 10px', fontSize: '11px', letterSpacing: '0.18em', textTransform: 'uppercase', color: 'var(--color-accent-700)' }}>Catalog</p>
      <h1 style={{ margin: '0 0 12px', fontFamily: 'var(--font-heading)', fontWeight: '600', fontSize: '46px', lineHeight: '1.05', letterSpacing: '-0.03em' }}>Everything you've captured.</h1>
      <p style={{ margin: '0 0 40px', fontSize: '19px', color: 'var(--color-neutral-700)' }}>Nothing expires. Every thought stays claimable.</p>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '28px', borderBottom: '1px solid var(--color-text)', marginBottom: '8px' }}>
        {tabs.map((t) => {
          const isActive = tab === t.label;
          return (
            <button key={t.label} onClick={() => setTab(t.label)} style={{ padding: '0 0 10px', border: '0', borderBottom: `2px solid ${isActive ? '#0088b0' : 'transparent'}`, background: 'none', cursor: 'pointer', fontFamily: 'var(--font-body)', fontSize: '17px', fontWeight: isActive ? 600 : 400, color: isActive ? 'var(--color-text)' : 'var(--color-neutral-700)', marginBottom: '-1px' }}>
              {t.label} <span style={{ fontWeight: 400, color: 'var(--color-neutral-600)' }}>{t.count}</span>
            </button>
          )
        })}
      </div>

      {itemsToDisplay.map((it, i) => (
        <button key={i} onClick={() => handleOpen(it)} style={{ width: '100%', textAlign: 'left', display: 'flex', flexWrap: 'wrap', gap: '20px', alignItems: 'baseline', justifyContent: 'space-between', padding: '22px 4px', border: '0', borderBottom: '1px solid var(--color-divider)', background: 'none', cursor: it.to ? 'pointer' : 'default', fontFamily: 'var(--font-body)' }}>
          <span style={{ flex: '1 1 320px', minWidth: '240px', display: 'flex', flexDirection: 'column', gap: '3px' }}>
            <span style={{ fontFamily: 'var(--font-heading)', fontWeight: '600', fontSize: '22px', lineHeight: '1.2', letterSpacing: '-0.02em' }}>{it.title}</span>
            <span style={{ fontSize: '15px', color: 'var(--color-neutral-700)' }}>{it.meta}</span>
          </span>
          <span style={{ fontSize: '12px', letterSpacing: '0.12em', textTransform: 'uppercase', color: it.tint }}>{it.status}</span>
        </button>
      ))}
      
      {itemsToDisplay.length === 0 && (
        <p style={{ marginTop: '30px', fontSize: '16px', color: 'var(--color-neutral-600)' }}>No items in this category yet.</p>
      )}
    </main>
  );
}
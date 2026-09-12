import { useState, useEffect, useRef } from "react";
import { useLocation } from "wouter";
import { useWorkspace } from "@/lib/workspace";
import { BRIEF, ANGLES } from "@/lib/dummy";

export default function Write() {
  const [_, setLocation] = useLocation();
  const { data, saveData, isSaving, saveError } = useWorkspace();
  
  const [content, setContent] = useState("");
  const initialized = useRef(false);

  const capture = data.captures?.find(c => c.id === data.selectedCaptureId);
  const angleTitle = data.selectedAngle;
  const angle = ANGLES.find(a => a.title === angleTitle) || ANGLES[0];
  
  const title = angleTitle || capture?.title || "The False Wait";

  useEffect(() => {
    if (!initialized.current) {
      if (data.draft) {
        setContent(data.draft);
      } else if (capture) {
        setContent(capture.body);
      }
      initialized.current = true;
    }
  }, [data.draft, capture]);

  const handleSave = async () => {
    await saveData({ draft: content });
  };
  
  const handlePublish = async () => {
    const newPost = {
      id: capture?.id || crypto.randomUUID(),
      title,
      body: content,
      publishedAt: new Date().toISOString()
    };
    
    await saveData({ 
      draft: "", 
      published: [...(data.published || []), newPost],
      selectedCaptureId: null,
      selectedAngle: null
    });
    
    setLocation("/");
  };

  const wordCount = content.split(/\s+/).filter(Boolean).length;
  const readTime = Math.max(1, Math.round(wordCount / 200));

  const hasUnsavedChanges = content !== data.draft;

  // Let's generate a dynamic brief if we have a capture and angle
  const brief = angle ? [
    { label: "The angle", text: angle.point, tint: 'var(--color-accent-700)' },
    { label: "Your proof", text: angle.why, tint: 'var(--color-neutral-600)' },
    ...BRIEF.slice(2)
  ] : BRIEF;

  return (
    <main className="animate-v5in" style={{ maxWidth: '1140px', padding: '44px 56px 130px' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '20px', alignItems: 'center', justifyContent: 'space-between', marginBottom: '40px' }}>
        <button onClick={() => setLocation("/angles")} style={{ background: 'none', border: '0', padding: '0', cursor: 'pointer', fontFamily: 'var(--font-body)', fontSize: '15px', color: 'var(--color-neutral-700)' }}>← Angles</button>
        <div style={{ display: 'flex', alignItems: 'center', gap: '18px' }}>
          {saveError && <span style={{ fontSize: '12px', color: '#a8005a' }}>Save failed</span>}
          {!saveError && (
            <span style={{ fontSize: '12px', letterSpacing: '0.14em', textTransform: 'uppercase', color: 'var(--color-neutral-600)' }}>
              {isSaving ? "Saving..." : hasUnsavedChanges ? "Unsaved changes" : "Saved"}
            </span>
          )}
          <button disabled={isSaving || !hasUnsavedChanges} onClick={handleSave} className="btn btn-secondary" style={{ borderRadius: '8px', fontSize: '16px', padding: '11px 24px' }}>Save</button>
          <button disabled={isSaving || !content.trim()} onClick={handlePublish} className="btn btn-primary" style={{ borderRadius: '8px', fontSize: '16px', padding: '11px 24px' }}>
            {isSaving && !hasUnsavedChanges ? "Publishing..." : "Publish"}
          </button>
        </div>
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '56px' }}>
        <div style={{ flex: '2 1 480px', minWidth: '320px' }}>
          <p style={{ margin: '0 0 10px', fontSize: '11px', letterSpacing: '0.18em', textTransform: 'uppercase', color: 'var(--color-accent-700)' }}>Step three · Write</p>
          <h1 style={{ margin: '0 0 28px', fontFamily: 'var(--font-heading)', fontWeight: '600', fontSize: '44px', lineHeight: '1.03', letterSpacing: '-0.03em' }}>{title}</h1>
          <textarea 
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Start with the moment it happened." 
            style={{ width: '100%', minHeight: '440px', padding: '30px', border: '1px solid var(--color-neutral-300)', borderRadius: '10px', background: '#fff', fontFamily: 'var(--font-body)', fontSize: '19px', lineHeight: '1.75', color: 'var(--color-text)', resize: 'vertical', boxShadow: '0 1px 3px rgba(32,30,29,0.04)' }} 
          />
          <p style={{ margin: '14px 0 0', fontSize: '14px', color: 'var(--color-neutral-600)' }}>{wordCount} words · about {readTime} min read</p>
        </div>

        <div style={{ flex: '1 1 250px', minWidth: '240px', borderLeft: '1px solid var(--color-divider)', paddingLeft: '28px' }}>
          <p style={{ margin: '0 0 22px', fontSize: '11px', letterSpacing: '0.18em', textTransform: 'uppercase', color: 'var(--color-neutral-600)' }}>Your brief</p>
          {brief.map((b, i) => (
            <div key={i} style={{ marginBottom: '26px' }}>
              <p style={{ margin: '0 0 4px', fontSize: '11px', letterSpacing: '0.14em', textTransform: 'uppercase', color: b.tint }}>{b.label}</p>
              <p style={{ margin: '0', fontSize: '17px', lineHeight: '1.5', color: 'var(--color-neutral-800)' }}>{b.text}</p>
            </div>
          ))}
        </div>
      </div>
    </main>
  );
}
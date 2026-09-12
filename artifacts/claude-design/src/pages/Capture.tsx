import { useState } from "react";
import { useLocation } from "wouter";
import { useWorkspace } from "@/lib/workspace";
import { CaptureKind } from "@workspace/api-client-react/schemas";

export default function Capture() {
  const [_, setLocation] = useLocation();
  const { data, saveData, isSaving } = useWorkspace();
  
  const [mode, setMode] = useState<"Thought" | "Story">("Thought");
  const [content, setContent] = useState("");

  const story = mode === "Story";
  
  const captureHead = story ? "What happened?" : "What's on your mind?";
  const captureSub = story ? "One thing that actually happened. We'll find the angles." : "One line is enough. We'll come back to it.";
  const capturePh = story ? "Start where it started — the moment, the place, who was there." : "A sentence, a half-thought, a question.";
  const captureH = story ? '260px' : '150px';
  const captureCta = story ? "Find my angles" : "Save to catalog";
  
  const prompts = story 
    ? ["What did it cost you?", "Who else was there?", "What did you believe then?"]
    : ["Add a voice note", "Link something I built", "Import from GitHub"];

  const handleAction = async () => {
    if (content.trim()) {
      const newId = crypto.randomUUID();
      const newCapture = {
        id: newId,
        title: content.slice(0, 30) + (content.length > 30 ? "..." : ""),
        body: content,
        kind: mode as CaptureKind,
        createdAt: new Date().toISOString()
      };
      
      await saveData({ 
        captures: [...(data.captures || []), newCapture],
        selectedCaptureId: newId,
        selectedAngle: null,
        draft: content,
      });
    }
    setLocation(story ? "/angles" : "/catalog");
  };
  
  const handleSaveForLater = async () => {
    if (content.trim()) {
      const newId = crypto.randomUUID();
      const newCapture = {
        id: newId,
        title: content.slice(0, 30) + (content.length > 30 ? "..." : ""),
        body: content,
        kind: mode as CaptureKind,
        createdAt: new Date().toISOString()
      };
      await saveData({ 
        captures: [...(data.captures || []), newCapture],
        selectedCaptureId: newId,
        selectedAngle: null,
        draft: content,
      });
    }
    setLocation("/catalog");
  };

  const insertPrompt = (p: string) => {
    setContent(prev => (prev ? prev + "\n\n" + p + "\n" : p + "\n"));
  };

  const hasContent = content.trim().length > 0;

  return (
    <main className="animate-v5in" style={{ maxWidth: '800px', padding: '60px 56px 130px' }}>
      <p style={{ margin: '0 0 10px', fontSize: '11px', letterSpacing: '0.18em', textTransform: 'uppercase', color: 'var(--color-accent-700)' }}>Step one · Capture</p>
      <h1 style={{ margin: '0 0 12px', fontFamily: 'var(--font-heading)', fontWeight: '600', fontSize: '46px', lineHeight: '1.05', letterSpacing: '-0.03em' }}>{captureHead}</h1>
      <p style={{ margin: '0 0 34px', fontSize: '19px', color: 'var(--color-neutral-700)', maxWidth: '44ch' }}>{captureSub}</p>

      <div style={{ display: 'flex', gap: '26px', borderBottom: '1px solid var(--color-text)', marginBottom: '26px' }}>
        {["Thought", "Story"].map((m) => {
          const isActive = mode === m;
          return (
            <button key={m} onClick={() => setMode(m as any)} style={{ padding: '0 0 10px', border: '0', borderBottom: `2px solid ${isActive ? '#0088b0' : 'transparent'}`, background: 'none', cursor: 'pointer', fontFamily: 'var(--font-body)', fontSize: '17px', fontWeight: isActive ? 600 : 400, color: isActive ? 'var(--color-text)' : 'var(--color-neutral-700)', marginBottom: '-1px' }}>
              {m}
            </button>
          )
        })}
      </div>

      <textarea 
        value={content}
        onChange={(e) => setContent(e.target.value)}
        placeholder={capturePh} 
        style={{ width: '100%', minHeight: captureH, padding: '24px', border: '1px solid var(--color-neutral-300)', borderRadius: '10px', background: '#fff', fontSize: '19px', lineHeight: '1.65', color: 'var(--color-text)', resize: 'vertical', boxShadow: 'inset 0 1px 2px rgba(32,30,29,0.05)', transition: 'border-color 140ms ease, box-shadow 140ms ease' }} 
      />

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', margin: '20px 0 40px' }}>
        {prompts.map((p, i) => {
          const isDisabled = p === "Add a voice note" || p === "Import from GitHub";
          return (
            <button 
              key={i} 
              disabled={isDisabled}
              onClick={() => insertPrompt(p)} 
              className="btn btn-ghost" 
              style={{ 
                borderRadius: '99px', 
                fontSize: '14px', 
                border: '1px solid var(--color-neutral-300)',
                opacity: isDisabled ? 0.5 : 1,
                cursor: isDisabled ? 'not-allowed' : 'pointer'
              }}>
              {p}
            </button>
          );
        })}
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '18px', alignItems: 'center' }}>
        <button disabled={!hasContent || isSaving} onClick={handleAction} className="btn btn-primary" style={{ borderRadius: '8px', fontSize: '17px', padding: '12px 26px' }}>
          {isSaving ? "Saving..." : captureCta}
        </button>
        <button disabled={!hasContent || isSaving} onClick={handleSaveForLater} style={{ background: 'none', border: '0', padding: '0', cursor: hasContent && !isSaving ? 'pointer' : 'not-allowed', fontFamily: 'var(--font-body)', fontSize: '15px', color: hasContent ? 'var(--color-text)' : 'var(--color-neutral-400)' }}>
          Save for later
        </button>
      </div>
    </main>
  );
}
import { useLocation } from "wouter";
import { useWorkspace } from "@/lib/workspace";
import { GOALS, WEEKS } from "@/lib/dummy";

export default function Plan() {
  const [_, setLocation] = useLocation();
  const { data, saveData } = useWorkspace();

  const currentGoal = data.planGoal || GOALS[0];

  const setGoal = async (goal: string) => {
    await saveData({ planGoal: goal });
  };
  
  const handleOpenCapture = async (id: string) => {
    const selected = data.captures?.find(c => c.id === id);
    await saveData({
      selectedCaptureId: id,
      selectedAngle: null,
      ...(selected ? { draft: selected.body } : {}),
    });
    setLocation("/write");
  };

  return (
    <main className="animate-v5in" style={{ maxWidth: '1020px', padding: '60px 56px 130px' }}>
      <p style={{ margin: '0 0 10px', fontSize: '11px', letterSpacing: '0.18em', textTransform: 'uppercase', color: 'var(--color-accent-700)' }}>The plan</p>
      <h1 style={{ margin: '0 0 12px', fontFamily: 'var(--font-heading)', fontWeight: '600', fontSize: '46px', lineHeight: '1.05', letterSpacing: '-0.03em' }}>Two weeks, built from your catalog.</h1>
      <p style={{ margin: '0 0 34px', fontSize: '19px', color: 'var(--color-neutral-700)' }}>Change the goal and the order changes.</p>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center', marginBottom: '52px' }}>
        <span style={{ fontSize: '12px', letterSpacing: '0.14em', textTransform: 'uppercase', color: 'var(--color-neutral-600)', marginRight: '6px' }}>Goal</span>
        {GOALS.map((g) => {
          const isActive = currentGoal === g;
          return (
            <button 
              key={g} 
              onClick={() => setGoal(g)}
              style={{ 
                padding: '8px 16px', 
                border: `1px solid ${isActive ? '#00647f' : 'var(--color-neutral-400)'}`, 
                borderRadius: '99px', 
                background: isActive ? 'linear-gradient(180deg, #1aa3c9 0%, #0088b0 48%, #00779b 100%)' : 'linear-gradient(180deg, #ffffff 0%, #f4f2f0 100%)', 
                boxShadow: isActive ? 'inset 0 1px 0 rgba(255,255,255,0.30), 0 1px 2px rgba(10,48,62,0.22)' : 'inset 0 1px 0 rgba(255,255,255,0.85), 0 1px 2px rgba(32,30,29,0.10)', 
                textShadow: isActive ? '0 1px 0 rgba(0,0,0,0.14)' : 'none', 
                fontFamily: 'var(--font-body)', 
                fontSize: '15px', 
                color: isActive ? '#fff' : 'var(--color-neutral-800)', 
                cursor: 'pointer', 
                transition: 'filter 140ms ease' 
              }}
            >
              {g}
            </button>
          )
        })}
      </div>

      {WEEKS.map((w, i) => (
        <div key={i} style={{ marginBottom: '52px' }}>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: '14px', borderBottom: '1px solid var(--color-text)', paddingBottom: '10px', marginBottom: '24px' }}>
            <h3 style={{ margin: '0', fontFamily: 'var(--font-heading)', fontWeight: '600', fontSize: '24px', letterSpacing: '-0.02em' }}>{w.label}</h3>
            <span style={{ fontSize: '16px', fontStyle: 'italic', color: 'var(--color-neutral-700)' }}>{w.theme}</span>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))', gap: '32px' }}>
            {w.slots.map((s, j) => {
              const globalIndex = i * w.slots.length + j;
              const capture = data.captures?.[globalIndex];
              const isActionable = !!capture;
              const title = capture ? capture.title : s.title;

              return (
                <button 
                  key={j} 
                  disabled={!isActionable}
                  onClick={() => isActionable ? handleOpenCapture(capture.id) : undefined} 
                  style={{ 
                    textAlign: 'left', 
                    padding: '0', 
                    border: '0', 
                    background: 'none', 
                    cursor: isActionable ? 'pointer' : 'default', 
                    fontFamily: 'var(--font-body)', 
                    display: 'flex', 
                    flexDirection: 'column', 
                    gap: '6px', 
                    minHeight: '130px',
                    opacity: isActionable ? 1 : 0.4
                  }}>
                  <span style={{ fontSize: '11px', letterSpacing: '0.14em', textTransform: 'uppercase', color: 'var(--color-neutral-600)' }}>{s.day}</span>
                  <span style={{ fontFamily: 'var(--font-heading)', fontWeight: '600', fontSize: '21px', lineHeight: '1.2', letterSpacing: '-0.02em', color: 'var(--color-text)' }}>{title}</span>
                  <span style={{ flex: 1 }}></span>
                  <span style={{ fontSize: '14px', color: s.kind === 'Short thought' ? '#a8005a' : 'var(--color-accent-700)' }}>{s.kind}</span>
                </button>
              )
            })}
          </div>
        </div>
      ))}
    </main>
  );
}
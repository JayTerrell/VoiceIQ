import { Link, useLocation } from "wouter";

interface SidebarProps {
  navStats: {
    catalogCount: number;
    planCount: number;
    backgroundCount: number;
    weeklyProgress: number;
    weeklyTarget: number;
  };
  displayName: string;
  onSignOut: () => void;
}

export function Sidebar({ navStats, displayName, onSignOut }: SidebarProps) {
  const [location] = useLocation();
  const pathname = location.split("?")[0];

  const nav = [
    { label: "Home", key: "", path: "/", count: "" },
    { label: "Capture", key: "capture", path: "/capture", count: "" },
     { label: "Catalog", key: "catalog", path: "/catalog", count: String(navStats.catalogCount) },
     { label: "Drafts", key: "drafts", path: "/catalog?tab=drafts", count: "" },
    { label: "Angles", key: "angles", path: "/angles", count: "" },
     { label: "Series", key: "series", path: "/series", count: "" },
    { label: "The plan", key: "plan", path: "/plan", count: String(navStats.planCount) },
    { label: "Background", key: "background", path: "/background", count: String(navStats.backgroundCount) }
  ];

  return (
    <aside style={{ width: '252px', flex: '0 0 252px', padding: '30px 22px 36px', display: 'flex', flexDirection: 'column', gap: '34px', borderRight: '1px solid var(--color-divider)', position: 'sticky', top: '0', height: '100vh', overflowY: 'auto' }}>
      <div>
        <Link href="/" style={{ background: 'none', border: '0', padding: '0', cursor: 'pointer', fontFamily: 'var(--font-heading)', fontWeight: '700', fontSize: '27px', letterSpacing: '-0.03em', color: 'var(--color-text)', display: 'block' }}>
          Voice IQ
        </Link>
         <p style={{ margin: '6px 0 0', fontSize: '11px', letterSpacing: '0.16em', textTransform: 'uppercase', color: 'var(--color-neutral-600)' }}>{new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}</p>
      </div>

      <Link href="/capture" style={{ width: '100%', padding: '12px 16px', border: '1px solid #00647f', borderRadius: '8px', background: 'linear-gradient(180deg, #1aa3c9 0%, #0088b0 48%, #00779b 100%)', boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.30), inset 0 -1px 0 rgba(0,0,0,0.10), 0 1px 2px rgba(10,48,62,0.22)', textShadow: '0 1px 0 rgba(0,0,0,0.14)', color: '#fff', fontFamily: 'var(--font-body)', fontSize: '16px', fontWeight: '600', cursor: 'pointer', textAlign: 'center', transition: 'filter 140ms ease', textDecoration: 'none', display: 'block' }}>
        New capture
      </Link>

      <nav style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
        {nav.map(n => {
           const isActive = pathname === n.path && !(n.key === "catalog" && location.includes("tab=drafts"));
           const queryActive = n.key === "drafts" && location.includes("tab=drafts");
           const active = isActive || queryActive;
           return (
             <Link key={n.key} href={n.path} style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: '10px', width: '100%', textAlign: 'left', padding: '8px 12px 8px 14px', border: '0', borderLeft: `2px solid ${active ? '#0088b0' : 'transparent'}`, borderRadius: '0 6px 6px 0', cursor: 'pointer', fontFamily: 'var(--font-body)', fontSize: '17px', fontWeight: active ? 600 : 400, background: active ? '#eae9e7' : 'transparent', color: active ? 'var(--color-text)' : 'var(--color-neutral-800)', textDecoration: 'none' }}>
              <span>{n.label}</span>
              {n.count && <span style={{ fontSize: '13px', fontWeight: 400, color: 'var(--color-neutral-600)' }}>{n.count}</span>}
            </Link>
          );
        })}
      </nav>

      <span style={{ flex: 1 }}></span>

      <div>
        <p style={{ margin: '0 0 6px', fontSize: '11px', letterSpacing: '0.16em', textTransform: 'uppercase', color: 'var(--color-neutral-600)' }}>This week</p>
        <p style={{ margin: '0 0 8px', fontFamily: 'var(--font-heading)', fontSize: '30px', lineHeight: '1', letterSpacing: '-0.03em' }}>
           {navStats.weeklyProgress}<span style={{ fontSize: '16px', color: 'var(--color-neutral-700)' }}> / {navStats.weeklyTarget} posts</span>
        </p>
        <div style={{ height: '3px', background: 'var(--color-neutral-300)', overflow: 'hidden' }}>
           <div style={{ width: `${navStats.weeklyTarget ? Math.min(100, (navStats.weeklyProgress / navStats.weeklyTarget) * 100) : 0}%`, height: '100%', background: '#0088b0' }}></div>
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', borderTop: '1px solid var(--color-divider)', paddingTop: '16px' }}>
        <span style={{ width: '30px', height: '30px', borderRadius: '99px', background: 'var(--color-neutral-300)', display: 'grid', placeItems: 'center', fontFamily: 'var(--font-heading)', fontSize: '13px', color: 'var(--color-neutral-800)' }}>{displayName.split(/\s+/).map(part => part[0]).join("").slice(0, 2).toUpperCase()}</span>
        <span style={{ minWidth: 0, flex: 1, fontSize: '15px', color: 'var(--color-neutral-700)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{displayName}</span>
        <button type="button" onClick={onSignOut} style={{ border: 0, padding: 0, background: 'transparent', color: 'var(--color-accent-700)', cursor: 'pointer', font: 'inherit', fontSize: '13px' }}>Sign out</button>
      </div>
    </aside>
  );
}
import { ReactNode } from "react";
import { Sidebar } from "./Sidebar";
import { WorkspaceData } from "@workspace/api-client-react/schemas";

interface LayoutProps {
  children: ReactNode;
  data: WorkspaceData;
}

export function Layout({ children, data }: LayoutProps) {
  // Plan count is the sum of slots in WEEKS, which in dummy is 6.
  return (
    <div style={{ minHeight: '100vh', display: 'flex', background: 'var(--color-bg)', color: 'var(--color-text)', fontFamily: 'var(--font-body)', fontSize: '17px', lineHeight: '1.6' }}>
      <Sidebar 
        navStats={{ 
          catalogCount: data.captures?.length || 0,
          planCount: 6,
          backgroundCount: data.sources?.length || 0
        }} 
      />
      <div style={{ flex: '1 1 0', minWidth: 0 }}>
        {children}
      </div>
    </div>
  );
}
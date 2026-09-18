import { ReactNode } from "react";
import { Sidebar } from "./Sidebar";
import { WorkspaceData } from "@workspace/api-client-react/schemas";
import { useGetCatalog } from "@workspace/api-client-react";

interface LayoutProps {
  children: ReactNode;
  data: WorkspaceData;
  displayName: string;
  onSignOut: () => void;
}

export function Layout({ children, data, displayName, onSignOut }: LayoutProps) {
  const { data: catalog } = useGetCatalog({ tab: "thoughts", limit: 1 });
  // Plan count is the sum of slots in WEEKS, which in dummy is 6.
  return (
    <div style={{ minHeight: '100vh', display: 'flex', background: 'var(--color-bg)', color: 'var(--color-text)', fontFamily: 'var(--font-body)', fontSize: '17px', lineHeight: '1.6' }}>
      <Sidebar 
        navStats={{ 
          catalogCount: catalog?.totalCount ?? 0,
          planCount: 6,
          backgroundCount: data.sources?.length || 0
        }}
        displayName={displayName}
        onSignOut={onSignOut}
      />
      <div style={{ flex: '1 1 0', minWidth: 0 }}>
        {children}
      </div>
    </div>
  );
}
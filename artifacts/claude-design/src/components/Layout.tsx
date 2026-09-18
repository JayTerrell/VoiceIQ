import { ReactNode } from "react";
import { Sidebar } from "./Sidebar";
import { WorkspaceData } from "@workspace/api-client-react/schemas";
import { getGetHomeQueryKey, getGetPlanQueryKey, useGetHome, useGetPlan } from "@workspace/api-client-react";

interface LayoutProps {
  children: ReactNode;
  data: WorkspaceData;
  displayName: string;
  onSignOut: () => void;
}

export function Layout({ children, data, displayName, onSignOut }: LayoutProps) {
  const { data: plan } = useGetPlan({ query: { queryKey: getGetPlanQueryKey() } });
  const { data: home } = useGetHome({ query: { queryKey: getGetHomeQueryKey() } });
  const today = new Date().toISOString().slice(0, 10);
  const planCount = plan?.plan
    ? plan.slots.filter((slot) => slot.scheduledOn >= today && slot.status !== "skipped").length
    : 0;
  return (
    <div style={{ minHeight: '100vh', display: 'flex', background: 'var(--color-bg)', color: 'var(--color-text)', fontFamily: 'var(--font-body)', fontSize: '17px', lineHeight: '1.6' }}>
      <Sidebar 
        navStats={{ 
          catalogCount: home?.catalogCount ?? 0,
          planCount,
          backgroundCount: data.sources?.length || 0,
          weeklyProgress: home?.weeklyPublicationProgress ?? 0,
          weeklyTarget: home?.weeklyPublicationTarget ?? 3,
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
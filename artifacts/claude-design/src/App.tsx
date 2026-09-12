import { Switch, Route, Router } from "wouter";
import { Layout } from "@/components/Layout";
import { WorkspaceProvider, useWorkspace } from "@/lib/workspace";
import Dashboard from "@/pages/Dashboard";
import Capture from "@/pages/Capture";
import Catalog from "@/pages/Catalog";
import Angles from "@/pages/Angles";
import Write from "@/pages/Write";
import Plan from "@/pages/Plan";
import Background from "@/pages/Background";

function AppContent() {
  const { data, isLoading } = useWorkspace();

  if (isLoading) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh', background: 'var(--color-bg)' }}>
        <p style={{ color: 'var(--color-neutral-600)', fontFamily: 'var(--font-body)' }}>Unpacking...</p>
      </div>
    );
  }

  return (
    <Router base={import.meta.env.BASE_URL === '/' ? '' : import.meta.env.BASE_URL}>
      <Layout data={data}>
        <Switch>
          <Route path="/" component={Dashboard} />
          <Route path="/capture" component={Capture} />
          <Route path="/catalog" component={Catalog} />
          <Route path="/angles" component={Angles} />
          <Route path="/write" component={Write} />
          <Route path="/plan" component={Plan} />
          <Route path="/background" component={Background} />
          <Route>
            <div style={{ padding: '60px 56px' }}>404 Not Found</div>
          </Route>
        </Switch>
      </Layout>
    </Router>
  );
}

export default function App() {
  return (
    <WorkspaceProvider>
      <AppContent />
    </WorkspaceProvider>
  );
}
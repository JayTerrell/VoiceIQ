import { useEffect, useRef, useState } from "react";
import {
  ClerkProvider,
  SignIn,
  SignUp,
  useAuth,
  useClerk,
} from "@clerk/react";
import { publishableKeyFromHost } from "@clerk/react/internal";
import { shadcn } from "@clerk/themes";
import { useQueryClient } from "@tanstack/react-query";
import { Switch, Route, Router, Redirect, useLocation } from "wouter";
import {
  getGetMeQueryKey,
  useGetMe,
  useUpdateMe,
} from "@workspace/api-client-react";
import { Layout } from "@/components/Layout";
import { WorkspaceProvider, useWorkspace } from "@/lib/workspace";
import Dashboard from "@/pages/Dashboard";
import Capture from "@/pages/Capture";
import Catalog from "@/pages/Catalog";
import Angles from "@/pages/Angles";
import Write from "@/pages/Write";
import Plan from "@/pages/Plan";
import Background from "@/pages/Background";
import Landing from "@/pages/Landing";
import Onboarding, { type OnboardingData } from "@/pages/Onboarding";
import Explainer from "@/pages/Explainer";
import Series from "@/pages/Series";

const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");
const clerkPubKey = publishableKeyFromHost(
  window.location.hostname,
  import.meta.env.VITE_CLERK_PUBLISHABLE_KEY,
);
const clerkProxyUrl = import.meta.env.VITE_CLERK_PROXY_URL;

function stripBase(path: string): string {
  return basePath && path.startsWith(basePath)
    ? path.slice(basePath.length) || "/"
    : path;
}

const clerkAppearance = {
  theme: shadcn,
  options: {
    logoPlacement: "inside" as const,
    logoLinkUrl: basePath || "/",
    logoImageUrl: `${window.location.origin}${basePath}/logo.svg`,
  },
  variables: {
    colorPrimary: "#007f9f",
    colorForeground: "#201e1d",
    colorMutedForeground: "#6f6a67",
    colorBackground: "#f7f5f1",
    colorInput: "#fffdfa",
    colorInputForeground: "#201e1d",
    colorDanger: "#a33a32",
    colorNeutral: "#d8d3cc",
    fontFamily: "Inter, system-ui, sans-serif",
    borderRadius: "8px",
  },
  elements: {
    rootBox: { width: "100%", display: "flex", justifyContent: "center" },
    cardBox: { width: "440px", maxWidth: "100%", background: "#f7f5f1", boxShadow: "none", border: "1px solid #d8d3cc" },
    card: { boxShadow: "none", background: "transparent" },
    headerTitle: { fontFamily: "var(--font-heading)", color: "#201e1d" },
    headerSubtitle: { color: "#6f6a67" },
    formButtonPrimary: { background: "#007f9f" },
    footerActionLink: { color: "#007f9f" },
  },
};

function LoadingScreen({ message = "Unpacking..." }: { message?: string }) {
  return (
    <div style={{ display: "grid", placeItems: "center", minHeight: "100vh", background: "var(--color-bg)" }}>
      <p style={{ color: "var(--color-neutral-600)", fontFamily: "var(--font-body)" }}>{message}</p>
    </div>
  );
}

function SignInPage() {
  return (
    <div className="presentation-auth-shell">
      <SignIn routing="path" path={`${basePath}/sign-in`} signUpUrl={`${basePath}/sign-up`} />
    </div>
  );
}

function SignUpPage() {
  return (
    <div className="presentation-auth-shell">
      <SignUp routing="path" path={`${basePath}/sign-up`} signInUrl={`${basePath}/sign-in`} />
    </div>
  );
}

function SignedOutRoutes() {
  const [, setLocation] = useLocation();
  return (
    <Switch>
      <Route path="/">
        <Landing onSignIn={() => setLocation("/sign-in")} onSignUp={() => setLocation("/sign-up")} />
      </Route>
      <Route path="/sign-in/*?" component={SignInPage} />
      <Route path="/sign-up/*?" component={SignUpPage} />
      <Route><Redirect to="/" /></Route>
    </Switch>
  );
}

function WorkspaceApp({ displayName }: { displayName: string }) {
  const { data, isLoading } = useWorkspace();
  const { signOut } = useClerk();
  if (isLoading) return <LoadingScreen />;

  return (
    <Layout data={data} displayName={displayName} onSignOut={() => void signOut({ redirectUrl: basePath || "/" })}>
      <Switch>
        <Route path="/"><Dashboard displayName={displayName} /></Route>
        <Route path="/capture" component={Capture} />
        <Route path="/catalog" component={Catalog} />
        <Route path="/angles" component={Angles} />
        <Route path="/write" component={Write} />
        <Route path="/plan" component={Plan} />
        <Route path="/series" component={Series} />
        <Route path="/background" component={Background} />
        <Route><div style={{ padding: "60px 56px" }}>404 Not Found</div></Route>
      </Switch>
    </Layout>
  );
}

function ClerkQueryCacheInvalidator() {
  const { addListener } = useClerk();
  const queryClient = useQueryClient();
  const previousUserId = useRef<string | null | undefined>(undefined);

  useEffect(() => addListener(({ user }) => {
    const nextUserId = user?.id ?? null;
    if (previousUserId.current !== undefined && previousUserId.current !== nextUserId) {
      queryClient.clear();
    }
    previousUserId.current = nextUserId;
  }), [addListener, queryClient]);

  return null;
}

function SignedInApp() {
  const [, setLocation] = useLocation();
  const { data: user, isLoading, error } = useGetMe();
  const updateMe = useUpdateMe();
  const queryClient = useQueryClient();
  const [submitError, setSubmitError] = useState<string | null>(null);

  if (isLoading) return <LoadingScreen message="Preparing your workspace..." />;
  if (error || !user) return <LoadingScreen message="We could not load your account. Please refresh and try again." />;

  const refreshUser = () => queryClient.invalidateQueries({ queryKey: getGetMeQueryKey() });

  const completeOnboarding = async (data: OnboardingData) => {
    setSubmitError(null);
    try {
      await updateMe.mutateAsync({ data: { displayName: data.profile.displayName, timezone: data.profile.timezone } });
       // Link onboarding already creates the server-backed source and extraction job
       // through useCreateLinkSource in Onboarding. Never send a link through the
       // generic add_source action (and never manufacture rawText for it).
       if (!data.sourceResult) {
         await updateMe.mutateAsync({ data: { action: "add_source", source: { title: data.source.title, rawText: data.source.rawText || "" } } });
       }
      await updateMe.mutateAsync({ data: { action: "complete_intake", intakeAnswer: data.intake.answer } });
      await updateMe.mutateAsync({ data: { action: "finish" } });
      await refreshUser();
       // Only discard the reload-safe draft once the server has accepted the
       // complete onboarding transition.
       sessionStorage.removeItem("voice-iq:onboarding-draft:v2");
       setLocation("/background");
    } catch (cause) {
      setSubmitError(cause instanceof Error ? cause.message : "Setup could not be completed.");
    }
  };

  if (user.onboardingState !== "ready") {
    return (
      <>
        <Onboarding onComplete={completeOnboarding} isSubmitting={updateMe.isPending} serverOnboardingState={user.onboardingState} />
        {submitError && <p className="presentation-error" role="alert">{submitError}</p>}
      </>
    );
  }

  if (!user.hasSeenExplainer) {
    return (
      <Explainer onContinue={async () => {
        await updateMe.mutateAsync({ data: { action: "acknowledge_explainer" } });
        await refreshUser();
      }} />
    );
  }

  return (
    <WorkspaceProvider>
      <WorkspaceApp displayName={user.displayName || "Writer"} />
    </WorkspaceProvider>
  );
}

function AppRoutes() {
  const { isLoaded, isSignedIn } = useAuth();
  if (!isLoaded) return <LoadingScreen />;
  return isSignedIn ? <SignedInApp /> : <SignedOutRoutes />;
}

function ClerkApp() {
  const [, setLocation] = useLocation();
  return (
    <ClerkProvider
      publishableKey={clerkPubKey}
      proxyUrl={clerkProxyUrl}
      appearance={clerkAppearance}
      signInUrl={`${basePath}/sign-in`}
      signUpUrl={`${basePath}/sign-up`}
      localization={{
        signIn: { start: { title: "Welcome back", subtitle: "Return to your writing workspace" } },
        signUp: { start: { title: "Create your workspace", subtitle: "Build a body of work from what you know" } },
      }}
      routerPush={(to) => setLocation(stripBase(to))}
      routerReplace={(to) => setLocation(stripBase(to), { replace: true })}
    >
      <ClerkQueryCacheInvalidator />
      <AppRoutes />
    </ClerkProvider>
  );
}

export default function App() {
  return (
    <Router base={basePath}>
      <ClerkApp />
    </Router>
  );
}
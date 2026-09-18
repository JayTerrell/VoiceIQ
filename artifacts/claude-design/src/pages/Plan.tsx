import { useEffect, useMemo, useState } from "react";
import { useLocation } from "wouter";
import {
  getGetCatalogQueryKey,
  getGetHomeQueryKey,
  getGetPlanQueryKey,
  useCreatePlan,
  useCreatePlanSlotDraft,
  useCreateSeriesPartDraft,
  useGetCatalog,
  useGetPlan,
} from "@workspace/api-client-react";
import type { Angle, CaptureRecord, PlanInputGoal, PlanSlot } from "@workspace/api-client-react/schemas";
import { useQueryClient } from "@tanstack/react-query";

const goals: Array<{ value: PlanInputGoal; label: string; description: string }> = [
  { value: "known_for_one_thing", label: "Be known for one thing", description: "Cluster your strongest evidence around one clear point of view." },
  { value: "engagement", label: "Build engagement", description: "Alternate exposed and safe ideas with shorter posts that invite a response." },
  { value: "attract_clients", label: "Attract clients", description: "Lead with proof of competence before asking people to trust your process." },
];

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : "Something went wrong. Please try again.";
}

function dateLabel(value: string) {
  return new Date(`${value}T12:00:00`).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
}

function contentTitle(slot: PlanSlot, angles: Angle[], captures: CaptureRecord[]) {
  if (slot.contentTitle) return slot.contentTitle;
  if (slot.angleId) return angles.find((angle) => angle.id === slot.angleId)?.title ?? "Assigned angle";
  if (slot.captureId) return captures.find((capture) => capture.id === slot.captureId)?.title ?? "Saved thought";
  return "Unassigned slot";
}

export default function Plan() {
  const [, setLocation] = useLocation();
  const queryClient = useQueryClient();
  const plan = useGetPlan({ query: { queryKey: getGetPlanQueryKey() } });
  const angles = useGetCatalog({ tab: "angles", limit: 50 });
  const thoughts = useGetCatalog({ tab: "thoughts", limit: 50 });
  const stories = useGetCatalog({ tab: "stories", limit: 50 });
  const createPlan = useCreatePlan();
  const createSlotDraft = useCreatePlanSlotDraft();
  const createSeriesPartDraft = useCreateSeriesPartDraft();
  const [selectedGoal, setSelectedGoal] = useState<PlanInputGoal>("known_for_one_thing");
  const [slotError, setSlotError] = useState<Record<string, string>>({});

  const angleItems = angles.data?.items.filter((item): item is Angle => "premise" in item) ?? [];
  const captureItems = [
    ...(thoughts.data?.items.filter((item): item is CaptureRecord => "mode" in item) ?? []),
    ...(stories.data?.items.filter((item): item is CaptureRecord => "mode" in item) ?? []),
  ];
  const currentPlan = plan.data?.plan;
  const pendingPlan = plan.data?.pendingPlan ?? null;
  const job = plan.data?.job;
  const processing = createPlan.isPending || job?.status === "queued" || job?.status === "running";
  const slots = plan.data?.slots ?? [];
  const pendingGoal = pendingPlan?.goal;
  const reshuffling = Boolean(pendingGoal && currentPlan && pendingGoal === currentPlan.goal);
  const newGoal = Boolean(pendingGoal && (!currentPlan || pendingGoal !== currentPlan.goal));

  useEffect(() => {
    if (currentPlan?.goal) setSelectedGoal(currentPlan.goal);
  }, [currentPlan?.goal]);

  useEffect(() => {
    if (!processing) return;
    const timer = window.setInterval(() => void plan.refetch(), 2000);
    return () => window.clearInterval(timer);
  }, [processing, plan.refetch]);

  const grouped = useMemo(() => [0, 1].map((weekIndex) => ({
    weekIndex,
    slots: slots.filter((slot) => slot.weekIndex === weekIndex).sort((a, b) => a.scheduledOn.localeCompare(b.scheduledOn)),
    theme: slots.find((slot) => slot.weekIndex === weekIndex)?.weekTheme ?? "Your next ideas",
  })), [slots]);

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: getGetPlanQueryKey() });
    void queryClient.invalidateQueries({ queryKey: getGetHomeQueryKey() });
    void queryClient.invalidateQueries({ queryKey: getGetCatalogQueryKey({ tab: "drafts", limit: 15 }) });
  };

  const generate = async (goal: PlanInputGoal) => {
    setSelectedGoal(goal);
    try {
      await createPlan.mutateAsync({ data: { goal } });
      await plan.refetch();
      invalidate();
    } catch {
      // The mutation error is rendered by the goal control below.
    }
  };

  const openSlot = async (slot: PlanSlot) => {
    setSlotError((current) => ({ ...current, [slot.id]: "" }));
    if (slot.draftId) {
      setLocation(`/write?draftId=${encodeURIComponent(slot.draftId)}`);
      return;
    }
    if (slot.partId) {
      try {
        const result = await createSeriesPartDraft.mutateAsync({ partId: slot.partId });
        invalidate();
        setLocation(`/write?draftId=${encodeURIComponent(result.draftId)}&jobId=${encodeURIComponent(result.job.id)}`);
      } catch (error) { setSlotError((current) => ({ ...current, [slot.id]: errorMessage(error) })); }
      return;
    }
    if (!slot.angleId) {
      setLocation(slot.captureId ? `/angles?captureId=${encodeURIComponent(slot.captureId)}` : "/capture");
      return;
    }
    try {
      const result = await createSlotDraft.mutateAsync({ slotId: slot.id });
      invalidate();
      setLocation(`/write?draftId=${encodeURIComponent(result.draftId)}&jobId=${encodeURIComponent(result.job.id)}`);
    } catch (error) {
      const typed = error as { data?: { error?: string; captureId?: string | null } };
      if (typed.data?.error === "needs_angle" && typed.data.captureId) {
        setLocation(`/angles?captureId=${encodeURIComponent(typed.data.captureId)}`);
        return;
      }
      setSlotError((current) => ({ ...current, [slot.id]: errorMessage(error) }));
    }
  };

  if (plan.isLoading) return <main style={{ maxWidth: "1020px", padding: "60px 56px" }}><p data-testid="status-plan-loading">Loading your plan…</p></main>;
  if (plan.error) return <main style={{ maxWidth: "1020px", padding: "60px 56px" }}><p role="alert" data-testid="status-plan-error">We couldn’t load your plan. Please try again.</p></main>;

  return (
    <main className="animate-v5in" style={{ maxWidth: "1020px", padding: "60px 56px 130px" }}>
      <p style={{ margin: "0 0 10px", fontSize: "11px", letterSpacing: "0.18em", textTransform: "uppercase", color: "var(--color-accent-700)" }}>The plan</p>
      <h1 style={{ margin: "0 0 12px", fontFamily: "var(--font-heading)", fontWeight: 600, fontSize: "46px", lineHeight: 1.05, letterSpacing: "-0.03em" }}>Two weeks, built from your catalog.</h1>
      <p style={{ margin: "0 0 34px", fontSize: "19px", color: "var(--color-neutral-700)" }}>Choose what you want your writing to do. The order follows the goal.</p>

      <section aria-label="Plan goal" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: 12, marginBottom: 44 }}>
        {goals.map((goal) => {
          const active = (currentPlan?.goal ?? selectedGoal) === goal.value;
          return (
            <button key={goal.value} type="button" data-testid={`button-plan-goal-${goal.value}`} onClick={() => void generate(goal.value)} disabled={createPlan.isPending} style={{ textAlign: "left", minHeight: 130, padding: "18px 18px 16px", border: `1px solid ${active ? "#00647f" : "var(--color-neutral-300)"}`, borderRadius: 10, background: active ? "#e7f5f8" : "#fdfdfc", cursor: createPlan.isPending ? "wait" : "pointer", fontFamily: "var(--font-body)" }}>
              <span style={{ display: "block", fontWeight: 600, fontSize: 17, color: active ? "var(--color-accent-700)" : "var(--color-text)" }}>{goal.label}</span>
              <span style={{ display: "block", marginTop: 8, fontSize: 14, lineHeight: 1.4, color: "var(--color-neutral-700)" }}>{goal.description}</span>
            </button>
          );
        })}
      </section>

      {createPlan.error && <p role="alert" data-testid="status-plan-create-error" style={{ color: "#a33a32", marginBottom: 20 }}>We couldn’t start that plan. Please try again.</p>}
      {processing && <div role="status" data-testid="status-plan-processing" style={{ padding: "15px 18px", border: "1px solid var(--color-neutral-300)", background: "#fdfdfc", marginBottom: 30 }}>
        {newGoal ? "Building a new goal-based plan…" : reshuffling ? "Reshuffling your plan…" : "Building your plan…"} Your current schedule stays available while we work.
      </div>}
      {job?.status === "failed" && pendingPlan && <div role="alert" data-testid="status-plan-failed" style={{ padding: "15px 18px", border: "1px solid #d7aaa3", marginBottom: 30 }}>This plan could not be built. <button type="button" data-testid="button-plan-retry" className="btn btn-secondary" onClick={() => void generate(pendingPlan.goal)} disabled={createPlan.isPending}>Try again</button></div>}

      {!currentPlan && !processing ? (
        <div data-testid="empty-plan" style={{ padding: "30px 0", borderTop: "1px solid var(--color-text)" }}>
          <h2 style={{ fontFamily: "var(--font-heading)", fontSize: 30, margin: 0 }}>Your schedule starts with a goal.</h2>
          <p style={{ color: "var(--color-neutral-700)" }}>Pick one above and we’ll arrange the real ideas in your catalog.</p>
        </div>
      ) : (
        <div>
          {grouped.map((week) => (
            <section key={week.weekIndex} data-testid={`section-plan-week-${week.weekIndex}`} style={{ marginBottom: 48 }}>
              <div style={{ display: "flex", alignItems: "baseline", gap: 14, borderBottom: "1px solid var(--color-text)", paddingBottom: 10, marginBottom: 24 }}>
                <h2 style={{ margin: 0, fontFamily: "var(--font-heading)", fontWeight: 600, fontSize: 25 }}>Week {week.weekIndex + 1}</h2>
                <span data-testid={`text-plan-theme-${week.weekIndex}`} style={{ fontSize: 16, fontStyle: "italic", color: "var(--color-neutral-700)" }}>{week.theme}</span>
              </div>
              {!week.slots.length && <p style={{ color: "var(--color-neutral-600)" }}>This week is still being arranged.</p>}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(230px, 1fr))", gap: 18 }}>
                {week.slots.map((slot) => {
                      const title = slot.format === "series_part" ? (slot.contentTitle ?? "Series part") : contentTitle(slot, angleItems, captureItems);
                  const action = slot.draftId ? "Continue draft" : slot.format === "series_part" ? "Draft part" : slot.angleId ? "Start draft" : slot.captureId ? "Find an angle" : "Capture an idea";
                  return (
                    <article key={slot.id} data-testid={`card-plan-slot-${slot.id}`} style={{ padding: "20px 18px", border: "1px solid var(--color-neutral-300)", borderRadius: 10, background: "#fdfdfc", opacity: slot.status === "skipped" ? .58 : 1 }}>
                      <div style={{ display: "flex", justifyContent: "space-between", gap: 10, marginBottom: 12 }}>
                        <span data-testid={`date-plan-slot-${slot.id}`} style={{ fontSize: 12, letterSpacing: ".12em", textTransform: "uppercase", color: "var(--color-neutral-600)" }}>{dateLabel(slot.scheduledOn)}</span>
                        <span data-testid={`status-plan-slot-${slot.id}`} style={{ fontSize: 11, letterSpacing: ".1em", textTransform: "uppercase", color: slot.status === "published" ? "#317044" : "var(--color-accent-700)" }}>{slot.status}</span>
                      </div>
                      {slot.format === "series_part" && <p style={{ margin: "0 0 6px", fontSize: 11, letterSpacing: ".12em", textTransform: "uppercase", color: "var(--color-accent-700)" }}>Series · Part {slot.partIndex ?? ""}</p>}
                      <h3 data-testid={`title-plan-slot-${slot.id}`} style={{ margin: "0 0 8px", fontFamily: "var(--font-heading)", fontSize: 21, lineHeight: 1.2 }}>{title}</h3>
                       {slot.contentSummary && <p style={{ margin: "0 0 12px", color: "var(--color-neutral-700)", fontSize: 14, lineHeight: 1.45 }}>{slot.contentSummary}</p>}
                      <p style={{ margin: "0 0 16px", color: "var(--color-neutral-700)", fontSize: 14 }}>{slot.format === "short_thought" ? "Short thought" : slot.format === "series_part" ? "Series part" : "Story post"}</p>
                      {slot.status !== "skipped" && <button type="button" data-testid={`button-plan-slot-${slot.id}`} className="btn btn-secondary" onClick={() => void openSlot(slot)} disabled={createSlotDraft.isPending} style={{ borderRadius: 7, fontSize: 14 }}>{action}</button>}
                      {slotError[slot.id] && <p role="alert" style={{ margin: "10px 0 0", color: "#a33a32", fontSize: 13 }}>{slotError[slot.id]}</p>}
                    </article>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </main>
  );
}
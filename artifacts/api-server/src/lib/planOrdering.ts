export type PlanCandidate = {
  id: string; kind: "angle" | "capture"; title: string; text?: string;
  score?: number; risk?: "safe" | "exposed"; status?: string;
};
const numeric = /\b\d+(?:\.\d+)?%?\b/;
const competence = /\b(built|led|shipped|reduced|increased|delivered|outcome|result|revenue|saved)\b/i;
const vulnerability = /\b(failed|afraid|anxious|vulnerable|mistake)\b/i;
const stopwords = new Set("a an and are as at be by for from in is it of on or that the this to with".split(" "));
function tokens(candidate: PlanCandidate) {
  return new Set(`${candidate.title} ${candidate.text ?? ""}`.toLocaleLowerCase().match(/[a-z0-9]+/g)?.filter((word) => !stopwords.has(word)) ?? []);
}
function lexical(a: PlanCandidate, anchor: PlanCandidate) {
  const words = tokens(a);
  return [...tokens(anchor)].filter((word) => words.has(word)).length;
}
export function preferredCandidateOrder(goal: "known_for_one_thing" | "engagement" | "attract_clients", candidates: PlanCandidate[]) {
  const stable = [...candidates].sort((a, b) => (b.score ?? 0) - (a.score ?? 0) || a.title.localeCompare(b.title) || a.id.localeCompare(b.id));
  if (goal === "known_for_one_thing") {
    const anchor = stable.find((x) => x.kind === "angle" && x.status === "shortlisted") ?? stable.find((x) => x.kind === "angle");
    return anchor ? [anchor, ...stable.filter((x) => x.id !== anchor.id && x.kind === "angle").sort((a, b) => lexical(b, anchor) - lexical(a, anchor) || (b.score ?? 0) - (a.score ?? 0) || a.id.localeCompare(b.id)), ...stable.filter((x) => x.kind === "capture")] : stable;
  }
  if (goal === "engagement") {
    const classify = (x: PlanCandidate) => x.risk === "exposed" || /\b(failed|fear|afraid|controversial|vulnerable|honest|lesson)\b/i.test(`${x.title} ${x.text ?? ""}`) ? "exposed" : "safe";
    const exposed = stable.filter((x) => classify(x) === "exposed");
    const safe = stable.filter((x) => classify(x) === "safe");
    const out: PlanCandidate[] = []; while (exposed.length || safe.length) { if (exposed.length) out.push(exposed.shift()!); if (safe.length) out.push(safe.shift()!); }
    return out;
  }
  return stable.sort((a, b) => Number(numeric.test(b.text ?? b.title)) - Number(numeric.test(a.text ?? a.title)) || Number(competence.test(b.text ?? b.title)) - Number(competence.test(a.text ?? a.title)) || Number(vulnerability.test(a.text ?? a.title)) - Number(vulnerability.test(b.text ?? b.title)) || a.title.localeCompare(b.title) || a.id.localeCompare(b.id));
}
export type PlanDescriptor = { weekIndex: 0 | 1; format: "story_post" | "short_thought"; candidateKind: "angle" | "capture" | "placeholder"; candidateId: string | null };
export function repairPlanDescriptors(goal: "known_for_one_thing" | "engagement" | "attract_clients", target: number, supplied: Array<Partial<PlanDescriptor>>, candidates: PlanCandidate[]): PlanDescriptor[] {
  const preferred = preferredCandidateOrder(goal, candidates);
  const output: PlanDescriptor[] = [];
  for (let i = 0; i < target * 2; i++) {
    const proposed = supplied[i];
    const candidate = preferred[i];
    output.push({ weekIndex: i < target ? 0 : 1, format: goal === "engagement" ? "short_thought" : proposed?.format === "short_thought" || proposed?.format === "story_post" ? proposed.format : (candidate?.kind === "capture" ? "short_thought" : "story_post"), candidateKind: candidate?.kind ?? "placeholder", candidateId: candidate?.id ?? null });
  }
  return output;
}
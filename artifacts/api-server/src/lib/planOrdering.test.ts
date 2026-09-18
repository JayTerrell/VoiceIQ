import assert from "node:assert/strict";
// @ts-expect-error Node's strip-types runner needs the explicit extension.
import { preferredCandidateOrder, repairPlanDescriptors } from "./planOrdering.ts";

const fixture = [
  { id: "a1", kind: "angle" as const, title: "Reliable delivery", text: "Shipping measurable outcomes", score: 0.9, risk: "safe" as const, status: "shortlisted" as const },
  { id: "a2", kind: "angle" as const, title: "The honest failure", text: "I failed before learning the lesson", score: 0.8, risk: "exposed" as const, status: "proposed" as const },
  { id: "a3", kind: "angle" as const, title: "Reliable operations", text: "Reliable delivery and outcomes", score: 0.7, risk: "safe" as const, status: "proposed" as const },
  { id: "c1", kind: "capture" as const, title: "A client fear", text: "I was afraid of the first launch", score: 0.6 },
];
const known = preferredCandidateOrder("known_for_one_thing", fixture).map((x) => x.id);
assert.deepEqual(known, preferredCandidateOrder("known_for_one_thing", fixture).map((x) => x.id));
const engagement = preferredCandidateOrder("engagement", fixture);
assert.notDeepEqual(known, engagement.map((x) => x.id));
assert.equal(engagement.slice(0, 2).every((x, i) => i === 0 || x.risk !== engagement[i - 1]?.risk), true);
assert.ok(repairPlanDescriptors("engagement", 2, [], fixture).every((x) => x.format === "short_thought"));
assert.notDeepEqual(known, preferredCandidateOrder("attract_clients", fixture).map((x) => x.id));
console.log("planOrdering deterministic goal fixture passed");
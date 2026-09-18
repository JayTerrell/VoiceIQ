import assert from "node:assert/strict";
// @ts-expect-error Node's strip-types runner needs the explicit extension.
import { dedupePullRequests } from "./repositoryIngestion.ts";

const result = dedupePullRequests("https://github.com/acme/project", [
  { number: 1, title: "Release" },
  { number: 2, title: "Release" },
  { number: 1, title: "Release (duplicate)" },
]);
assert.deepEqual(result.map((item) => item.number), [1, 2]);
console.log("repository locator dedupe fixture passed");
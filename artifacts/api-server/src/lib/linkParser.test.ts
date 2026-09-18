import assert from "node:assert/strict";
// @ts-expect-error Node's strip-types runner needs the explicit extension.
import { isSafeAddress } from "./safeNetwork.ts";

assert.equal(isSafeAddress("127.0.0.1"), false);
assert.equal(isSafeAddress("::ffff:127.0.0.1"), false);
assert.equal(isSafeAddress("10.0.0.1"), false);
assert.equal(isSafeAddress("224.0.0.1"), false);
assert.equal(isSafeAddress("203.0.113.1"), false);
assert.equal(isSafeAddress("8.8.8.8"), true);
console.log("link safety fixtures passed");
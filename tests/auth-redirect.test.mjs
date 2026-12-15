import assert from "node:assert/strict";
import test from "node:test";
import { authSearchFor, joinSearchFor, safeNextPath } from "../src/lib/auth-redirect.ts";

test("signup mode retains approved Thing and Quote return destinations", () => {
  for (const path of ["/thing/abc-123", "/quote/def-456"]) {
    assert.deepEqual(joinSearchFor(path), { mode: "signup", next: path });
    assert.deepEqual(authSearchFor(path), { next: path });
  }
});

test("signup mode never forwards disallowed or external destinations", () => {
  for (const path of [
    "https://example.com",
    "//example.com",
    "/\\example.com",
    "/thing/abc?next=https://example.com",
    "/not-allowed",
  ]) {
    assert.equal(safeNextPath(path), undefined);
    assert.deepEqual(joinSearchFor(path), { mode: "signup" });
  }
});

test("signup mode does not add a redundant or empty home destination", () => {
  assert.deepEqual(joinSearchFor(), { mode: "signup" });
  assert.deepEqual(joinSearchFor("/"), { mode: "signup" });
  assert.deepEqual(joinSearchFor(""), { mode: "signup" });
});

import assert from "node:assert/strict";
import test from "node:test";
import { parseSuggestedThingType } from "./type-suggestion.ts";

test("accepts only supported Thing type suggestions", () => {
  assert.equal(parseSuggestedThingType("confession"), "confession");
  assert.equal(parseSuggestedThingType("question"), "question");
  assert.equal(parseSuggestedThingType(null), null);
  assert.equal(parseSuggestedThingType("other"), null);
  assert.equal(parseSuggestedThingType("Question"), null);
  assert.equal(parseSuggestedThingType({ type: "question" }), null);
});

import assert from "node:assert/strict";
import test from "node:test";
import { isMissingPostgresColumn } from "./db-errors.ts";
import { maskHiddenThingCounts } from "./thing-count-privacy.ts";

test("redacts only the enabled count preferences for non-owners", () => {
  const thing = maskHiddenThingCounts({
    is_mine: false,
    hide_likes: true,
    hide_votes: false,
    like_count: 12,
    same_count: 7,
    nah_count: 5,
    total_votes: 12,
    similarity_score: 58,
    comment_count: 3,
  });

  assert.equal(thing.like_count, null);
  assert.equal(thing.same_count, 7);
  assert.equal(thing.nah_count, 5);
  assert.equal(thing.total_votes, 12);
  assert.equal(thing.similarity_score, 58);
  assert.equal(thing.comment_count, 3);
});

test("redacts all vote counts and derived similarity for non-owners", () => {
  const thing = maskHiddenThingCounts({
    is_mine: false,
    hide_likes: false,
    hide_votes: true,
    like_count: 12,
    same_count: 7,
    nah_count: 5,
    total_votes: 12,
    similarity_score: 58,
  });

  assert.equal(thing.like_count, 12);
  assert.equal(thing.same_count, null);
  assert.equal(thing.nah_count, null);
  assert.equal(thing.total_votes, null);
  assert.equal(thing.similarity_score, null);
});

test("preserves hidden counts for the owner", () => {
  const input = {
    is_mine: true,
    hide_likes: true,
    hide_votes: true,
    like_count: 12,
    same_count: 7,
    nah_count: 5,
    total_votes: 12,
    similarity_score: 58,
  };

  assert.deepEqual(maskHiddenThingCounts(input), input);
});

test("recognizes only the exact undefined column error", () => {
  assert.equal(
    isMissingPostgresColumn(
      { code: "42703", message: "column profiles.suspended_until does not exist" },
      "suspended_until",
    ),
    true,
  );
  assert.equal(
    isMissingPostgresColumn(
      { code: "42703", message: "column profiles.paused_at does not exist" },
      "suspended_until",
    ),
    false,
  );
  assert.equal(
    isMissingPostgresColumn(
      { code: "42703", message: "column profiles.suspended_until_legacy does not exist" },
      "suspended_until",
    ),
    false,
  );
  assert.equal(
    isMissingPostgresColumn(
      { code: "08006", message: "column profiles.suspended_until does not exist" },
      "suspended_until",
    ),
    false,
  );
});

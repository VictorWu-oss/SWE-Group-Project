import assert from "node:assert/strict";
import { test } from "node:test";
import {
  canSubmitAccountDeletion,
  parseMe,
  parseMyReview,
  reportTone,
  resolvedLabel
} from "../src/main/account.ts";
import { parseReview } from "../src/rating/reviews.ts";

test("parseMe reads the signed-in user and admin flag", () => {
  assert.deepEqual(
    parseMe({ user: { username: "lia", isAdmin: false } }),
    {
      username: "lia",
      isAdmin: false
    }
  );
  assert.throws(
    () => parseMe({ user: { username: 3 } }),
    /invalid/
  );
});

test("parseMyReview includes the bathroom name", () => {
  const review = parseMyReview({
    id: 1,
    bathroomId: "b1",
    bathroomName: "West",
    anonymous: true,
    cleanliness: 4,
    busyness: "Low",
    comment: null,
    createdAt: "2026-12-06T20:00:00.000Z",
    updatedAt: null
  });
  assert.equal(review.bathroomName, "West");
  assert.equal(review.anonymous, true);
  assert.throws(() => parseMyReview({ id: 1 }), /invalid/);
});

test("reviews carry canDelete (owner or admin), defaulting to isMine", () => {
  const base = {
    id: 1,
    username: "lia",
    anonymous: false,
    cleanliness: 4,
    busyness: "Low",
    comment: null,
    createdAt: "2026-12-06T20:00:00.000Z",
    updatedAt: null,
    isMine: false
  };
  assert.equal(
    parseReview({ ...base, canDelete: true }).canDelete,
    true
  );
  assert.equal(parseReview(base).canDelete, false);
  assert.equal(
    parseReview({ ...base, isMine: true }).canDelete,
    true
  );
});

test("report tone: red while open, green once resolved", () => {
  assert.equal(reportTone("open"), "problem");
  assert.equal(reportTone("in_progress"), "problem");
  assert.equal(reportTone("resolved"), "resolved");
  assert.equal(reportTone("dismissed"), "closed");
});

test("resolved label names who and when", () => {
  const label = resolvedLabel({
    resolvedAt: "2026-12-06T20:00:00.000Z",
    resolvedBy: "sam"
  });
  assert.match(label, /^Resolved .+ by sam$/);
  assert.match(
    resolvedLabel({
      resolvedAt: "2026-12-06T20:00:00.000Z",
      resolvedBy: null
    }),
    /^Resolved /
  );
  assert.equal(
    resolvedLabel({ resolvedAt: null, resolvedBy: null }),
    ""
  );
});

test("account deletion needs the exact username and a password", () => {
  assert.equal(
    canSubmitAccountDeletion("lia", "lia", "pw"),
    true
  );
  assert.equal(
    canSubmitAccountDeletion("lia", " lia ", "pw"),
    true
  );
  assert.equal(
    canSubmitAccountDeletion("lia", "sam", "pw"),
    false
  );
  assert.equal(
    canSubmitAccountDeletion("lia", "lia", ""),
    false
  );
});

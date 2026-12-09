import assert from "node:assert/strict";
import { test } from "node:test";
import {
  COMMENT_LIMIT,
  commentCounter,
  formatReviewDate,
  normalizeComment,
  parseReview,
  reviewAuthorLabel,
  reviewsButtonLabel
} from "../src/rating/reviews.ts";

const valid = {
  id: 7,
  username: "lia",
  anonymous: false,
  cleanliness: 4,
  busyness: "Low",
  comment: "Clean.",
  createdAt: "2026-12-06T20:00:00.000Z",
  updatedAt: null,
  isMine: true
};

test("parseReview accepts a valid review", () => {
  // canDelete defaults to isMine when the server omits it.
  assert.deepEqual(parseReview(valid), {
    ...valid,
    demo: false,
    canDelete: true
  });
});

test("demo reviews are parsed and labeled as demo", () => {
  const demo = parseReview({
    ...valid,
    username: null,
    isMine: false,
    demo: true
  });
  assert.equal(demo.demo, true);
  assert.equal(reviewAuthorLabel(demo), "Demo review");
  assert.throws(
    () => parseReview({ ...valid, demo: "yes" }),
    /invalid review/
  );
});

test("parseReview rejects malformed reviews", () => {
  for (const bad of [
    null,
    { ...valid, id: "7" },
    { ...valid, cleanliness: 6 },
    { ...valid, busyness: "Packed" },
    { ...valid, username: 3 },
    { ...valid, comment: 5 },
    { ...valid, createdAt: "not a date" },
    { ...valid, isMine: "yes" }
  ]) {
    assert.throws(() => parseReview(bad), /invalid review/);
  }
});

test("reviewAuthorLabel shows the name, or Anonymous, and marks your own", () => {
  assert.equal(reviewAuthorLabel(valid), "lia (you)");
  assert.equal(
    reviewAuthorLabel({ ...valid, isMine: false }),
    "lia"
  );
  assert.equal(
    reviewAuthorLabel({
      ...valid,
      username: null,
      isMine: false
    }),
    "Anonymous"
  );
  assert.equal(
    reviewAuthorLabel({
      ...valid,
      username: null,
      anonymous: true
    }),
    "Anonymous (you)"
  );
});

test("normalizeComment trims and turns blank into null", () => {
  assert.equal(normalizeComment("  hi  "), "hi");
  assert.equal(normalizeComment("   "), null);
  assert.equal(normalizeComment(""), null);
});

test("commentCounter counts trimmed characters against the limit", () => {
  assert.equal(COMMENT_LIMIT, 500);
  assert.deepEqual(commentCounter(" abc "), {
    label: "3/500",
    overLimit: false
  });
  assert.deepEqual(commentCounter("x".repeat(501)), {
    label: "501/500",
    overLimit: true
  });
});

test("reviewsButtonLabel shows the count", () => {
  assert.equal(reviewsButtonLabel(0, false), "No reviews yet");
  assert.equal(reviewsButtonLabel(1, false), "See review (1)");
  assert.equal(reviewsButtonLabel(3, false), "See reviews (3)");
  assert.equal(reviewsButtonLabel(3, true), "Hide reviews");
});

test("formatReviewDate notes edits", () => {
  const created = formatReviewDate(valid);
  assert.ok(created.length > 0);
  assert.ok(!created.includes("edited"));
  assert.match(
    formatReviewDate({
      ...valid,
      updatedAt: "2026-12-07T20:00:00.000Z"
    }),
    /edited/
  );
});

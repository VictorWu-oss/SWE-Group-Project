// Pure helpers for the public review list (no React, no network) so they can
// be unit tested with Node's test runner.
import type {
  Busyness,
  CleanlinessRating
} from "../main/types";

export type Review = {
  id: number;
  // Null when the review is anonymous or predates usernames on reviews.
  username: string | null;
  anonymous: boolean;
  // Seeded sample review, shown as "Demo review" (not a real visitor).
  demo: boolean;
  cleanliness: CleanlinessRating;
  busyness: Busyness;
  comment: string | null;
  createdAt: string;
  updatedAt: string | null;
  // True when the signed-in viewer wrote it (they may edit or delete it).
  isMine: boolean;
  // Author or admin: may delete it.
  canDelete: boolean;
};

export const COMMENT_LIMIT = 500;

function isRecord(
  value: unknown
): value is Record<string, unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value)
  );
}

function isDate(value: unknown): value is string {
  return (
    typeof value === "string" &&
    !Number.isNaN(Date.parse(value))
  );
}

export function parseReview(value: unknown): Review {
  if (
    !isRecord(value) ||
    typeof value.id !== "number" ||
    !Number.isInteger(value.id) ||
    !(
      value.username === null ||
      typeof value.username === "string"
    ) ||
    typeof value.anonymous !== "boolean" ||
    !(
      value.demo === undefined ||
      typeof value.demo === "boolean"
    ) ||
    typeof value.cleanliness !== "number" ||
    !Number.isInteger(value.cleanliness) ||
    value.cleanliness < 1 ||
    value.cleanliness > 5 ||
    !["Low", "Medium", "High"].includes(
      value.busyness as string
    ) ||
    !(
      value.comment === null ||
      typeof value.comment === "string"
    ) ||
    !isDate(value.createdAt) ||
    !(value.updatedAt === null || isDate(value.updatedAt)) ||
    typeof value.isMine !== "boolean" ||
    !(
      value.canDelete === undefined ||
      typeof value.canDelete === "boolean"
    )
  ) {
    throw new Error(
      "Bathroom service returned an invalid review."
    );
  }
  return {
    id: value.id,
    username: value.username,
    anonymous: value.anonymous,
    demo: value.demo === true,
    cleanliness: value.cleanliness as CleanlinessRating,
    busyness: value.busyness as Busyness,
    comment: value.comment,
    createdAt: value.createdAt,
    updatedAt: value.updatedAt,
    isMine: value.isMine,
    canDelete:
      typeof value.canDelete === "boolean"
        ? value.canDelete
        : value.isMine
  };
}

export function reviewAuthorLabel(review: Review): string {
  if (review.demo) return "Demo review";
  const name = review.username ?? "Anonymous";
  return review.isMine ? `${name} (you)` : name;
}

export function normalizeComment(text: string): string | null {
  const trimmed = text.trim();
  return trimmed ? trimmed : null;
}

export function commentCounter(text: string): {
  label: string;
  overLimit: boolean;
} {
  const length = text.trim().length;
  return {
    label: `${length}/${COMMENT_LIMIT}`,
    overLimit: length > COMMENT_LIMIT
  };
}

export function reviewsButtonLabel(
  count: number,
  open: boolean
): string {
  if (open) return "Hide reviews";
  if (count === 0) return "No reviews yet";
  return count === 1
    ? "See review (1)"
    : `See reviews (${count})`;
}

export function formatReviewDate(review: Review): string {
  const date = new Date(review.createdAt).toLocaleDateString(
    [],
    {
      month: "short",
      day: "numeric",
      year: "numeric"
    }
  );
  return review.updatedAt ? `${date} · edited` : date;
}

// Pure helpers for the account panel and report cards (no React/network).
import type { Busyness, CleanlinessRating } from "./types";

export type Me = { username: string; isAdmin: boolean };

export type MyReview = {
  id: number;
  bathroomId: string;
  bathroomName: string;
  anonymous: boolean;
  cleanliness: CleanlinessRating;
  busyness: Busyness;
  comment: string | null;
  createdAt: string;
  updatedAt: string | null;
};

function isRecord(
  value: unknown
): value is Record<string, unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value)
  );
}

const isDate = (value: unknown) =>
  typeof value === "string" && !Number.isNaN(Date.parse(value));

export function parseMe(body: unknown): Me {
  const user = isRecord(body) ? body.user : null;
  if (
    !isRecord(user) ||
    typeof user.username !== "string" ||
    typeof user.isAdmin !== "boolean"
  ) {
    throw new Error(
      "Bathroom service returned an invalid account."
    );
  }
  return { username: user.username, isAdmin: user.isAdmin };
}

export function parseMyReview(value: unknown): MyReview {
  if (
    !isRecord(value) ||
    typeof value.id !== "number" ||
    typeof value.bathroomId !== "string" ||
    typeof value.bathroomName !== "string" ||
    typeof value.anonymous !== "boolean" ||
    typeof value.cleanliness !== "number" ||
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
    !(value.updatedAt === null || isDate(value.updatedAt))
  ) {
    throw new Error(
      "Bathroom service returned an invalid review."
    );
  }
  return value as unknown as MyReview;
}

export type ReportTone = "problem" | "resolved" | "closed";

// Open and in-progress reports show red (something is wrong); resolved show
// green; dismissed reports are neutral.
export function reportTone(status: string): ReportTone {
  if (status === "resolved") return "resolved";
  if (status === "dismissed") return "closed";
  return "problem";
}

export function resolvedLabel(report: {
  resolvedAt: string | null;
  resolvedBy: string | null;
}): string {
  if (!report.resolvedAt) return "";
  const when = new Date(report.resolvedAt).toLocaleString([], {
    dateStyle: "medium",
    timeStyle: "short"
  });
  return report.resolvedBy
    ? `Resolved ${when} by ${report.resolvedBy}`
    : `Resolved ${when}`;
}

export function canSubmitAccountDeletion(
  signedInUsername: string,
  typedUsername: string,
  password: string
): boolean {
  return (
    typedUsername.trim() === signedInUsername &&
    password.length > 0
  );
}

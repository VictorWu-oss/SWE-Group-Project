// Open maintenance issues shown on the map and list, plus the
// "N/M bathrooms available" count. Pure so it can be unit tested in Node.
import type { MaintenanceCategory } from "./types";

export type OpenIssue = {
  id: number;
  category: MaintenanceCategory;
  description: string;
  status: "open" | "in_progress";
  createdAt: string;
};

const CATEGORY_LABELS: Record<MaintenanceCategory, string> = {
  cleanliness: "Cleanliness",
  supplies: "Supplies",
  fixture: "Broken fixture",
  accessibility: "Accessibility",
  safety: "Safety",
  other: "Other"
};

export function availabilityLabel(
  visible: number,
  total: number
) {
  return `${visible}/${total} ${total === 1 ? "bathroom" : "bathrooms"} available`;
}

export function issueLines(issues: OpenIssue[]) {
  return issues.map((issue) => {
    const label = CATEGORY_LABELS[issue.category] ?? "Issue";
    return issue.description
      ? `${label}: ${issue.description}`
      : label;
  });
}

// Older APIs send no issues; malformed entries are dropped.
export function parseOpenIssues(value: unknown): OpenIssue[] {
  if (!Array.isArray(value)) return [];
  return value.filter(
    (issue): issue is OpenIssue =>
      typeof issue === "object" &&
      issue !== null &&
      typeof issue.id === "number" &&
      typeof issue.category === "string" &&
      issue.category in CATEGORY_LABELS &&
      typeof issue.description === "string" &&
      (issue.status === "open" ||
        issue.status === "in_progress") &&
      typeof issue.createdAt === "string"
  );
}

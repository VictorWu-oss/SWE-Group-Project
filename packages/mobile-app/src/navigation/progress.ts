// Live navigation math: where the walker is along the route, the current
// turn, and what is left. Pure so it can be unit tested in Node.
import type { Coordinates } from "../main/types";

export type RouteStep = {
  instruction: string;
  type: number;
  distanceMeters: number;
  durationSeconds: number;
  startIndex: number;
  endIndex: number;
};

export type NavigationRoute = {
  coordinates: Coordinates[];
  distanceMeters: number;
  durationSeconds: number;
  instructions: string[];
  steps?: RouteStep[];
};

export type NavigationProgress = {
  stepIndex: number;
  distanceToManeuverMeters: number;
  remainingMeters: number;
  remainingSeconds: number;
  arrival: Date;
  offRouteMeters: number;
  arrived: boolean;
};

const ARRIVAL_METERS = 15;
const METERS_PER_DEGREE = 111_320;

// Local flat projection: accurate to well under a meter across a campus.
function toMeters(origin: Coordinates, point: Coordinates) {
  const scale = Math.cos((origin.latitude * Math.PI) / 180);
  return {
    x:
      (point.longitude - origin.longitude) *
      METERS_PER_DEGREE *
      scale,
    y: (point.latitude - origin.latitude) * METERS_PER_DEGREE
  };
}

function metersBetween(
  first: Coordinates,
  second: Coordinates
) {
  const { x, y } = toMeters(first, second);
  return Math.hypot(x, y);
}

export function navigationProgress(
  route: NavigationRoute,
  position: Coordinates,
  now: number,
  previousStep = 0
): NavigationProgress {
  const points = route.coordinates.length
    ? route.coordinates
    : [position];
  const cumulative = [0];
  for (let index = 1; index < points.length; index += 1) {
    cumulative.push(
      cumulative[index - 1] +
        metersBetween(points[index - 1], points[index])
    );
  }
  const total = cumulative[cumulative.length - 1];

  // Closest point on the route polyline.
  let along = 0;
  let offRouteMeters = metersBetween(points[0], position);
  for (let index = 0; index < points.length - 1; index += 1) {
    const start = points[index];
    const end = toMeters(start, points[index + 1]);
    const here = toMeters(start, position);
    const lengthSquared = end.x * end.x + end.y * end.y;
    const t =
      lengthSquared === 0
        ? 0
        : Math.max(
            0,
            Math.min(
              1,
              (here.x * end.x + here.y * end.y) / lengthSquared
            )
          );
    const distance = Math.hypot(
      here.x - t * end.x,
      here.y - t * end.y
    );
    if (distance < offRouteMeters) {
      offRouteMeters = distance;
      along = cumulative[index] + t * Math.sqrt(lengthSquared);
    }
  }

  const remainingMeters = Math.max(0, total - along);
  const remainingSeconds =
    total > 0
      ? route.durationSeconds * (remainingMeters / total)
      : 0;
  const steps = route.steps ?? [];
  const endOf = (step: RouteStep) =>
    cumulative[Math.min(step.endIndex, cumulative.length - 1)];
  let stepIndex = steps.findIndex(
    (step) => endOf(step) > along + 0.5
  );
  if (stepIndex === -1)
    stepIndex = Math.max(0, steps.length - 1);
  stepIndex = Math.min(
    Math.max(stepIndex, previousStep),
    Math.max(0, steps.length - 1)
  );
  const distanceToManeuverMeters = steps.length
    ? Math.max(0, endOf(steps[stepIndex]) - along)
    : remainingMeters;

  return {
    stepIndex,
    distanceToManeuverMeters,
    remainingMeters,
    remainingSeconds,
    arrival: new Date(
      now + Math.round(remainingSeconds) * 1000
    ),
    offRouteMeters,
    arrived:
      metersBetween(points[points.length - 1], position) <=
      ARRIVAL_METERS
  };
}

export function formatShortDistance(meters: number) {
  const miles = meters / 1609.344;
  if (miles >= 0.1) return `${miles.toFixed(1)} mi`;
  const feet = meters * 3.28084;
  return `${feet >= 100 ? Math.round(feet / 10) * 10 : Math.max(5, Math.round(feet / 5) * 5)} ft`;
}

export function formatArrival(date: Date) {
  const hours = date.getHours();
  const minutes = String(date.getMinutes()).padStart(2, "0");
  return `${hours % 12 || 12}:${minutes} ${hours < 12 ? "AM" : "PM"}`;
}

// Valhalla maneuver types → MaterialCommunityIcons names.
const ICONS: Record<number, string> = {
  4: "flag-checkered",
  5: "flag-checkered",
  6: "flag-checkered",
  9: "arrow-top-right",
  10: "arrow-right-top",
  11: "arrow-right-bottom",
  12: "arrow-u-right-top",
  13: "arrow-u-left-top",
  14: "arrow-left-bottom",
  15: "arrow-left-top",
  16: "arrow-top-left",
  2: "arrow-top-right",
  3: "arrow-top-left",
  23: "arrow-top-right",
  24: "arrow-top-left",
  26: "rotate-right",
  27: "rotate-right"
};

export function maneuverIcon(type: number) {
  return ICONS[type] ?? "arrow-up";
}

// Older API responses have no steps; malformed entries are dropped.
export function parseRouteSteps(value: unknown): RouteStep[] {
  if (!Array.isArray(value)) return [];
  return value.filter(
    (step): step is RouteStep =>
      typeof step === "object" &&
      step !== null &&
      typeof step.instruction === "string" &&
      [
        "type",
        "distanceMeters",
        "durationSeconds",
        "startIndex",
        "endIndex"
      ].every(
        (key) =>
          typeof (step as Record<string, unknown>)[key] ===
          "number"
      )
  );
}

// While walking step N the banner announces the turn that ends it (step N+1),
// with the one after that as "Then"; on the last step it shows the arrival.
export function upcomingManeuvers(
  steps: RouteStep[],
  stepIndex: number
): [RouteStep | null, RouteStep | null] {
  if (!steps.length) return [null, null];
  const last = steps.length - 1;
  const next = Math.min(stepIndex + 1, last);
  return [
    steps[next],
    next + 1 <= last ? steps[next + 1] : null
  ];
}

export type DirectionRow = {
  key: string;
  instruction: string;
  icon: string;
  distance: string | null;
  // done: already walked (greyed out); next: the turn in the banner.
  status: "done" | "next" | "upcoming";
};

// The navigation map's dropdown list of every direction. stepIndex is the
// step being walked (null before the first GPS fix, treated as the first);
// the banner announces the step after it, so that one is "next".
export function directionRows(
  steps: RouteStep[],
  instructions: string[],
  stepIndex: number | null,
  arrived: boolean
): DirectionRow[] {
  if (!steps.length)
    return instructions.map((instruction, index) => ({
      key: `${index}`,
      instruction,
      icon: "arrow-up",
      distance: null,
      status: arrived ? "done" : "upcoming"
    }));
  const next = Math.min((stepIndex ?? 0) + 1, steps.length - 1);
  return steps.map((step, index) => ({
    key: `${index}`,
    instruction: step.instruction,
    icon: maneuverIcon(step.type),
    distance:
      step.distanceMeters > 0
        ? formatShortDistance(step.distanceMeters)
        : null,
    status:
      arrived || index < next
        ? "done"
        : index === next
          ? "next"
          : "upcoming"
  }));
}

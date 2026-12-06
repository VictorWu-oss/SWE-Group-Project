import assert from "node:assert/strict";
import { test } from "node:test";
import {
  formatArrival,
  formatShortDistance,
  maneuverIcon,
  navigationProgress
} from "../src/navigation/progress.ts";

// A straight north-going path: 0.001° latitude ≈ 111 m per segment.
const coordinates = [
  { latitude: 35.3, longitude: -120.66 },
  { latitude: 35.301, longitude: -120.66 },
  { latitude: 35.302, longitude: -120.66 },
  { latitude: 35.303, longitude: -120.66 }
];
const route = {
  coordinates,
  distanceMeters: 333,
  durationSeconds: 300,
  instructions: [],
  steps: [
    {
      instruction: "Walk north.",
      type: 2,
      distanceMeters: 111,
      durationSeconds: 100,
      startIndex: 0,
      endIndex: 1
    },
    {
      instruction: "Continue.",
      type: 8,
      distanceMeters: 222,
      durationSeconds: 200,
      startIndex: 1,
      endIndex: 3
    },
    {
      instruction: "Arrive.",
      type: 4,
      distanceMeters: 0,
      durationSeconds: 0,
      startIndex: 3,
      endIndex: 3
    }
  ]
};
const now = Date.UTC(2026, 11, 6, 5, 0, 0);

test("midway along the first segment", () => {
  const p = navigationProgress(
    route,
    { latitude: 35.3005, longitude: -120.66 },
    now
  );
  assert.equal(p.stepIndex, 0);
  assert.ok(
    Math.abs(p.distanceToManeuverMeters - 55.6) < 2,
    `to maneuver ${p.distanceToManeuverMeters}`
  );
  assert.ok(
    Math.abs(p.remainingMeters - 278) < 3,
    `remaining ${p.remainingMeters}`
  );
  assert.ok(p.offRouteMeters < 1);
  assert.equal(p.arrived, false);
});

test("remaining time scales with remaining distance and sets the arrival time", () => {
  const p = navigationProgress(
    route,
    { latitude: 35.3005, longitude: -120.66 },
    now
  );
  assert.ok(
    Math.abs(p.remainingSeconds - 250) < 3,
    `seconds ${p.remainingSeconds}`
  );
  assert.equal(
    p.arrival.getTime(),
    now + Math.round(p.remainingSeconds) * 1000
  );
});

test("off-route distance is measured to the nearest point on the route", () => {
  const p = navigationProgress(
    route,
    { latitude: 35.3015, longitude: -120.6595 },
    now
  );
  assert.ok(
    p.offRouteMeters > 40 && p.offRouteMeters < 50,
    `off ${p.offRouteMeters}`
  );
  assert.equal(p.stepIndex, 1);
});

test("the step never moves backwards from GPS jitter", () => {
  const p = navigationProgress(
    route,
    { latitude: 35.3009, longitude: -120.66 },
    now,
    1
  );
  assert.equal(p.stepIndex, 1);
});

test("arrival within 15 m of the destination", () => {
  const p = navigationProgress(
    route,
    { latitude: 35.30292, longitude: -120.66 },
    now
  );
  assert.equal(p.arrived, true);
});

test("a zero-length route counts as arrived without dividing by zero", () => {
  const point = { latitude: 35.3, longitude: -120.66 };
  const p = navigationProgress(
    {
      coordinates: [point],
      distanceMeters: 0,
      durationSeconds: 0,
      instructions: [],
      steps: []
    },
    point,
    now
  );
  assert.equal(p.arrived, true);
  assert.equal(p.remainingSeconds, 0);
  assert.ok(Number.isFinite(p.remainingMeters));
});

test("labels for the banner and bottom bar", () => {
  assert.equal(formatShortDistance(106.68), "350 ft");
  assert.equal(formatShortDistance(321.87), "0.2 mi");
  assert.equal(
    formatArrival(new Date(2026, 11, 6, 21, 42)),
    "9:42 PM"
  );
  assert.equal(maneuverIcon(10), "arrow-right-top");
  assert.equal(maneuverIcon(15), "arrow-left-top");
  assert.equal(maneuverIcon(4), "flag-checkered");
  assert.equal(maneuverIcon(999), "arrow-up");
});

test("route steps are parsed defensively from the API response", async () => {
  const { parseRouteSteps } =
    await import("../src/navigation/progress.ts");
  const good = {
    instruction: "Walk north.",
    type: 2,
    distanceMeters: 120,
    durationSeconds: 90,
    startIndex: 0,
    endIndex: 3
  };
  assert.deepEqual(
    parseRouteSteps([
      good,
      { instruction: 5 },
      null,
      { ...good, endIndex: "x" }
    ]),
    [good]
  );
  assert.deepEqual(parseRouteSteps(undefined), []);
});

test("the banner shows the next maneuver and the one after it, like Apple Maps", async () => {
  const { upcomingManeuvers } =
    await import("../src/navigation/progress.ts");
  assert.deepEqual(
    upcomingManeuvers(route.steps, 0).map(
      (step) => step?.instruction ?? null
    ),
    ["Continue.", "Arrive."]
  );
  assert.deepEqual(
    upcomingManeuvers(route.steps, 1).map(
      (step) => step?.instruction ?? null
    ),
    ["Arrive.", null]
  );
  assert.deepEqual(
    upcomingManeuvers(route.steps, 2).map(
      (step) => step?.instruction ?? null
    ),
    ["Arrive.", null]
  );
  assert.deepEqual(upcomingManeuvers([], 0), [null, null]);
});

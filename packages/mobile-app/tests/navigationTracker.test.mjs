import assert from "node:assert/strict";
import { test } from "node:test";
import {
  initialTracker,
  onFix,
  shouldUpdateHeading
} from "../src/navigation/tracker.ts";

const route = {
  coordinates: [
    { latitude: 35.3, longitude: -120.66 },
    { latitude: 35.301, longitude: -120.66 },
    { latitude: 35.302, longitude: -120.66 }
  ],
  distanceMeters: 222,
  durationSeconds: 200,
  instructions: [],
  steps: [
    {
      instruction: "A",
      type: 2,
      distanceMeters: 111,
      durationSeconds: 100,
      startIndex: 0,
      endIndex: 1
    },
    {
      instruction: "B",
      type: 15,
      distanceMeters: 111,
      durationSeconds: 100,
      startIndex: 1,
      endIndex: 2
    },
    {
      instruction: "Arrive",
      type: 4,
      distanceMeters: 0,
      durationSeconds: 0,
      startIndex: 2,
      endIndex: 2
    }
  ]
};
const offRoute = { latitude: 35.3005, longitude: -120.6594 }; // ~54 m east of the path
const onRoute = { latitude: 35.3005, longitude: -120.66 };
const good = (location) => ({ location, accuracy: 8 });

test("re-routes only after two consecutive accurate off-route fixes", () => {
  let s = initialTracker();
  let r = onFix(s, route, good(offRoute), 100_000);
  s = r.state;
  assert.equal(r.reroute, false);
  r = onFix(s, route, good(offRoute), 101_000);
  s = r.state;
  assert.equal(r.reroute, true);
  assert.equal(s.lastRerouteAt, 101_000);
});

test("an on-route fix resets the off-route count", () => {
  let s = initialTracker();
  s = onFix(s, route, good(offRoute), 100_000).state;
  s = onFix(s, route, good(onRoute), 101_000).state;
  assert.equal(
    onFix(s, route, good(offRoute), 102_000).reroute,
    false
  );
});

test("re-routes at most every 15 seconds", () => {
  let s = { ...initialTracker(), lastRerouteAt: 100_000 };
  s = onFix(s, route, good(offRoute), 105_000).state;
  assert.equal(
    onFix(s, route, good(offRoute), 106_000).reroute,
    false
  );
  assert.equal(
    onFix(s, route, good(offRoute), 116_000).reroute,
    true
  );
});

test("inaccurate fixes move nothing: no re-route, no step change, no arrival", () => {
  let s = initialTracker();
  const near = { latitude: 35.302, longitude: -120.66 };
  for (let i = 0; i < 3; i += 1) {
    const r = onFix(
      s,
      route,
      { location: offRoute, accuracy: 120 },
      100_000 + i * 1000
    );
    assert.equal(r.reroute, false);
    s = r.state;
  }
  const r = onFix(
    s,
    route,
    { location: near, accuracy: 200 },
    110_000
  );
  assert.equal(r.progress.arrived, false);
  assert.equal(r.state.step, 0);
});

test("arrival is latched once reached", () => {
  let s = onFix(
    initialTracker(),
    route,
    good({ latitude: 35.30195, longitude: -120.66 }),
    100_000
  ).state;
  assert.equal(s.arrived, true);
  const r = onFix(
    s,
    route,
    good({ latitude: 35.30183, longitude: -120.66 }),
    101_000
  );
  assert.equal(r.progress.arrived, true);
});

test("heading updates are limited to real changes and about 10 per second", () => {
  assert.equal(shouldUpdateHeading(null, 90, 0, 1000), true);
  assert.equal(
    shouldUpdateHeading(90, 91, 0, 1000),
    false,
    "under 3 degrees"
  );
  assert.equal(
    shouldUpdateHeading(90, 95, 950, 1000),
    false,
    "within 100 ms"
  );
  assert.equal(shouldUpdateHeading(90, 95, 800, 1000), true);
  assert.equal(
    shouldUpdateHeading(359, 2, 0, 1000),
    true,
    "wraps around north (3 degrees)"
  );
  assert.equal(
    shouldUpdateHeading(359, 0, 0, 1000),
    false,
    "wraps around north (1 degree)"
  );
});

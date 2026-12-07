import assert from "node:assert/strict";
import { test } from "node:test";
import { directionRows } from "../src/navigation/progress.ts";

const step = (instruction, type, distanceMeters) => ({
  instruction,
  type,
  distanceMeters,
  durationSeconds: 60,
  startIndex: 0,
  endIndex: 1
});
const steps = [
  step("Walk north on Via Carta.", 1, 120),
  step("Turn right onto Perimeter Road.", 10, 200),
  step("Turn left.", 15, 40),
  step("Your destination is on the right.", 5, 0)
];
const statuses = (rows) => rows.map((row) => row.status);

test("before any GPS fix every step is upcoming except the first turn", () => {
  const rows = directionRows(steps, [], null, false);
  assert.deepEqual(statuses(rows), [
    "done",
    "next",
    "upcoming",
    "upcoming"
  ]);
});

test("steps already walked are done; the banner's turn is next", () => {
  const rows = directionRows(steps, [], 1, false);
  assert.deepEqual(statuses(rows), [
    "done",
    "done",
    "next",
    "upcoming"
  ]);
  assert.equal(rows[2].instruction, "Turn left.");
  assert.equal(rows[2].icon, "arrow-left-top");
  assert.equal(rows[1].distance, "0.1 mi");
});

test("on the last step the arrival is next", () => {
  assert.deepEqual(
    statuses(directionRows(steps, [], 3, false)),
    ["done", "done", "done", "next"]
  );
});

test("after arriving every step is done", () => {
  assert.ok(
    directionRows(steps, [], 3, true).every(
      (row) => row.status === "done"
    )
  );
});

test("routes without steps list their instructions with no progress", () => {
  const rows = directionRows(
    [],
    ["Go north.", "Arrive."],
    0,
    false
  );
  assert.deepEqual(
    rows.map((row) => [
      row.instruction,
      row.status,
      row.distance
    ]),
    [
      ["Go north.", "upcoming", null],
      ["Arrive.", "upcoming", null]
    ]
  );
});

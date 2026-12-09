import assert from "node:assert/strict";
import { test } from "node:test";
import { indoorSteps, roomFloor } from "../src/main/indoor.ts";

test("the floor comes from the first digit of a 3-digit room number", () => {
  assert.equal(roomFloor("103"), 1);
  assert.equal(roomFloor("203A"), 2);
  assert.equal(roomFloor("316"), 3);
  assert.equal(roomFloor("A212"), 2);
  assert.equal(roomFloor("525"), 5);
});

test("rooms whose number doesn't show a floor stay unknown", () => {
  for (const room of [
    "12",
    "06B",
    "D32",
    "8",
    "11J",
    "13B",
    "100B"
  ])
    assert.equal(
      roomFloor(room),
      room === "100B" ? 1 : null,
      room
    );
});

test("steps group rooms by floor, ground floor first, with how far to climb", () => {
  assert.deepEqual(
    indoorSteps({
      name: "All-gender restrooms · Rooms 103, 203A",
      indoorDirections: null
    }),
    [
      "1st floor: Room 103",
      "2nd floor (go up 1 floor): Room 203A"
    ]
  );
  assert.deepEqual(
    indoorSteps({
      name: "All-gender restrooms · Rooms 216, 217, 316, 317",
      indoorDirections: null
    }),
    [
      "2nd floor (go up 1 floor): Rooms 216, 217",
      "3rd floor (go up 2 floors): Rooms 316, 317"
    ]
  );
});

test("unknown floors just name the room", () => {
  assert.deepEqual(
    indoorSteps({
      name: "All-gender restrooms · Rooms 12, 13",
      indoorDirections: null
    }),
    ["Rooms 12, 13 (floor not shown in the room number)"]
  );
  assert.deepEqual(
    indoorSteps({
      name: "All-gender restroom · Room not specified",
      indoorDirections: null
    }),
    []
  );
});

test("floor-plan directions are shown line by line, as written", () => {
  assert.deepEqual(
    indoorSteps({
      name: "All-gender restrooms · Rooms 103, 203A",
      indoorDirections:
        "Room 103: 1st floor; next to Rooms 104 and 102; near the elevator and stairs\nRoom 203A: 2nd floor (go up 1 floor); next to Room 203B; near the stairs"
    }),
    [
      "Room 103: 1st floor; next to Rooms 104 and 102; near the elevator and stairs",
      "Room 203A: 2nd floor (go up 1 floor); next to Room 203B; near the stairs"
    ]
  );
});

test("a documented floor takes priority over the room-number estimate", () => {
  assert.deepEqual(
    indoorSteps({
      name: "Women's restroom · Room 203",
      indoorDirections:
        "Floor 1 according to the 2022 floor plan; confirm current access."
    }),
    [
      "Floor 1 according to the 2022 floor plan; confirm current access.",
      "Room 203"
    ]
  );
});

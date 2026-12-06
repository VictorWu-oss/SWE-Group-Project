import assert from "node:assert/strict";
import { test } from "node:test";
import {
  routeUpdateFor,
  selectedBathroomFor
} from "../src/2d/placeCard.ts";

const bathrooms = [
  { id: "a", building: "A" },
  { id: "b", building: "B" }
];

test("the open card keeps its bathroom even when it no longer matches the filters", () => {
  assert.equal(selectedBathroomFor(bathrooms, "b")?.id, "b");
});

test("no card when nothing is selected or the bathroom no longer exists", () => {
  assert.equal(selectedBathroomFor(bathrooms, null), null);
  assert.equal(selectedBathroomFor(bathrooms, "gone"), null);
});

test("a route update from the open card is applied", () => {
  const route = {
    coordinates: [],
    distanceMeters: 1,
    durationSeconds: 1,
    instructions: []
  };
  assert.deepEqual(
    routeUpdateFor("a", { bathroomId: "a", route }),
    { apply: true, route }
  );
  assert.deepEqual(
    routeUpdateFor("a", { bathroomId: "a", route: null }),
    { apply: true, route: null }
  );
});

test("a late route update from a card that was closed or swapped is ignored", () => {
  const route = {
    coordinates: [],
    distanceMeters: 1,
    durationSeconds: 1,
    instructions: []
  };
  assert.deepEqual(
    routeUpdateFor("b", { bathroomId: "a", route }),
    { apply: false }
  );
  assert.deepEqual(
    routeUpdateFor(null, { bathroomId: "a", route }),
    { apply: false }
  );
});

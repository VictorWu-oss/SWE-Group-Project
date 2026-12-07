import assert from "node:assert/strict";
import { test } from "node:test";
import { exploreMapFraming } from "../src/2d/mapFraming.ts";

const base = {
  search: "",
  hasActiveFilters: false,
  viewKey: "k1",
  recenter: null
};

test("an idle map centers on the user as before", () => {
  assert.deepEqual(exploreMapFraming(base), {
    fitToPins: false,
    centerOnUser: false,
    recenter: 0
  });
});

test("typing a search fits the matching pins", () => {
  assert.equal(
    exploreMapFraming({ ...base, search: "bus" }).fitToPins,
    true
  );
});

test("a blank search does not count as searching", () => {
  assert.equal(
    exploreMapFraming({ ...base, search: "   " }).fitToPins,
    false
  );
});

test("turning on a filter fits the matching pins", () => {
  assert.equal(
    exploreMapFraming({ ...base, hasActiveFilters: true })
      .fitToPins,
    true
  );
});

test("center on me holds until the search, filters or selection change", () => {
  const pressed = { count: 3, viewKey: "k1" };
  assert.deepEqual(
    exploreMapFraming({
      ...base,
      search: "bus",
      recenter: pressed
    }),
    { fitToPins: true, centerOnUser: true, recenter: 3 }
  );
  assert.equal(
    exploreMapFraming({
      ...base,
      viewKey: "k2",
      search: "busi",
      recenter: pressed
    }).centerOnUser,
    false
  );
});

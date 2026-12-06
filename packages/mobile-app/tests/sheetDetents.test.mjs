import assert from "node:assert/strict";
import { test } from "node:test";
import {
  sheetDetentHeights,
  snapToDetent
} from "../src/2d/sheetDetents.ts";

test("detent heights scale with the window and keep a fixed small height", () => {
  assert.deepEqual(sheetDetentHeights(900), {
    small: 150,
    medium: 450,
    large: 810
  });
});

test("detent heights stay ordered and positive on very short windows", () => {
  for (const windowHeight of [400, 320, 200]) {
    const { small, medium, large } =
      sheetDetentHeights(windowHeight);
    assert.ok(small > 0, `small > 0 at ${windowHeight}`);
    assert.ok(
      small < medium,
      `small < medium at ${windowHeight}`
    );
    assert.ok(
      medium < large,
      `medium < large at ${windowHeight}`
    );
    assert.ok(
      large <= windowHeight,
      `large fits at ${windowHeight}`
    );
  }
});

test("a slow release snaps to the nearest detent", () => {
  const heights = sheetDetentHeights(900);
  assert.equal(snapToDetent(500, 0, heights), "medium");
  assert.equal(snapToDetent(760, 0.1, heights), "large");
  assert.equal(snapToDetent(200, -0.1, heights), "small");
});

test("a flick moves one detent in the flick direction", () => {
  const heights = sheetDetentHeights(900);
  assert.equal(snapToDetent(460, -1.2, heights), "large");
  assert.equal(snapToDetent(460, 1.2, heights), "small");
  assert.equal(snapToDetent(800, -1.2, heights), "large");
  assert.equal(snapToDetent(160, 1.2, heights), "small");
});

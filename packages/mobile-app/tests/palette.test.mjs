import assert from "node:assert/strict";
import { test } from "node:test";
import {
  darkColors,
  lightColors,
  paletteFor,
  parsePreference,
  resolveScheme
} from "../src/main/palette.ts";

test("System follows the device; Light and Dark override it", () => {
  assert.equal(resolveScheme("system", "dark"), "dark");
  assert.equal(resolveScheme("system", "light"), "light");
  assert.equal(resolveScheme("system", null), "light");
  assert.equal(resolveScheme("light", "dark"), "light");
  assert.equal(resolveScheme("dark", "light"), "dark");
});

test("a saved preference is read safely", () => {
  assert.equal(parsePreference("dark"), "dark");
  assert.equal(parsePreference("light"), "light");
  assert.equal(parsePreference("system"), "system");
  assert.equal(parsePreference(null), "system");
  assert.equal(parsePreference("purple"), "system");
});

test("both palettes define the same tokens, and dark is dark", () => {
  assert.deepEqual(
    Object.keys(darkColors).sort(),
    Object.keys(lightColors).sort()
  );
  assert.equal(paletteFor("dark"), darkColors);
  assert.equal(paletteFor("light"), lightColors);
  assert.equal(lightColors.card, "#FFFFFF");
  assert.equal(darkColors.groupedBackground, "#000000");
  assert.equal(darkColors.label, "#FFFFFF");
});

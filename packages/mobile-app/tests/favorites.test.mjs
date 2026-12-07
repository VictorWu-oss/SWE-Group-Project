import assert from "node:assert/strict";
import { test } from "node:test";
import { withFavoritesSection } from "../src/main/favorites.ts";

const item = (id) => ({ bathroom: { id } });
const sections = [
  {
    title: "Business Building (3)",
    data: [item("a"), item("b")]
  },
  { title: "Kennedy Library (35)", data: [item("k")] }
];

test("no favorites leaves the list as it was", () => {
  assert.deepEqual(
    withFavoritesSection(sections, new Set()),
    sections
  );
});

test("starred bathrooms move into a Favorites section at the top", () => {
  const result = withFavoritesSection(
    sections,
    new Set(["k", "b"])
  );
  assert.deepEqual(
    result.map((section) => [
      section.title,
      section.data.map((entry) => entry.bathroom.id)
    ]),
    [
      ["Favorites", ["b", "k"]],
      ["Business Building (3)", ["a"]]
    ]
  );
});

test("favorites hidden by search or filters do not appear", () => {
  const result = withFavoritesSection(
    sections,
    new Set(["zzz"])
  );
  assert.deepEqual(result, sections);
});

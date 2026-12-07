import assert from "node:assert/strict";
import { test } from "node:test";
import {
  availabilityLabel,
  issueLines,
  parseOpenIssues
} from "../src/main/issues.ts";
import { parseBathroom } from "../src/main/types.ts";

test("availability shows how many bathrooms the filters leave", () => {
  assert.equal(
    availabilityLabel(16, 16),
    "16/16 bathrooms available"
  );
  assert.equal(
    availabilityLabel(4, 16),
    "4/16 bathrooms available"
  );
  assert.equal(
    availabilityLabel(0, 16),
    "0/16 bathrooms available"
  );
  assert.equal(
    availabilityLabel(1, 1),
    "1/1 bathroom available"
  );
});

const issue = {
  id: 3,
  category: "supplies",
  description: "Out of paper towels.",
  status: "open",
  createdAt: "2026-12-06T18:00:00.000Z"
};

test("issue lines read as category then description", () => {
  assert.deepEqual(
    issueLines([
      issue,
      { ...issue, id: 4, category: "fixture", description: "" }
    ]),
    ["Supplies: Out of paper towels.", "Broken fixture"]
  );
});

test("parseOpenIssues keeps valid issues and drops malformed ones", () => {
  assert.deepEqual(parseOpenIssues(undefined), []);
  assert.deepEqual(parseOpenIssues("nope"), []);
  assert.deepEqual(
    parseOpenIssues([issue, { id: "x" }, null]),
    [issue]
  );
});

test("bathrooms carry their open issues (none from older APIs)", () => {
  const base = {
    id: "b",
    name: "Room 1",
    building: "Hall (1)"
  };
  assert.deepEqual(parseBathroom(base).openIssues, []);
  assert.deepEqual(
    parseBathroom({ ...base, openIssues: [issue] }).openIssues,
    [issue]
  );
});

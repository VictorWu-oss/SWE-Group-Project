import assert from "node:assert/strict";
import { test } from "node:test";
import { resolveApiUrl } from "../src/main/apiUrl.ts";

test("web uses the configured API URL so a hosted site reaches the hosted API", () => {
  assert.equal(
    resolveApiUrl(
      "web",
      "https://toilettracker.onrender.com/api"
    ),
    "https://toilettracker.onrender.com/api"
  );
});

test("native uses the configured API URL and trims a trailing slash", () => {
  assert.equal(
    resolveApiUrl("ios", "http://192.168.1.25:3000/api/"),
    "http://192.168.1.25:3000/api"
  );
});

test("falls back to the local API when no URL is configured", () => {
  assert.equal(
    resolveApiUrl("web", undefined),
    "http://localhost:3000/api"
  );
  assert.equal(
    resolveApiUrl("android", ""),
    "http://localhost:3000/api"
  );
});

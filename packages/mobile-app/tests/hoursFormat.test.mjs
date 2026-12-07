import assert from "node:assert/strict";
import { test } from "node:test";
import { formatHoursInterval } from "../src/main/hoursFormat.ts";

test("hours read like a sign, not a timetable", () => {
  assert.equal(
    formatHoursInterval("00:00", "23:59"),
    "Open 24 hours"
  );
  assert.equal(
    formatHoursInterval("06:00", "00:00"),
    "6 AM – midnight"
  );
  assert.equal(
    formatHoursInterval("08:00", "22:00"),
    "8 AM – 10 PM"
  );
  assert.equal(
    formatHoursInterval("12:00", "20:30"),
    "noon – 8:30 PM"
  );
  assert.equal(
    formatHoursInterval("20:00", "02:00"),
    "8 PM – 2 AM (next day)"
  );
});

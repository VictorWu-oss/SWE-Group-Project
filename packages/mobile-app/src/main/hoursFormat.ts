// Turns stored "HH:MM" opening hours into what a sign on the door would say.
// Pure so it can be unit tested in Node.
function clock(value: string) {
  const [hour, minute] = value.split(":").map(Number);
  if (hour === 0 && minute === 0) return "midnight";
  if (hour === 12 && minute === 0) return "noon";
  const suffix = hour < 12 ? "AM" : "PM";
  const display = hour % 12 || 12;
  return minute
    ? `${display}:${String(minute).padStart(2, "0")} ${suffix}`
    : `${display} ${suffix}`;
}

export function formatHoursInterval(
  open: string,
  close: string
) {
  if (open === "00:00" && close === "23:59")
    return "Open 24 hours";
  // Closing at midnight is the end of the same day, not "next day".
  const nextDay = close < open && close !== "00:00";
  return `${clock(open)} – ${clock(close)}${nextDay ? " (next day)" : ""}`;
}

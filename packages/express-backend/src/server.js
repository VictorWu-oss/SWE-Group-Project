const {
  openDatabaseFromEnv,
  seedBathrooms,
  selectDatabaseTarget
} = require("./db/database");
const { createApiApp } = require("./app");
const {
  removeDemoReviews,
  seedDemoReviews
} = require("./db/demoReviews");

const target = selectDatabaseTarget(process.env);
console.log(
  target.kind === "turso"
    ? "Database: Turso (hosted)"
    : `Database: local SQLite file ${target.path}`
);
const database = openDatabaseFromEnv(process.env);
seedBathrooms(database);
// Demo reviews are on unless DEMO_REVIEWS=off, which deletes them.
if (process.env.DEMO_REVIEWS === "off") {
  const removed = removeDemoReviews(database);
  if (removed) console.log(`Removed ${removed} demo reviews.`);
} else {
  const added = seedDemoReviews(database);
  if (added) console.log(`Added ${added} demo reviews.`);
}
const app = createApiApp(database);

const port = Number(process.env.PORT || 3000);
app.listen(port, "0.0.0.0", (error) => {
  if (error) {
    if (error.code === "EADDRINUSE") {
      console.error(
        `Port ${port} is already in use. The API may already be running in another terminal.` +
          " Stop it with Ctrl+C, or set PORT in packages/express-backend/.env."
      );
    } else {
      console.error(
        "ToiletTracker API failed to start:",
        error
      );
    }
    process.exitCode = 1;
    return;
  }
  console.log(
    `ToiletTracker API listening on http://0.0.0.0:${port}`
  );
});

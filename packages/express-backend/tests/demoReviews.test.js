const assert = require("node:assert/strict");
const test = require("node:test");
const {
  createDatabase,
  seedBathrooms
} = require("../src/db/database");
const {
  buildDemoReviews,
  removeDemoReviews,
  seedDemoReviews
} = require("../src/db/demoReviews");
const {
  getBathroomSummary,
  listReviews,
  submitReview
} = require("../src/services/reviewService");
const seed = require("../data/bathrooms.seed.json");

function seededDatabase() {
  const database = createDatabase(":memory:");
  seedBathrooms(database);
  return database;
}

const countFor = (database, id) =>
  Number(
    database
      .prepare(
        "SELECT COUNT(*) AS n FROM reviews WHERE bathroom_id = ? AND demo = 1"
      )
      .get(id).n
  );

test("every bathroom gets demo reviews; Rec Center and Kennedy Library get more", () => {
  const database = seededDatabase();
  try {
    const added = seedDemoReviews(database);
    assert.equal(added, buildDemoReviews().length);
    for (const bathroom of seed) {
      const count = countFor(database, bathroom.id);
      if (
        bathroom.building === "Recreation Center Building (43)"
      )
        assert.ok(
          count >= 4 && count <= 5,
          `${bathroom.id}: ${count}`
        );
      else if (
        bathroom.building === "Robert E. Kennedy Library (35)"
      )
        assert.ok(
          count >= 4 && count <= 5,
          `${bathroom.id}: ${count}`
        );
      else
        assert.ok(
          count >= 1 && count <= 2,
          `${bathroom.id}: ${count}`
        );
    }
  } finally {
    database.close();
  }
});

test("demo reviews are valid, fixed, and seeding twice adds nothing", () => {
  const first = buildDemoReviews();
  assert.deepEqual(buildDemoReviews(), first);
  for (const review of first) {
    assert.ok(
      review.cleanliness >= 1 && review.cleanliness <= 5
    );
    assert.ok(
      ["Low", "Medium", "High"].includes(review.busyness)
    );
    assert.ok(review.createdAt.startsWith("2026-"));
  }
  const database = seededDatabase();
  try {
    seedDemoReviews(database);
    assert.equal(seedDemoReviews(database), 0);
  } finally {
    database.close();
  }
});

test("demo reviews count toward ratings and are flagged in the review list", () => {
  const database = seededDatabase();
  try {
    const id = seed[0].id;
    seedDemoReviews(database);
    const summary = getBathroomSummary(database, id, "");
    assert.equal(summary.reviewCount, countFor(database, id));
    assert.ok(summary.averageCleanliness >= 1);
    submitReview(database, {
      bathroomId: id,
      installationId: "installation-12345678",
      cleanliness: 5,
      busyness: "Low"
    });
    const reviews = listReviews(database, id);
    assert.equal(
      reviews.filter((r) => r.demo).length,
      countFor(database, id)
    );
    assert.equal(reviews.filter((r) => !r.demo).length, 1);
    assert.ok(reviews.every((r) => r.username === null));
  } finally {
    database.close();
  }
});

test("removing demo reviews keeps real ones", () => {
  const database = seededDatabase();
  try {
    seedDemoReviews(database);
    submitReview(database, {
      bathroomId: seed[0].id,
      installationId: "installation-12345678",
      cleanliness: 4,
      busyness: "Medium"
    });
    assert.equal(
      removeDemoReviews(database),
      buildDemoReviews().length
    );
    const left = database
      .prepare("SELECT COUNT(*) AS n FROM reviews")
      .get().n;
    assert.equal(Number(left), 1);
  } finally {
    database.close();
  }
});

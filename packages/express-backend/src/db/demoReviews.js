// Demo reviews so the app has ratings to show before real users arrive.
// Every review is flagged demo = 1 and the app labels it "Demo review".
// The set is fixed (same reviews on every start), so seeding is idempotent.
// Set DEMO_REVIEWS=off to delete them all on the next start.
const defaultSeed = require("../../data/bathrooms.seed.json");

// Buildings that get many more reviews than the rest.
const BUSY_BUILDINGS = {
  "Recreation Center Building (43)": { min: 4, max: 5 },
  "Robert E. Kennedy Library (35)": { min: 4, max: 5 }
};
const NORMAL = { min: 1, max: 2 };

// Fall quarter 2026: reviews fall between these days.
const FIRST_DAY = Date.UTC(2026, 8, 22);
const LAST_DAY = Date.UTC(2026, 11, 7);

const comments = {
  good: [
    "Clean and well stocked.",
    "Spotless when I went in.",
    "Soap and paper towels were full.",
    "Quiet and clean, one of the better ones on campus.",
    "No line and everything worked.",
    "Smelled fine and the floor was dry."
  ],
  okay: [
    "Fine for a quick stop.",
    "A little messy but usable.",
    "Paper towels were running low.",
    "One sink was out of order.",
    "Okay overall, could use a mop.",
    "Decent, nothing special."
  ],
  bad: [
    "Out of soap.",
    "Trash was overflowing.",
    "Floor was wet and there was no toilet paper in one stall.",
    "Needs cleaning badly.",
    "Hand dryer was broken and no paper towels."
  ],
  "Recreation Center Building (43)": [
    "Busy right after the evening classes let out.",
    "Crowded at peak gym hours, quieter in the morning.",
    "Showers nearby made the floor a bit wet.",
    "Good spot between workouts.",
    "Line around 5 pm, empty by 8."
  ],
  "Robert E. Kennedy Library (35)": [
    "Packed during finals week.",
    "Gets busy between classes, fine late at night.",
    "Usually clean, but slows down at midterms.",
    "Closest one to the study rooms.",
    "Had to wait a few minutes around noon."
  ]
};

// Small deterministic random number generator (mulberry32) seeded from text.
function generator(text) {
  let seed = 0;
  for (const character of text)
    seed = (Math.imul(seed, 31) + character.charCodeAt(0)) | 0;
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let value = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    value ^=
      value + Math.imul(value ^ (value >>> 7), 61 | value);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function between(random, min, max) {
  return min + Math.floor(random() * (max - min + 1));
}

function pick(random, list) {
  return list[Math.floor(random() * list.length)];
}

// Returns the fixed list of demo reviews for the given bathrooms.
function buildDemoReviews(bathrooms = defaultSeed) {
  const reviews = [];
  for (const bathroom of bathrooms) {
    const random = generator(bathroom.id);
    const range = BUSY_BUILDINGS[bathroom.building] ?? NORMAL;
    const count = between(random, range.min, range.max);
    // Each restroom has its own typical quality (about 2.5 to 4.5 stars).
    const quality = 2.5 + random() * 2;
    const busyBuilding = Boolean(
      BUSY_BUILDINGS[bathroom.building]
    );
    const span = (LAST_DAY - FIRST_DAY) / 86400000;
    const usedDays = new Set();
    for (let index = 0; index < count; index += 1) {
      let day = between(random, 0, span);
      while (usedDays.has(day)) day = (day + 1) % (span + 1);
      usedDays.add(day);
      const cleanliness = Math.min(
        5,
        Math.max(
          1,
          Math.round(quality + (random() - 0.5) * 2.4)
        )
      );
      const busynessRoll = random();
      const busyness = busyBuilding
        ? busynessRoll < 0.5
          ? "High"
          : busynessRoll < 0.85
            ? "Medium"
            : "Low"
        : busynessRoll < 0.2
          ? "High"
          : busynessRoll < 0.6
            ? "Medium"
            : "Low";
      let comment = null;
      if (random() < 0.6) {
        const local = comments[bathroom.building];
        comment =
          local && random() < 0.5
            ? pick(random, local)
            : pick(
                random,
                cleanliness >= 4
                  ? comments.good
                  : cleanliness === 3
                    ? comments.okay
                    : comments.bad
              );
      }
      const date = new Date(FIRST_DAY + day * 86400000);
      // Local daytime (8 am to 9 pm Pacific is 15:00 to 04:00 UTC).
      date.setUTCHours(15 + between(random, 0, 13));
      date.setUTCMinutes(between(random, 0, 59));
      reviews.push({
        bathroomId: bathroom.id,
        installationId: `demo-review-${String(index).padStart(2, "0")}`,
        reviewDay: new Date(FIRST_DAY + day * 86400000)
          .toISOString()
          .slice(0, 10),
        cleanliness,
        busyness,
        comment,
        createdAt: date.toISOString()
      });
    }
  }
  return reviews;
}

function seedDemoReviews(database, bathrooms = defaultSeed) {
  const known = new Set(
    database
      .prepare("SELECT id FROM bathrooms")
      .all()
      .map((row) => row.id)
  );
  const insert = database.prepare(
    `INSERT OR IGNORE INTO reviews
      (bathroom_id, installation_id, review_day, cleanliness, busyness,
       created_at, author_username, anonymous, comment, demo)
     VALUES (?, ?, ?, ?, ?, ?, NULL, 0, ?, 1)`
  );
  let added = 0;
  for (const review of buildDemoReviews(bathrooms)) {
    if (!known.has(review.bathroomId)) continue;
    const result = insert.run(
      review.bathroomId,
      review.installationId,
      review.reviewDay,
      review.cleanliness,
      review.busyness,
      review.createdAt,
      review.comment
    );
    added += Number(result.changes ?? 0);
  }
  return added;
}

function removeDemoReviews(database) {
  const result = database
    .prepare("DELETE FROM reviews WHERE demo = 1")
    .run();
  return Number(result.changes ?? 0);
}

module.exports = {
  buildDemoReviews,
  removeDemoReviews,
  seedDemoReviews
};

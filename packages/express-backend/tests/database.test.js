const assert = require("node:assert/strict");
const test = require("node:test");
const path = require("node:path");
const {
  buildingHoursInfo
} = require("../src/services/buildingHours");
const {
  createDatabase,
  isUniqueConstraintError,
  seedBathrooms,
  selectDatabaseTarget
} = require("../src/db/database");

const defaultPath = path.join(
  __dirname,
  "../data/toilet-tracker.sqlite"
);

test("bathroom seed entries share the same field format", () => {
  const entries = require("../data/bathrooms.seed.json");
  const fields = Object.keys(entries[0]);
  for (const entry of entries) {
    assert.deepEqual(Object.keys(entry), fields, entry.id);
  }
});

test("building hours distinguish general guidance, published schedules, and unknown venues", () => {
  assert.match(
    buildingHoursInfo("Engineering IV Building (192)"),
    /does not confirm/
  );
  assert.match(
    buildingHoursInfo("Recreation Center Building (43)"),
    /Saturday–Sunday 8 a.m.–10 p.m./
  );
  assert.match(
    buildingHoursInfo("University Union Building (65)"),
    /special hours/i
  );
  assert.match(
    buildingHoursInfo("Alex G. Spanos Stadium (61)"),
    /unconfirmed/
  );
  assert.match(
    buildingHoursInfo("University Police Building (36)"),
    /8 a.m.–5 p.m./
  );
  assert.equal(buildingHoursInfo("Unlisted building"), null);
  for (const entry of require("../data/bathrooms.seed.json")) {
    assert.ok(buildingHoursInfo(entry.building), entry.id);
  }
});

test("selectDatabaseTarget uses the default local file with no env vars", () => {
  assert.deepEqual(selectDatabaseTarget({}), {
    kind: "file",
    path: defaultPath
  });
});

test("selectDatabaseTarget honors DATABASE_PATH", () => {
  assert.deepEqual(
    selectDatabaseTarget({ DATABASE_PATH: "x.db" }),
    {
      kind: "file",
      path: "x.db"
    }
  );
});

test("selectDatabaseTarget picks Turso when its URL and token are set", () => {
  assert.deepEqual(
    selectDatabaseTarget({
      TURSO_DATABASE_URL: "libsql://example.turso.io",
      TURSO_AUTH_TOKEN: "token",
      DATABASE_PATH: "ignored.db"
    }),
    {
      kind: "turso",
      url: "libsql://example.turso.io",
      authToken: "token"
    }
  );
});

test("selectDatabaseTarget refuses a Turso URL without a token", () => {
  assert.throws(
    () =>
      selectDatabaseTarget({
        TURSO_DATABASE_URL: "libsql://example.turso.io"
      }),
    /TURSO_AUTH_TOKEN/
  );
});

test("libsql driver rows carry no driver metadata", () => {
  const database = createDatabase(":memory:", {
    driver: "libsql"
  });
  assert.equal(database.driver, "libsql");
  seedBathrooms(database, [
    { id: "b1", name: "Room 1", building: "Library" }
  ]);
  const row = database
    .prepare("SELECT id, name FROM bathrooms WHERE id = ?")
    .get("b1");
  assert.deepEqual(Object.keys(row).sort(), ["id", "name"]);
  const rows = database
    .prepare("SELECT id FROM bathrooms")
    .all();
  assert.deepEqual(
    rows.map((r) => Object.keys(r)),
    [["id"]]
  );
});

for (const driver of ["node", "libsql"]) {
  test(`isUniqueConstraintError recognizes ${driver} duplicates`, () => {
    const database = createDatabase(":memory:", { driver });
    assert.equal(database.driver, driver);
    const insert = database.prepare(
      "INSERT INTO users (username, password_hash, created_at) VALUES (?, ?, ?)"
    );
    insert.run("dup", "hash", "2026-12-06");
    let caught;
    try {
      insert.run("dup", "hash", "2026-12-06");
    } catch (error) {
      caught = error;
    }
    assert.ok(caught, "expected a duplicate insert to throw");
    assert.equal(isUniqueConstraintError(caught), true);
  });

  test(`isUniqueConstraintError ignores other ${driver} errors`, () => {
    const database = createDatabase(":memory:", { driver });
    let caught;
    try {
      database.prepare("SELECT * FROM no_such_table").all();
    } catch (error) {
      caught = error;
    }
    assert.ok(caught);
    assert.equal(isUniqueConstraintError(caught), false);
  });
}

test("seed fills a missing restroom type on verified bathrooms", () => {
  const database = createDatabase(":memory:");
  const verified = {
    id: "v1",
    name: "Rooms 1, 2, 3",
    building: "Hall (1)",
    directoryVerified: true
  };
  seedBathrooms(database, [verified]);
  seedBathrooms(database, [
    {
      ...verified,
      name: "Rooms 1, 2",
      restroomType: "multi-stall"
    }
  ]);
  const row = database
    .prepare(
      "SELECT name, restroom_type FROM bathrooms WHERE id = ?"
    )
    .get("v1");
  assert.deepEqual(
    { ...row },
    { name: "Rooms 1, 2", restroom_type: "multi-stall" }
  );
});

test("seed never overwrites a restroom type that is already set", () => {
  const database = createDatabase(":memory:");
  const verified = {
    id: "v1",
    name: "Room 1",
    building: "Hall (1)",
    directoryVerified: true,
    restroomType: "single-stall"
  };
  seedBathrooms(database, [verified]);
  seedBathrooms(database, [
    {
      ...verified,
      name: "Renamed",
      restroomType: "multi-stall"
    }
  ]);
  const row = database
    .prepare(
      "SELECT name, restroom_type FROM bathrooms WHERE id = ?"
    )
    .get("v1");
  assert.deepEqual(
    { ...row },
    { name: "Room 1", restroom_type: "single-stall" }
  );
});

test("verified seed entries have a valid restroom type when known", () => {
  const seed = require("../data/bathrooms.seed.json");
  const untyped = seed
    .filter(
      (bathroom) =>
        bathroom.directoryVerified &&
        !bathroom.restroomType &&
        !/lactation spaces|menstrual products list/.test(
          bathroom.verificationSource || ""
        )
    )
    .map((bathroom) => bathroom.id);
  assert.deepEqual(untyped.sort(), [
    "cal-poly-inyo",
    "cal-poly-kennedy-library"
  ]);
  for (const bathroom of seed) {
    if (bathroom.restroomType)
      assert.ok(
        ["single-stall", "multi-stall"].includes(
          bathroom.restroomType
        )
      );
  }
});

const LA = "America/Los_Angeles";
// Lactation lounges and menstrual-product locations come from separate Cal Poly
// lists with their own hours and no stall types.
const fromSupplyLists = (bathroom) =>
  /lactation spaces|menstrual products list/.test(
    bathroom.verificationSource || ""
  );
const weekdays = (open, close) => [{ open, close }];

test("seed fills missing hours on verified bathrooms but keeps edited ones", () => {
  const database = createDatabase(":memory:");
  const hours = {
    sun: weekdays("08:00", "22:00"),
    mon: weekdays("06:00", "00:00"),
    tue: weekdays("06:00", "00:00"),
    wed: weekdays("06:00", "00:00"),
    thu: weekdays("06:00", "00:00"),
    fri: weekdays("06:00", "00:00"),
    sat: weekdays("08:00", "22:00")
  };
  const base = {
    id: "v1",
    name: "Room 1",
    building: "Hall (1)",
    directoryVerified: true,
    restroomType: "multi-stall"
  };
  seedBathrooms(database, [base]);
  seedBathrooms(database, [
    {
      ...base,
      hours,
      timezone: LA,
      indoorDirections: "Level 1."
    }
  ]);
  const read = () =>
    database
      .prepare(
        "SELECT hours_json, timezone, indoor_directions FROM bathrooms WHERE id = 'v1'"
      )
      .get();
  assert.deepEqual(JSON.parse(read().hours_json), hours);
  assert.equal(read().timezone, LA);
  assert.equal(read().indoor_directions, "Level 1.");

  database
    .prepare(
      "UPDATE bathrooms SET hours_json = '{\"edited\":true}' WHERE id = 'v1'"
    )
    .run();
  seedBathrooms(database, [{ ...base, hours, timezone: LA }]);
  assert.equal(read().hours_json, '{"edited":true}');
});

test("seed adds Kennedy Library and 1901 Marketplace with valid hours", () => {
  const { validateHours } = require("../src/services/hours");
  const seed = require("../data/bathrooms.seed.json");
  const byBuilding = (text) =>
    seed.find((bathroom) => bathroom.building.includes(text));
  const kennedy = byBuilding("Kennedy Library (35)");
  assert.ok(kennedy);
  assert.match(kennedy.name, /125, 127, 222/);
  assert.equal(
    byBuilding("1901 Marketplace (19)").restroomType,
    "single-stall"
  );
  const published = [
    "Recreation Center Building (43)",
    "Robert E. Kennedy Library (35)",
    "University Union Building (65)"
  ];
  const sevenToTen = [{ open: "07:00", close: "22:00" }];
  const eightToEight = [{ open: "08:00", close: "20:00" }];
  for (const bathroom of seed) {
    assert.ok(bathroom.hours, `${bathroom.id} has hours`);
    // Additions without researched hours use the team default, 8 AM – 8 PM daily.
    if (!bathroom.directoryVerified) {
      assert.equal(bathroom.timezone, "America/Los_Angeles");
      for (const day of Object.values(bathroom.hours))
        assert.deepEqual(day, eightToEight, bathroom.id);
      continue;
    }
    assert.equal(bathroom.timezone, "America/Los_Angeles");
    assert.doesNotThrow(() =>
      validateHours(bathroom.hours, bathroom.timezone)
    );
    // Everything without published hours defaults to 7 AM – 10 PM daily.
    if (
      !published.includes(bathroom.building) &&
      !fromSupplyLists(bathroom)
    )
      for (const day of Object.values(bathroom.hours))
        assert.deepEqual(day, sevenToTen);
  }
  assert.deepEqual(
    byBuilding("Recreation Center Building (43)").hours.sat,
    [{ open: "08:00", close: "22:00" }]
  );
});

test("seed fills a missing building note even when hours are already set", () => {
  const database = createDatabase(":memory:");
  const hours = {
    sun: [{ open: "07:00", close: "22:00" }],
    mon: [{ open: "07:00", close: "22:00" }],
    tue: [{ open: "07:00", close: "22:00" }],
    wed: [{ open: "07:00", close: "22:00" }],
    thu: [{ open: "07:00", close: "22:00" }],
    fri: [{ open: "07:00", close: "22:00" }],
    sat: [{ open: "07:00", close: "22:00" }]
  };
  const base = {
    id: "f1",
    name: "Rooms 101, 102",
    building: "Facilities Building (70)",
    directoryVerified: true,
    restroomType: "single-stall",
    hours,
    timezone: "America/Los_Angeles"
  };
  seedBathrooms(database, [base]);
  seedBathrooms(database, [
    { ...base, indoorDirections: "2nd floor, end of hall." }
  ]);
  const note = () =>
    database
      .prepare(
        "SELECT indoor_directions FROM bathrooms WHERE id = 'f1'"
      )
      .get().indoor_directions;
  assert.equal(note(), "2nd floor, end of hall.");
  database
    .prepare(
      "UPDATE bathrooms SET indoor_directions = 'Edited.' WHERE id = 'f1'"
    )
    .run();
  seedBathrooms(database, [
    { ...base, indoorDirections: "2nd floor, end of hall." }
  ]);
  assert.equal(note(), "Edited.");
});

test("Facilities Building carries Cal Poly's location note", () => {
  const seed = require("../data/bathrooms.seed.json");
  const facilities = seed.find(
    (bathroom) => bathroom.id === "cal-poly-facilities-101-102"
  );
  assert.match(
    facilities.indoorDirections,
    /2nd floor, end of hall/
  );
});

test("seed replaces a note only when it is still the old seeded text", () => {
  const database = createDatabase(":memory:");
  const base = {
    id: "k1",
    name: "Rooms 125",
    building: "Library (35)",
    directoryVerified: true,
    restroomType: "multi-stall",
    indoorDirections: "Old hours note."
  };
  seedBathrooms(database, [base]);
  const update = {
    ...base,
    indoorDirections: "Room 125: 1st floor\nOld hours note.",
    previousIndoorDirections: ["Old hours note."]
  };
  seedBathrooms(database, [update]);
  const note = () =>
    database
      .prepare(
        "SELECT indoor_directions FROM bathrooms WHERE id = 'k1'"
      )
      .get().indoor_directions;
  assert.equal(note(), "Room 125: 1st floor\nOld hours note.");

  database
    .prepare(
      "UPDATE bathrooms SET indoor_directions = 'Edited.' WHERE id = 'k1'"
    )
    .run();
  seedBathrooms(database, [update]);
  assert.equal(note(), "Edited.");
});

test("verified seeded bathrooms with rooms have floor-plan directions", () => {
  const seed = require("../data/bathrooms.seed.json");
  const admin = seed.find(
    (bathroom) =>
      bathroom.id === "cal-poly-administration-103-203a"
  );
  assert.equal(
    admin.indoorDirections.split("\n")[0],
    "Room 103: 1st floor; next to Rooms 104 and 102; near the elevator and stairs"
  );
  const missing = seed
    .filter(
      (bathroom) =>
        bathroom.directoryVerified &&
        !/not specified/.test(bathroom.name) &&
        !bathroom.indoorDirections
    )
    .map((bathroom) => bathroom.id);
  // Cal Poly publishes no floor plans for these two buildings (4A, 20A).
  assert.deepEqual(missing, [
    "cal-poly-aero-hangar-102",
    "cal-poly-cee-209"
  ]);
});

test("researched floor notes are stored with the 8 AM – 8 PM default hours", () => {
  const seed = require("../data/bathrooms.seed.json");
  const ids = [
    "cal-poly-engineering-west-201",
    "cal-poly-english-203"
  ];
  const entries = ids.map((id) =>
    seed.find((item) => item.id === id)
  );
  assert.ok(entries.every(Boolean));
  assert.match(entries[0].indoorDirections, /^Floor 3 /);
  assert.match(entries[1].indoorDirections, /^Floor 1 /);
  assert.ok(entries.every((item) => item.floorPlanSource));
  const database = createDatabase(":memory:");
  seedBathrooms(database, entries);
  const rows = database
    .prepare(
      "SELECT id, indoor_directions, hours_json, directory_verified FROM bathrooms ORDER BY id"
    )
    .all();
  assert.equal(rows.length, 2);
  for (const row of rows) {
    assert.ok(row.indoor_directions);
    assert.equal(
      JSON.parse(row.hours_json).mon[0].open +
        "–" +
        JSON.parse(row.hours_json).mon[0].close,
      "08:00–20:00"
    );
    assert.equal(row.directory_verified, 0);
  }
  database.close();
});

test("seed fills unknown amenities but never overwrites reported ones", () => {
  const database = createDatabase(":memory:");
  const base = {
    id: "a1",
    name: "Room 1",
    building: "Hall (1)",
    directoryVerified: true,
    restroomType: "multi-stall"
  };
  seedBathrooms(database, [base]);
  const amenities = () =>
    JSON.parse(
      database
        .prepare(
          "SELECT amenities_json FROM bathrooms WHERE id = 'a1'"
        )
        .get().amenities_json
    );
  seedBathrooms(database, [
    { ...base, amenities: { menstrualProducts: true } }
  ]);
  assert.deepEqual(amenities(), {
    babyChanging: null,
    menstrualProducts: true,
    hooks: null,
    shelves: null
  });

  // Someone reports hooks = false and products = false; the seed keeps both.
  database
    .prepare(
      `UPDATE bathrooms SET amenities_json = '{"babyChanging":null,"menstrualProducts":false,"hooks":false,"shelves":null}' WHERE id = 'a1'`
    )
    .run();
  seedBathrooms(database, [
    {
      ...base,
      amenities: { menstrualProducts: true, babyChanging: true }
    }
  ]);
  assert.deepEqual(amenities(), {
    babyChanging: true,
    menstrualProducts: false,
    hooks: false,
    shelves: null
  });
});

test("seed has Cal Poly's lactation lounges and free menstrual product locations", () => {
  const { validateHours } = require("../src/services/hours");
  const seed = require("../data/bathrooms.seed.json");
  const byId = (id) =>
    seed.find((bathroom) => bathroom.id === id);

  const lounges = seed.filter((bathroom) =>
    bathroom.name.startsWith("Lactation lounge")
  );
  assert.equal(lounges.length, 10);
  for (const lounge of lounges) {
    assert.equal(
      lounge.amenities.babyChanging,
      true,
      lounge.id
    );
    assert.doesNotThrow(() =>
      validateHours(lounge.hours, lounge.timezone)
    );
    assert.ok(lounge.indoorDirections, lounge.id);
  }
  const union = byId(
    "cal-poly-lactation-university-union-211b"
  );
  assert.deepEqual(union.hours.fri, [
    { open: "06:00", close: "01:00" }
  ]);
  assert.deepEqual(union.hours.sun, [
    { open: "12:00", close: "00:00" }
  ]);
  assert.deepEqual(
    byId("cal-poly-lactation-kennedy-126").hours.sat,
    []
  );

  for (const id of [
    "cal-poly-crandall-106",
    "cal-poly-facilities-101-102",
    "cal-poly-aliso-31-32",
    "cal-poly-inyo",
    "cal-poly-university-union-115",
    "cal-poly-food-pantry-health-center-10"
  ])
    assert.equal(
      byId(id).amenities.menstrualProducts,
      true,
      id
    );

  const halls = seed.filter((bathroom) =>
    bathroom.name.startsWith("Students only")
  );
  assert.equal(halls.length, 12);
  for (const hall of halls) {
    assert.equal(
      hall.amenities.menstrualProducts,
      true,
      hall.id
    );
    assert.match(hall.indoorDirections, /residents/i);
  }
});

test("seed fills unknown accessibility but never overwrites reported values", () => {
  const database = createDatabase(":memory:");
  const base = {
    id: "w1",
    name: "Room 1",
    building: "Hall (1)",
    directoryVerified: true,
    restroomType: "multi-stall"
  };
  seedBathrooms(database, [base]);
  const read = () =>
    JSON.parse(
      database
        .prepare(
          "SELECT accessibility_json FROM bathrooms WHERE id = 'w1'"
        )
        .get().accessibility_json
    );
  seedBathrooms(database, [
    { ...base, accessibility: { wheelchairAccessible: true } }
  ]);
  assert.deepEqual(read(), {
    wheelchairAccessible: true,
    grabBars: null,
    accessibleSink: null,
    stepFreeRoute: null
  });
  database
    .prepare(
      `UPDATE bathrooms SET accessibility_json = '{"wheelchairAccessible":false,"grabBars":null,"accessibleSink":null,"stepFreeRoute":null}' WHERE id = 'w1'`
    )
    .run();
  seedBathrooms(database, [
    { ...base, accessibility: { wheelchairAccessible: true } }
  ]);
  assert.equal(read().wheelchairAccessible, false);
});

test("wheelchair access comes from Cal Poly's restroom map where it says so", () => {
  const seed = require("../data/bathrooms.seed.json");
  const wheelchair = (id) =>
    seed.find((bathroom) => bathroom.id === id).accessibility
      ?.wheelchairAccessible;
  assert.equal(wheelchair("cal-poly-crandall-106"), true);
  assert.equal(
    wheelchair("cal-poly-engineering-iv-216-217-316-317"),
    true
  );
  assert.equal(
    wheelchair("cal-poly-health-center-174-175-185-186"),
    false
  );
  assert.equal(
    wheelchair("cal-poly-natatorium-13b-100b"),
    false
  );
  assert.equal(
    wheelchair("cal-poly-administration-103-203a"),
    undefined
  );
  const known = seed.filter(
    (bathroom) =>
      bathroom.accessibility &&
      typeof bathroom.accessibility.wheelchairAccessible ===
        "boolean"
  );
  assert.equal(known.length, 16);
});

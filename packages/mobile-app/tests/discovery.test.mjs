import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  distanceBetween,
  filterAndSortBathrooms,
  formatDistance
} from "../src/main/discovery.ts";
import { parseBathroom } from "../src/main/types.ts";

const bathroomFixtures = [
  {
    id: "far",
    name: "West Bathroom",
    building: "Union",
    latitude: 35.31,
    longitude: -120.66,
    demo: true,
    averageCleanliness: null,
    reviewCount: 0,
    busyness: null,
    busynessReportedAt: null,
    busynessStatus: "unknown",
    reviewedToday: false,
    restroomType: null,
    amenities: null,
    accessibility: null,
    hours: null,
    timezone: null,
    openStatus: "unknown",
    indoorDirections: null,
    featureReports: {},
    directoryVerified: false,
    verificationSource: null,
    verifiedAt: null,
    verifiedBy: null
  },
  {
    id: "near",
    name: "East Bathroom",
    building: "Library",
    latitude: 35.3,
    longitude: -120.66,
    demo: false,
    averageCleanliness: 4.5,
    reviewCount: 2,
    busyness: "Low",
    busynessReportedAt: "2026-10-01T10:00:00.000Z",
    busynessStatus: "current",
    reviewedToday: false,
    restroomType: "single-stall",
    amenities: {
      babyChanging: true,
      menstrualProducts: true,
      hooks: true,
      shelves: true
    },
    accessibility: {
      wheelchairAccessible: true,
      grabBars: true,
      accessibleSink: true,
      stepFreeRoute: true
    },
    hours: null,
    timezone: null,
    openStatus: "unknown",
    indoorDirections: null,
    featureReports: {},
    directoryVerified: true,
    verificationSource: "Campus facilities",
    verifiedAt: "2026-10-01T10:00:00.000Z",
    verifiedBy: "Facilities contact"
  }
];

test("haversine distance returns kilometers and is zero for matching points", () => {
  assert.equal(
    distanceBetween(
      { latitude: 35.3, longitude: -120.66 },
      { latitude: 35.3, longitude: -120.66 }
    ),
    0
  );
  assert.ok(
    distanceBetween(
      { latitude: 0, longitude: 0 },
      { latitude: 1, longitude: 0 }
    ) > 111 &&
      distanceBetween(
        { latitude: 0, longitude: 0 },
        { latitude: 1, longitude: 0 }
      ) < 112
  );
});

test("search matches bathroom names and buildings and removes nonmatches", () => {
  assert.deepEqual(
    filterAndSortBathrooms(
      bathroomFixtures,
      "LIBRARY",
      null
    ).map(({ bathroom }) => bathroom.id),
    ["near"]
  );
  assert.deepEqual(
    filterAndSortBathrooms(bathroomFixtures, "missing", null),
    []
  );
});

const defaultFilters = {
  restroomTypes: [],
  accessibility: [],
  amenities: []
};
const here = { latitude: 35.3, longitude: -120.66 };
// 'far' gets a building that sorts first, so A-Z, distance and name order all differ.
const alphabetFixtures = bathroomFixtures.map((bathroom) =>
  bathroom.id === "far"
    ? {
        ...bathroom,
        building: "Aardvark Hall",
        name: "Zeta Restroom"
      }
    : bathroom
);
const order = (sort, location) =>
  filterAndSortBathrooms(
    alphabetFixtures,
    "",
    location,
    "any",
    "any",
    { ...defaultFilters, sort }
  ).map(({ bathroom }) => bathroom.id);

test("default order is A-Z by building, with or without location", () => {
  assert.deepEqual(order("recommended", null), ["far", "near"]);
  assert.deepEqual(order("recommended", here), ["far", "near"]);
  assert.deepEqual(
    filterAndSortBathrooms(alphabetFixtures, "", here).map(
      ({ bathroom }) => bathroom.id
    ),
    ["far", "near"]
  );
});

test("Nearest sorts by distance when location is known and falls back to A-Z without it", () => {
  assert.deepEqual(order("distance", here), ["near", "far"]);
  assert.deepEqual(order("distance", null), ["far", "near"]);
});

test("Top rated sorts by cleanliness and breaks ties A-Z by building", () => {
  const tied = alphabetFixtures.map((bathroom) => ({
    ...bathroom,
    averageCleanliness: 4
  }));
  assert.deepEqual(
    filterAndSortBathrooms(tied, "", here, "any", "any", {
      ...defaultFilters,
      sort: "rating"
    }).map(({ bathroom }) => bathroom.id),
    ["far", "near"]
  );
});

test("rating filters include only bathrooms with matching community reports", () => {
  assert.deepEqual(
    filterAndSortBathrooms(
      bathroomFixtures,
      "",
      null,
      "four-plus",
      "Low"
    ).map(({ bathroom }) => bathroom.id),
    ["near"]
  );
  assert.deepEqual(
    filterAndSortBathrooms(
      bathroomFixtures,
      "",
      null,
      "four-plus",
      "High"
    ),
    []
  );
  assert.deepEqual(
    filterAndSortBathrooms(
      bathroomFixtures,
      "",
      null,
      "any",
      "any"
    ).map(({ bathroom }) => bathroom.id),
    ["near", "far"]
  );
});

test("combined directory filters use only confirmed (yes) accessibility and amenities", () => {
  assert.deepEqual(
    filterAndSortBathrooms(
      bathroomFixtures,
      "",
      null,
      "any",
      "any",
      {
        restroomTypes: ["single-stall"],
        accessibility: [
          "wheelchairAccessible",
          "stepFreeRoute"
        ],
        amenities: ["babyChanging", "menstrualProducts"],
        sort: "rating"
      }
    ).map(({ bathroom }) => bathroom.id),
    ["near"]
  );
  assert.deepEqual(
    filterAndSortBathrooms(
      bathroomFixtures,
      "",
      null,
      "any",
      "any",
      {
        restroomTypes: [],
        accessibility: ["wheelchairAccessible"],
        amenities: ["babyChanging"],
        sort: "recommended"
      }
    ).map(({ bathroom }) => bathroom.id),
    ["near"]
  );
  const unverifiedWithValues = {
    ...bathroomFixtures[0],
    restroomType: "single-stall",
    amenities: {
      babyChanging: true,
      menstrualProducts: true,
      hooks: true,
      shelves: true
    },
    accessibility: {
      wheelchairAccessible: true,
      grabBars: true,
      accessibleSink: true,
      stepFreeRoute: true
    }
  };
  assert.deepEqual(
    filterAndSortBathrooms(
      [unverifiedWithValues],
      "",
      null,
      "any",
      "any",
      {
        restroomTypes: ["single-stall"],
        accessibility: ["wheelchairAccessible"],
        amenities: ["babyChanging"],
        sort: "recommended"
      }
    ),
    []
  );
});

test("user-reported amenities and accessibility match filters on unverified bathrooms", () => {
  const reported = {
    ...bathroomFixtures[0],
    directoryVerified: false,
    amenities: {
      babyChanging: true,
      menstrualProducts: null,
      hooks: false,
      shelves: null
    },
    accessibility: {
      wheelchairAccessible: true,
      grabBars: null,
      accessibleSink: null,
      stepFreeRoute: null
    },
    featureReports: {
      babyChanging: { yes: 2, no: 0 },
      hooks: { yes: 0, no: 1 },
      wheelchairAccessible: { yes: 1, no: 0 }
    }
  };
  const filtered = (filters) =>
    filterAndSortBathrooms([reported], "", null, "any", "any", {
      ...defaultFilters,
      sort: "recommended",
      ...filters
    }).map(({ bathroom }) => bathroom.id);
  assert.deepEqual(
    filtered({
      amenities: ["babyChanging"],
      accessibility: ["wheelchairAccessible"]
    }),
    ["far"]
  );
  // "No" and unknown answers never match a filter.
  assert.deepEqual(filtered({ amenities: ["hooks"] }), []);
  assert.deepEqual(filtered({ amenities: ["shelves"] }), []);
});

test("stale or unknown busyness does not match an active busyness filter", () => {
  const staleBathroom = {
    ...bathroomFixtures[1],
    busyness: "High",
    busynessStatus: "stale"
  };
  assert.deepEqual(
    filterAndSortBathrooms(
      [staleBathroom],
      "",
      null,
      "any",
      "High"
    ),
    []
  );
});

test("distance labels avoid claiming a distance when location is unavailable", () => {
  assert.equal(formatDistance(null), "Distance unavailable");
  assert.equal(formatDistance(0), "0 ft away");
  const missingCoordinates = {
    ...bathroomFixtures[0],
    latitude: null,
    longitude: null
  };
  assert.equal(
    filterAndSortBathrooms([missingCoordinates], "", {
      latitude: 35.3,
      longitude: -120.66
    })[0].distanceKilometers,
    null
  );
});

test("bathroom parsing accepts omitted optional fields but rejects invalid coordinates", () => {
  const fixture = JSON.parse(
    readFileSync(
      new URL(
        "./fixtures/bathroom-missing-optionals.json",
        import.meta.url
      ),
      "utf8"
    )
  );
  assert.deepEqual(parseBathroom(fixture.bathroom), {
    id: "demo-optional-fields",
    name: "Demo Bathroom",
    building: "Demo Building",
    latitude: 35.3,
    longitude: -120.66,
    demo: true,
    averageCleanliness: null,
    reviewCount: 0,
    busyness: null,
    busynessReportedAt: null,
    busynessStatus: "unknown",
    reviewedToday: false,
    restroomType: null,
    amenities: null,
    accessibility: null,
    hours: null,
    buildingHoursInfo: null,
    timezone: null,
    openStatus: "unknown",
    indoorDirections: null,
    featureReports: {},
    directoryVerified: false,
    verificationSource: null,
    verifiedAt: null,
    verifiedBy: null,
    openIssues: []
  });
  assert.throws(
    () => parseBathroom({ ...fixture.bathroom, latitude: 100 }),
    /invalid latitude/
  );
  assert.equal(
    parseBathroom({
      ...fixture.bathroom,
      latitude: null,
      longitude: null
    }).latitude,
    null
  );
});

test("a malformed feature tally is skipped instead of failing the bathroom", () => {
  const fixture = JSON.parse(
    readFileSync(
      new URL(
        "../../../docs/fixtures/bathroom-missing-optionals.json",
        import.meta.url
      ),
      "utf8"
    )
  );
  const bathroom = parseBathroom({
    ...fixture.bathroom,
    featureReports: {
      hooks: { yes: 1, no: null },
      grabBars: { yes: 2, no: 1 },
      notAFeature: { yes: 1, no: 0 }
    }
  });
  assert.deepEqual(bathroom.featureReports, {
    grabBars: { yes: 2, no: 1 }
  });
});

test("walk label shows distance and walking time once location is known", async () => {
  const { formatWalkLabel } =
    await import("../src/main/discovery.ts");
  assert.equal(formatWalkLabel(0.3219), "0.2 mi · 4 min walk");
  assert.equal(formatWalkLabel(0.01), "33 ft · 1 min walk");
  assert.equal(formatWalkLabel(2), "1.2 mi · 24 min walk");
});

test("walk label asks for location when it is not available", async () => {
  const { formatWalkLabel } =
    await import("../src/main/discovery.ts");
  assert.equal(formatWalkLabel(null), "Turn on location");
});

test("location help explains how to turn location back on per platform", async () => {
  const { locationHelp } =
    await import("../src/main/discovery.ts");
  assert.match(
    locationHelp("web", "denied", false),
    /address bar/
  );
  assert.match(
    locationHelp("ios", "denied", false),
    /Settings/
  );
  assert.match(
    locationHelp("android", "denied", true),
    /Use location/
  );
  assert.match(
    locationHelp("web", "unavailable", true),
    /could not be found/
  );
  assert.equal(locationHelp("ios", "granted", true), null);
});

test("distance falls back to the building-center pin when a bathroom has no coordinates", () => {
  const pinned = bathroomFixtures.map((bathroom) => ({
    ...bathroom,
    latitude: null,
    longitude: null,
    building: "Business Building (3)"
  }));
  const [first] = filterAndSortBathrooms(pinned, "", {
    latitude: 35.3,
    longitude: -120.665
  });
  assert.notEqual(first.distanceKilometers, null);
  assert.ok(
    first.distanceKilometers < 0.1,
    `expected under 100 m, got ${first.distanceKilometers}`
  );
});

test("building groups keep the chosen sort order instead of re-sorting A-Z", async () => {
  const { groupByBuilding } =
    await import("../src/main/discovery.ts");
  const results = [
    {
      bathroom: { id: "1", building: "Zeta Hall" },
      distanceKilometers: 0.1
    },
    {
      bathroom: { id: "2", building: "Alpha Hall" },
      distanceKilometers: 0.5
    },
    {
      bathroom: { id: "3", building: "Zeta Hall" },
      distanceKilometers: 0.1
    },
    {
      bathroom: { id: "4", building: "" },
      distanceKilometers: 0.9
    }
  ];
  assert.deepEqual(
    groupByBuilding(results).map(({ title, data }) => [
      title,
      data.map(({ bathroom }) => bathroom.id)
    ]),
    [
      ["Zeta Hall", ["1", "3"]],
      ["Alpha Hall", ["2"]],
      ["Other locations", ["4"]]
    ]
  );
});

test("distanceToBathroom uses the building-center pin and needs a location", async () => {
  const { distanceToBathroom } =
    await import("../src/main/discovery.ts");
  const bathroom = {
    ...bathroomFixtures[0],
    latitude: null,
    longitude: null,
    building: "Business Building (3)"
  };
  assert.ok(
    distanceToBathroom(
      { latitude: 35.3, longitude: -120.665 },
      bathroom
    ) < 0.1
  );
  assert.equal(distanceToBathroom(null, bathroom), null);
  assert.equal(
    distanceToBathroom(
      { latitude: 35.3, longitude: -120.665 },
      { ...bathroom, building: "Unknown Hall" }
    ),
    null
  );
});

test("an unverified bathroom with default hours may report open or closed", () => {
  const day = [{ open: "08:00", close: "20:00" }];
  const bathroom = parseBathroom({
    id: "u1",
    name: "Room 203",
    building: "English Building (22)",
    directoryVerified: false,
    hours: {
      sun: day,
      mon: day,
      tue: day,
      wed: day,
      thu: day,
      fri: day,
      sat: day
    },
    timezone: "America/Los_Angeles",
    openStatus: "open"
  });
  assert.equal(bathroom.openStatus, "open");
});

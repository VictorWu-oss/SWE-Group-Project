// Signed-in users report whether a restroom has each amenity or
// accessibility feature. Each user holds one current answer per feature;
// the bathroom shows the majority answer (ties and no reports stay unknown).
// A value set by an administrator through the directory endpoint wins.
const AMENITY_FIELDS = [
  "babyChanging",
  "menstrualProducts",
  "hooks",
  "shelves"
];
const ACCESSIBILITY_FIELDS = [
  "wheelchairAccessible",
  "grabBars",
  "accessibleSink",
  "stepFreeRoute"
];
const FEATURE_FIELDS = [
  ...AMENITY_FIELDS,
  ...ACCESSIBILITY_FIELDS
];

function validationError(message) {
  return Object.assign(new Error(message), { statusCode: 400 });
}

// Map of bathroom id -> { feature: { yes, no } } for features with reports.
function featureCountsByBathroom(database, bathroomId = null) {
  const rows = database
    .prepare(
      // Aliases avoid SQL keywords: Turso returned NULL for "AS no".
      `SELECT bathroom_id, feature,
         SUM(available) AS yes_count,
         COUNT(*) AS total_count
       FROM feature_reports
       ${bathroomId === null ? "" : "WHERE bathroom_id = ?"}
       GROUP BY bathroom_id, feature`
    )
    .all(...(bathroomId === null ? [] : [bathroomId]));
  const counts = new Map();
  for (const row of rows) {
    const entry = counts.get(row.bathroom_id) ?? {};
    const yes = Number(row.yes_count) || 0;
    const total = Number(row.total_count) || 0;
    entry[row.feature] = { yes, no: Math.max(0, total - yes) };
    counts.set(row.bathroom_id, entry);
  }
  return counts;
}

function mergeGroup(official, fields, counts) {
  const merged = {};
  let known = false;
  for (const field of fields) {
    const set = official?.[field];
    const tally = counts[field];
    if (typeof set === "boolean") merged[field] = set;
    else if (tally && tally.yes !== tally.no)
      merged[field] = tally.yes > tally.no;
    else merged[field] = null;
    if (merged[field] !== null || tally) known = true;
  }
  return known || official ? merged : null;
}

// Adds user answers to a mapped bathroom. featureReports holds the
// yes/no tallies so the app can say an answer came from users.
function withFeatureReports(bathroom, countsByBathroom) {
  const counts = countsByBathroom.get(bathroom.id) ?? {};
  return {
    ...bathroom,
    amenities: mergeGroup(
      bathroom.amenities,
      AMENITY_FIELDS,
      counts
    ),
    accessibility: mergeGroup(
      bathroom.accessibility,
      ACCESSIBILITY_FIELDS,
      counts
    ),
    featureReports: counts
  };
}

// The signed-in user's own answers for one bathroom.
function getMyFeatureReports(database, username, bathroomId) {
  const mine = {};
  for (const row of database
    .prepare(
      "SELECT feature, available FROM feature_reports WHERE username = ? AND bathroom_id = ?"
    )
    .all(username, bathroomId))
    mine[row.feature] = Boolean(row.available);
  return mine;
}

// input: { feature: true | false | null }. null clears that answer.
function saveFeatureReports(
  database,
  username,
  bathroomId,
  input,
  now = new Date()
) {
  if (
    typeof input !== "object" ||
    input === null ||
    Array.isArray(input) ||
    Object.keys(input).length === 0
  )
    throw validationError(
      "Send at least one feature with true, false, or null."
    );
  for (const [feature, value] of Object.entries(input)) {
    if (!FEATURE_FIELDS.includes(feature))
      throw validationError(`Unsupported feature: ${feature}.`);
    if (value !== null && typeof value !== "boolean")
      throw validationError(
        `${feature} must be true, false, or null.`
      );
  }
  const exists = database
    .prepare("SELECT 1 FROM bathrooms WHERE id = ?")
    .get(bathroomId);
  if (!exists)
    throw Object.assign(new Error("Bathroom not found."), {
      statusCode: 404
    });
  const upsert = database.prepare(
    `INSERT INTO feature_reports (username, bathroom_id, feature, available, updated_at)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT (username, bathroom_id, feature)
     DO UPDATE SET available = excluded.available, updated_at = excluded.updated_at`
  );
  const remove = database.prepare(
    "DELETE FROM feature_reports WHERE username = ? AND bathroom_id = ? AND feature = ?"
  );
  for (const [feature, value] of Object.entries(input)) {
    if (value === null)
      remove.run(username, bathroomId, feature);
    else
      upsert.run(
        username,
        bathroomId,
        feature,
        value ? 1 : 0,
        now.toISOString()
      );
  }
  return getMyFeatureReports(database, username, bathroomId);
}

module.exports = {
  FEATURE_FIELDS,
  featureCountsByBathroom,
  getMyFeatureReports,
  saveFeatureReports,
  withFeatureReports
};

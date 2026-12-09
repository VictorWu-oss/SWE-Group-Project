const { DatabaseSync } = require("node:sqlite");
const fs = require("node:fs");
const path = require("node:path");

const seedPath = path.join(
  __dirname,
  "../../data/bathrooms.seed.json"
);

const defaultDatabasePath = path.join(
  __dirname,
  "../../data/toilet-tracker.sqlite"
);

// Where the API keeps its data: a hosted Turso database when
// TURSO_DATABASE_URL is set (production), otherwise a local SQLite file.
function selectDatabaseTarget(env) {
  if (env.TURSO_DATABASE_URL) {
    if (!env.TURSO_AUTH_TOKEN) {
      throw new Error(
        "TURSO_DATABASE_URL is set but TURSO_AUTH_TOKEN is missing."
      );
    }
    return {
      kind: "turso",
      url: env.TURSO_DATABASE_URL,
      authToken: env.TURSO_AUTH_TOKEN
    };
  }
  return {
    kind: "file",
    path: env.DATABASE_PATH || defaultDatabasePath
  };
}

// libsql adds a `_metadata` key to get() rows; strip it so rows look the
// same as node:sqlite rows (and never leak into API responses).
function withoutMetadata(row) {
  if (row && typeof row === "object" && "_metadata" in row) {
    const rest = { ...row };
    delete rest._metadata;
    return rest;
  }
  return row;
}

function wrapLibsql(connection) {
  return {
    driver: "libsql",
    exec: (sql) => connection.exec(sql),
    prepare(sql) {
      const statement = connection.prepare(sql);
      return {
        run: (...params) => statement.run(...params),
        get: (...params) =>
          withoutMetadata(statement.get(...params)),
        all: (...params) =>
          statement.all(...params).map(withoutMetadata)
      };
    },
    close: () => connection.close()
  };
}

function openConnection(
  databasePath,
  { driver = "node", authToken } = {}
) {
  const isRemote = /^(libsql|https?|wss?):/.test(databasePath);
  if (!isRemote && databasePath !== ":memory:") {
    fs.mkdirSync(path.dirname(databasePath), {
      recursive: true
    });
  }
  if (driver === "libsql" || isRemote) {
    const Libsql = require("libsql");
    const options = authToken ? { authToken } : {};
    const database = wrapLibsql(
      new Libsql(databasePath, options)
    );
    database.exec(
      isRemote
        ? "PRAGMA foreign_keys = ON;"
        : "PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;"
    );
    return database;
  }
  const database = new DatabaseSync(databasePath);
  database.driver = "node";
  database.exec(
    "PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;"
  );
  return database;
}

function openDatabaseFromEnv(env) {
  const target = selectDatabaseTarget(env);
  return target.kind === "turso"
    ? createDatabase(target.url, {
        driver: "libsql",
        authToken: target.authToken
      })
    : createDatabase(target.path);
}

// SQLite reports a UNIQUE violation differently per driver: node:sqlite
// uses ERR_SQLITE_* codes, libsql uses SQLITE_CONSTRAINT_UNIQUE. Both carry
// extended result code 2067 and the same message.
function isUniqueConstraintError(error) {
  if (!error) return false;
  if (error.errcode === 2067 || error.rawCode === 2067)
    return true;
  return (
    /^(ERR_SQLITE_|SQLITE_CONSTRAINT)/.test(
      String(error.code || "")
    ) &&
    /UNIQUE constraint failed/.test(String(error.message || ""))
  );
}

function createDatabase(
  databasePath = process.env.DATABASE_PATH ||
    defaultDatabasePath,
  options = {}
) {
  const database = openConnection(databasePath, options);
  database.exec(`
    CREATE TABLE IF NOT EXISTS bathrooms (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      building TEXT NOT NULL,
      latitude REAL,
      longitude REAL,
      demo INTEGER NOT NULL DEFAULT 1,
      busyness TEXT,
      busyness_reported_at TEXT,
      restroom_type TEXT,
      amenities_json TEXT,
      accessibility_json TEXT,
      hours_json TEXT,
      timezone TEXT,
      indoor_directions TEXT,
      safety_info_json TEXT,
      directory_verified INTEGER NOT NULL DEFAULT 0,
      verification_source TEXT,
      verified_at TEXT,
      verified_by TEXT
    );
    CREATE TABLE IF NOT EXISTS reviews (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      bathroom_id TEXT NOT NULL REFERENCES bathrooms(id),
      installation_id TEXT NOT NULL,
      review_day TEXT NOT NULL,
      cleanliness INTEGER NOT NULL CHECK (cleanliness BETWEEN 1 AND 5),
      busyness TEXT NOT NULL CHECK (busyness IN ('Low', 'Medium', 'High')),
      created_at TEXT NOT NULL,
      UNIQUE (installation_id, bathroom_id, review_day)
    );
    CREATE INDEX IF NOT EXISTS reviews_bathroom_idx ON reviews(bathroom_id);
    -- Credentials for sign-in (#64). Sign-up (#63) writes to this table;
    -- only bcrypt hashes are stored, never plain passwords.
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
  `);
  migrateBathroomDirectory(database);
  database.exec(`
  CREATE TABLE IF NOT EXISTS maintenance_reports (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    bathroom_id TEXT NOT NULL REFERENCES bathrooms(id),
    installation_id TEXT NOT NULL,
    category TEXT NOT NULL CHECK (category IN ('cleanliness', 'supplies', 'fixture', 'accessibility', 'safety', 'other')),
    description TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'resolved', 'dismissed')),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    updated_by TEXT
  );
  CREATE INDEX IF NOT EXISTS maintenance_bathroom_idx
    ON maintenance_reports(bathroom_id, created_at DESC);
  CREATE TABLE IF NOT EXISTS favorites (
    username TEXT NOT NULL,
    bathroom_id TEXT NOT NULL REFERENCES bathrooms(id),
    created_at TEXT NOT NULL,
    PRIMARY KEY (username, bathroom_id)
  );
  -- One current answer per user, bathroom and amenity/accessibility feature.
  CREATE TABLE IF NOT EXISTS feature_reports (
    username TEXT NOT NULL,
    bathroom_id TEXT NOT NULL REFERENCES bathrooms(id),
    feature TEXT NOT NULL,
    available INTEGER NOT NULL CHECK (available IN (0, 1)),
    updated_at TEXT NOT NULL,
    PRIMARY KEY (username, bathroom_id, feature)
  );
  `);
  migrateReviewColumns(database);
  addMissingColumns(database, "maintenance_reports", {
    reporter_username: "TEXT",
    resolved_at: "TEXT",
    resolved_by: "TEXT"
  });
  return database;
}

function addMissingColumns(database, table, additions) {
  const columns = new Set(
    database
      .prepare(`PRAGMA table_info(${table})`)
      .all()
      .map((column) => column.name)
  );
  for (const [name, definition] of Object.entries(additions)) {
    if (!columns.has(name))
      database.exec(
        `ALTER TABLE ${table} ADD COLUMN ${name} ${definition}`
      );
  }
}

// Review authorship and comments were added after launch; add the columns to
// databases created before that. Older reviews keep a null author, so they
// show as Anonymous and nobody can edit or delete them.
function migrateReviewColumns(database) {
  const columns = new Set(
    database
      .prepare("PRAGMA table_info(reviews)")
      .all()
      .map((column) => column.name)
  );
  const additions = {
    author_username: "TEXT",
    anonymous: "INTEGER NOT NULL DEFAULT 0",
    comment: "TEXT",
    updated_at: "TEXT",
    // 1 for seeded demo reviews (see demoReviews.js); the app labels them.
    demo: "INTEGER NOT NULL DEFAULT 0"
  };
  for (const [name, definition] of Object.entries(additions)) {
    if (!columns.has(name))
      database.exec(
        `ALTER TABLE reviews ADD COLUMN ${name} ${definition}`
      );
  }
}

function migrateBathroomDirectory(database) {
  const columns = new Map(
    database
      .prepare("PRAGMA table_info(bathrooms)")
      .all()
      .map((column) => [column.name, column])
  );
  const additions = {
    restroom_type: "TEXT",
    amenities_json: "TEXT",
    accessibility_json: "TEXT",
    hours_json: "TEXT",
    timezone: "TEXT",
    indoor_directions: "TEXT",
    safety_info_json: "TEXT",
    directory_verified: "INTEGER NOT NULL DEFAULT 0",
    verification_source: "TEXT",
    verified_at: "TEXT",
    verified_by: "TEXT"
  };
  for (const [name, definition] of Object.entries(additions)) {
    if (!columns.has(name))
      database.exec(
        `ALTER TABLE bathrooms ADD COLUMN ${name} ${definition}`
      );
  }

  const hasRequiredCoordinates =
    columns.get("latitude")?.notnull ||
    columns.get("longitude")?.notnull;
  if (!hasRequiredCoordinates) return;

  database.exec("PRAGMA foreign_keys = OFF");
  try {
    database.exec(`
    BEGIN IMMEDIATE;
    CREATE TABLE bathrooms_new (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      building TEXT NOT NULL,
      latitude REAL,
      longitude REAL,
      demo INTEGER NOT NULL DEFAULT 1,
      busyness TEXT,
      busyness_reported_at TEXT,
      restroom_type TEXT,
      amenities_json TEXT,
      accessibility_json TEXT,
      hours_json TEXT,
      timezone TEXT,
      indoor_directions TEXT,
      safety_info_json TEXT,
      directory_verified INTEGER NOT NULL DEFAULT 0,
      verification_source TEXT,
      verified_at TEXT,
      verified_by TEXT
    );
    INSERT INTO bathrooms_new (
      id, name, building, latitude, longitude, demo, busyness, busyness_reported_at,
      restroom_type, amenities_json, accessibility_json, hours_json, timezone,
      indoor_directions, safety_info_json, directory_verified, verification_source,
      verified_at, verified_by
    )
    SELECT
      id, name, building, latitude, longitude, demo, busyness, busyness_reported_at,
      restroom_type, amenities_json, accessibility_json, hours_json, timezone,
      indoor_directions, safety_info_json, directory_verified, verification_source,
      verified_at, verified_by
    FROM bathrooms;
    DROP TABLE bathrooms;
    ALTER TABLE bathrooms_new RENAME TO bathrooms;
    COMMIT;
  `);
  } catch (error) {
    database.exec("ROLLBACK");
    throw error;
  } finally {
    database.exec("PRAGMA foreign_keys = ON");
  }
}

function seedBathrooms(
  database,
  seedData = JSON.parse(fs.readFileSync(seedPath, "utf8"))
) {
  const upsert = database.prepare(`
  INSERT INTO bathrooms (
    id, name, building, latitude, longitude, demo, restroom_type,
    directory_verified, verification_source, verified_at, verified_by,
    hours_json, timezone, indoor_directions
  )
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  ON CONFLICT(id) DO UPDATE SET
    name = excluded.name,
    building = excluded.building,
    latitude = excluded.latitude,
    longitude = excluded.longitude,
    demo = excluded.demo,
    restroom_type = excluded.restroom_type,
    directory_verified = excluded.directory_verified,
    verification_source = excluded.verification_source,
    verified_at = excluded.verified_at,
    verified_by = excluded.verified_by,
    hours_json = excluded.hours_json,
    timezone = excluded.timezone,
    indoor_directions = excluded.indoor_directions
  WHERE bathrooms.directory_verified = 0
  `);
  // Verified rows are otherwise left alone, but a row that has never been
  // given a restroom type takes the seed's type (and its matching room list,
  // which changes when a mixed building is split into two entries).
  const fillType = database.prepare(`
  UPDATE bathrooms SET restroom_type = ?, name = ?
  WHERE id = ? AND restroom_type IS NULL
  `);

  // Same idea for hours: published hours fill a verified row that has none,
  // without overwriting hours an editor already set.
  const fillNote = database.prepare(`
  UPDATE bathrooms SET indoor_directions = ?
  WHERE id = ? AND indoor_directions IS NULL
  `);
  // A note the seed wrote earlier may be upgraded, but never one an editor changed.
  const replaceNote = database.prepare(`
  UPDATE bathrooms SET indoor_directions = ?
  WHERE id = ? AND indoor_directions = ?
  `);
  const fillHours = database.prepare(`
  UPDATE bathrooms SET hours_json = ?, timezone = ?, indoor_directions = ?
  WHERE id = ? AND hours_json IS NULL
  `);

  // Amenities and accessibility from official lists fill unknown (null)
  // fields only, so a value someone reported or an editor set is never
  // overwritten.
  const officialFields = [
    {
      key: "amenities",
      column: "amenities_json",
      fields: [
        "babyChanging",
        "menstrualProducts",
        "hooks",
        "shelves"
      ]
    },
    {
      key: "accessibility",
      column: "accessibility_json",
      fields: [
        "wheelchairAccessible",
        "grabBars",
        "accessibleSink",
        "stepFreeRoute"
      ]
    }
  ].map((group) => ({
    ...group,
    read: database.prepare(
      `SELECT ${group.column} AS value FROM bathrooms WHERE id = ?`
    ),
    write: database.prepare(
      `UPDATE bathrooms SET ${group.column} = ? WHERE id = ?`
    )
  }));

  for (const bathroom of seedData) {
    if (bathroom.indoorDirections) {
      fillNote.run(bathroom.indoorDirections, bathroom.id);
      for (const previous of bathroom.previousIndoorDirections ??
        [])
        replaceNote.run(
          bathroom.indoorDirections,
          bathroom.id,
          previous
        );
    }
    if (bathroom.hours)
      fillHours.run(
        JSON.stringify(bathroom.hours),
        bathroom.timezone || null,
        bathroom.indoorDirections || null,
        bathroom.id
      );
    if (bathroom.restroomType)
      fillType.run(
        bathroom.restroomType,
        bathroom.name,
        bathroom.id
      );
    upsert.run(
      bathroom.id,
      bathroom.name,
      bathroom.building,
      bathroom.latitude ?? null,
      bathroom.longitude ?? null,
      bathroom.demo ? 1 : 0,
      bathroom.restroomType || null,
      bathroom.directoryVerified ? 1 : 0,
      bathroom.verificationSource || null,
      bathroom.verifiedAt || null,
      bathroom.verifiedBy || null,
      bathroom.hours ? JSON.stringify(bathroom.hours) : null,
      bathroom.timezone || null,
      bathroom.indoorDirections || null
    );
    for (const group of officialFields) {
      const official = bathroom[group.key];
      if (!official) continue;
      const row = group.read.get(bathroom.id);
      const current =
        row && row.value ? JSON.parse(row.value) : {};
      const merged = {};
      for (const field of group.fields)
        merged[field] =
          current[field] === true || current[field] === false
            ? current[field]
            : (official[field] ?? null);
      group.write.run(JSON.stringify(merged), bathroom.id);
    }
  }
}

module.exports = {
  createDatabase,
  isUniqueConstraintError,
  migrateBathroomDirectory,
  migrateReviewColumns,
  openDatabaseFromEnv,
  seedBathrooms,
  selectDatabaseTarget
};

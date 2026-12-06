const assert = require("node:assert/strict");
const test = require("node:test");
const path = require("node:path");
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

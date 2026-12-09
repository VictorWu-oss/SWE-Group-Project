const assert = require("node:assert/strict");
const test = require("node:test");
const jwt = require("jsonwebtoken");
const { createApiApp } = require("../src/app");
const {
  createDatabase,
  seedBathrooms
} = require("../src/db/database");

const TOKEN_SECRET = "test-jwt-secret";
const bearer = (username) =>
  `Bearer ${jwt.sign({ username }, TOKEN_SECRET)}`;

async function withApi(callback) {
  const database = createDatabase(":memory:");
  seedBathrooms(database, [
    { id: "b1", name: "West", building: "Union", demo: true },
    { id: "b2", name: "East", building: "Library", demo: true }
  ]);
  const server = createApiApp(database, {
    tokenSecret: TOKEN_SECRET,
    rateLimits: { auth: 1000, writes: 1000 }
  }).listen(0, "127.0.0.1");
  await new Promise((resolve) =>
    server.once("listening", resolve)
  );
  const apiUrl = `http://127.0.0.1:${server.address().port}/api`;
  const call = async (method, path, { user, body } = {}) => {
    const response = await fetch(`${apiUrl}${path}`, {
      method,
      headers: {
        "Content-Type": "application/json",
        ...(user ? { Authorization: bearer(user) } : {})
      },
      body:
        body === undefined ? undefined : JSON.stringify(body)
    });
    const json = await response.json().catch(() => null);
    return { status: response.status, body: json };
  };
  try {
    await callback(call, database);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    database.close();
  }
}

const report = (user, features) => ({
  user,
  body: { features }
});

test("bathrooms with no reports keep amenities and accessibility unknown", async () => {
  await withApi(async (call) => {
    const { body } = await call("GET", "/bathrooms/b1");
    assert.equal(body.bathroom.amenities, null);
    assert.equal(body.bathroom.accessibility, null);
    assert.deepEqual(body.bathroom.featureReports, {});
  });
});

test("reporting features requires a signed-in user", async () => {
  await withApi(async (call) => {
    const response = await call(
      "PUT",
      "/bathrooms/b1/feature-reports",
      { body: { features: { hooks: true } } }
    );
    assert.equal(response.status, 401);
  });
});

test("the majority answer is shown and ties stay unknown", async () => {
  await withApi(async (call) => {
    await call(
      "PUT",
      "/bathrooms/b1/feature-reports",
      report("ana", { hooks: true, grabBars: false })
    );
    await call(
      "PUT",
      "/bathrooms/b1/feature-reports",
      report("ben", { hooks: true, grabBars: true })
    );
    const saved = await call(
      "PUT",
      "/bathrooms/b1/feature-reports",
      report("cy", { hooks: false })
    );
    assert.equal(saved.status, 200);
    assert.deepEqual(saved.body.mine, { hooks: false });
    const { bathroom } = saved.body;
    assert.deepEqual(bathroom.amenities, {
      babyChanging: null,
      menstrualProducts: null,
      hooks: true,
      shelves: null
    });
    assert.equal(bathroom.accessibility.grabBars, null);
    assert.deepEqual(bathroom.featureReports, {
      hooks: { yes: 2, no: 1 },
      grabBars: { yes: 1, no: 1 }
    });

    const other = await call("GET", "/bathrooms/b2");
    assert.equal(other.body.bathroom.amenities, null);
    const list = await call("GET", "/bathrooms");
    const west = list.body.bathrooms.find((b) => b.id === "b1");
    assert.equal(west.amenities.hooks, true);
  });
});

test("a user changes or clears their own answer", async () => {
  await withApi(async (call) => {
    await call(
      "PUT",
      "/bathrooms/b1/feature-reports",
      report("ana", { shelves: true, stepFreeRoute: true })
    );
    await call(
      "PUT",
      "/bathrooms/b1/feature-reports",
      report("ana", { shelves: false, stepFreeRoute: null })
    );
    const mine = await call(
      "GET",
      "/bathrooms/b1/feature-reports",
      { user: "ana" }
    );
    assert.deepEqual(mine.body.mine, { shelves: false });
    const { body } = await call("GET", "/bathrooms/b1");
    assert.equal(body.bathroom.amenities.shelves, false);
    assert.equal(body.bathroom.accessibility, null);
    assert.deepEqual(body.bathroom.featureReports, {
      shelves: { yes: 0, no: 1 }
    });
  });
});

test("an administrator's directory value wins over user answers", async () => {
  await withApi(async (call, database) => {
    database
      .prepare(
        "UPDATE bathrooms SET amenities_json = ? WHERE id = 'b1'"
      )
      .run(
        JSON.stringify({
          babyChanging: true,
          menstrualProducts: null,
          hooks: null,
          shelves: null
        })
      );
    const { body } = await call(
      "PUT",
      "/bathrooms/b1/feature-reports",
      report("ana", { babyChanging: false, hooks: true })
    );
    assert.equal(body.bathroom.amenities.babyChanging, true);
    assert.equal(body.bathroom.amenities.hooks, true);
  });
});

test("invalid reports are rejected", async () => {
  await withApi(async (call) => {
    const cases = [
      [{ features: {} }, 400],
      [{ features: { safety: true } }, 400],
      [{ features: { hooks: "yes" } }, 400],
      [{}, 400]
    ];
    for (const [body, status] of cases) {
      const response = await call(
        "PUT",
        "/bathrooms/b1/feature-reports",
        { user: "ana", body }
      );
      assert.equal(
        response.status,
        status,
        JSON.stringify(body)
      );
    }
    const missing = await call(
      "PUT",
      "/bathrooms/nope/feature-reports",
      report("ana", { hooks: true })
    );
    assert.equal(missing.status, 404);
  });
});

test("deleting an account removes that user's feature answers", async () => {
  await withApi(async (call) => {
    await call("POST", "/auth/signup", {
      body: { username: "dana", password: "a-strong-pass" }
    });
    await call(
      "PUT",
      "/bathrooms/b1/feature-reports",
      report("dana", { hooks: true })
    );
    const deleted = await call("DELETE", "/auth/account", {
      user: "dana",
      body: { username: "dana", password: "a-strong-pass" }
    });
    assert.equal(deleted.status, 200);
    const { body } = await call("GET", "/bathrooms/b1");
    assert.deepEqual(body.bathroom.featureReports, {});
    assert.equal(body.bathroom.amenities, null);
  });
});

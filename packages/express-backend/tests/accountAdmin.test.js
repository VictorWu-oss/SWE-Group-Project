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
    adminUsernames: "admin, boss",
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

const review = (user, extra = {}) => ({
  user,
  body: {
    installationId: `install-${user}-0001`,
    cleanliness: 4,
    busyness: "Low",
    ...extra
  }
});
const report = (user, extra = {}) => ({
  user,
  body: {
    installationId: `install-${user || "anon"}-0001`,
    category: "supplies",
    description: "Soap dispenser is empty.",
    ...extra
  }
});

async function signup(
  call,
  username,
  password = "a-strong-pass"
) {
  return call("POST", "/auth/signup", {
    body: { username, password }
  });
}

test("GET /auth/me says who is signed in and whether they are admin", async () => {
  await withApi(async (call) => {
    assert.deepEqual(
      (await call("GET", "/auth/me", { user: "lia" })).body,
      {
        user: { username: "lia", isAdmin: false }
      }
    );
    assert.deepEqual(
      (await call("GET", "/auth/me", { user: "admin" })).body,
      { user: { username: "admin", isAdmin: true } }
    );
    assert.equal((await call("GET", "/auth/me")).status, 401);
  });
});

test("my reviews and my reports list only the signed-in user's items", async () => {
  await withApi(async (call) => {
    await call(
      "POST",
      "/bathrooms/b1/reviews",
      review("lia", { comment: "Nice" })
    );
    await call(
      "POST",
      "/bathrooms/b2/reviews",
      review("lia", { anonymous: true })
    );
    await call("POST", "/bathrooms/b1/reviews", review("sam"));
    await call(
      "POST",
      "/bathrooms/b1/maintenance-reports",
      report("lia")
    );
    await call(
      "POST",
      "/bathrooms/b2/maintenance-reports",
      report("sam")
    );
    await call(
      "POST",
      "/bathrooms/b2/maintenance-reports",
      report(null)
    );

    const reviews = (
      await call("GET", "/me/reviews", { user: "lia" })
    ).body.reviews;
    assert.deepEqual(
      reviews
        .map((r) => [
          r.bathroomId,
          r.bathroomName,
          r.anonymous,
          r.comment
        ])
        .sort(),
      [
        ["b1", "West", false, "Nice"],
        ["b2", "East", true, null]
      ]
    );
    const reports = (
      await call("GET", "/me/reports", { user: "lia" })
    ).body.reports;
    assert.deepEqual(
      reports.map((r) => [
        r.bathroomId,
        r.bathroomName,
        r.status
      ]),
      [["b1", "West", "open"]]
    );
    assert.equal(
      (await call("GET", "/me/reviews")).status,
      401
    );
  });
});

test("any signed-in user can mark a report resolved; it records who and when", async () => {
  await withApi(async (call) => {
    const created = await call(
      "POST",
      "/bathrooms/b1/maintenance-reports",
      report(null)
    );
    assert.equal(created.body.report.status, "open");
    assert.equal(created.body.report.resolvedAt, null);
    const id = created.body.report.id;
    assert.equal(
      (
        await call(
          "POST",
          `/bathrooms/b1/maintenance-reports/${id}/resolve`
        )
      ).status,
      401
    );
    const resolved = await call(
      "POST",
      `/bathrooms/b1/maintenance-reports/${id}/resolve`,
      { user: "sam" }
    );
    assert.equal(resolved.status, 200);
    assert.equal(resolved.body.report.status, "resolved");
    assert.equal(resolved.body.report.resolvedBy, "sam");
    assert.ok(
      !Number.isNaN(Date.parse(resolved.body.report.resolvedAt))
    );
    const listed = (
      await call("GET", "/bathrooms/b1/maintenance-reports")
    ).body.reports;
    assert.equal(listed[0].status, "resolved");
    assert.equal(listed[0].resolvedBy, "sam");
    assert.equal(
      (
        await call(
          "POST",
          "/bathrooms/b1/maintenance-reports/999/resolve",
          { user: "sam" }
        )
      ).status,
      404
    );
  });
});

test("admin can delete any review and any report; others cannot delete reports", async () => {
  await withApi(async (call, database) => {
    await call("POST", "/bathrooms/b1/reviews", review("lia"));
    const asAdmin = (
      await call("GET", "/bathrooms/b1/reviews", {
        user: "admin"
      })
    ).body.reviews;
    assert.equal(asAdmin[0].canDelete, true);
    assert.equal(asAdmin[0].isMine, false);
    const asSam = (
      await call("GET", "/bathrooms/b1/reviews", {
        user: "sam"
      })
    ).body.reviews;
    assert.equal(asSam[0].canDelete, false);
    const asLia = (
      await call("GET", "/bathrooms/b1/reviews", {
        user: "lia"
      })
    ).body.reviews;
    assert.equal(asLia[0].canDelete, true);

    assert.equal(
      (
        await call(
          "PATCH",
          `/bathrooms/b1/reviews/${asAdmin[0].id}`,
          {
            user: "admin",
            body: { cleanliness: 1, busyness: "High" }
          }
        )
      ).status,
      403
    );
    assert.equal(
      (
        await call(
          "DELETE",
          `/bathrooms/b1/reviews/${asAdmin[0].id}`,
          { user: "admin" }
        )
      ).status,
      200
    );
    assert.equal(
      database
        .prepare("SELECT COUNT(*) AS n FROM reviews")
        .get().n,
      0
    );

    const created = await call(
      "POST",
      "/bathrooms/b1/maintenance-reports",
      report("lia")
    );
    const id = created.body.report.id;
    assert.equal(
      (
        await call("GET", "/bathrooms/b1/maintenance-reports", {
          user: "admin"
        })
      ).body.reports[0].canDelete,
      true
    );
    assert.equal(
      (
        await call("GET", "/bathrooms/b1/maintenance-reports", {
          user: "lia"
        })
      ).body.reports[0].canDelete,
      false
    );
    assert.equal(
      (
        await call(
          "DELETE",
          `/bathrooms/b1/maintenance-reports/${id}`,
          { user: "lia" }
        )
      ).status,
      403
    );
    assert.equal(
      (
        await call(
          "DELETE",
          `/bathrooms/b1/maintenance-reports/${id}`
        )
      ).status,
      401
    );
    assert.equal(
      (
        await call(
          "DELETE",
          `/bathrooms/b1/maintenance-reports/${id}`,
          { user: "boss" }
        )
      ).status,
      200
    );
    assert.equal(
      database
        .prepare(
          "SELECT COUNT(*) AS n FROM maintenance_reports"
        )
        .get().n,
      0
    );
  });
});

test("deleting an account needs the username and password again", async () => {
  await withApi(async (call, database) => {
    await signup(call, "lia");
    await call(
      "POST",
      "/bathrooms/b1/reviews",
      review("sam", { busyness: "Low" })
    );
    await new Promise((resolve) => setTimeout(resolve, 5));
    await call(
      "POST",
      "/bathrooms/b1/reviews",
      review("lia", { busyness: "High" })
    );
    await call(
      "POST",
      "/bathrooms/b1/maintenance-reports",
      report("lia")
    );

    assert.equal(
      (
        await call("DELETE", "/auth/account", {
          body: { username: "lia", password: "a-strong-pass" }
        })
      ).status,
      401
    );
    assert.equal(
      (
        await call("DELETE", "/auth/account", {
          user: "lia",
          body: { username: "lia", password: "wrong-password" }
        })
      ).status,
      401
    );
    assert.equal(
      (
        await call("DELETE", "/auth/account", {
          user: "lia",
          body: { username: "sam", password: "a-strong-pass" }
        })
      ).status,
      400
    );
    const deleted = await call("DELETE", "/auth/account", {
      user: "lia",
      body: { username: "lia", password: "a-strong-pass" }
    });
    assert.equal(deleted.status, 200);
    assert.deepEqual(deleted.body, { deleted: true });

    assert.equal(
      database
        .prepare(
          "SELECT COUNT(*) AS n FROM users WHERE username = 'lia'"
        )
        .get().n,
      0
    );
    assert.deepEqual(
      database
        .prepare("SELECT author_username FROM reviews")
        .all()
        .map((r) => r.author_username),
      ["sam"]
    );
    assert.equal(
      database
        .prepare(
          "SELECT reporter_username FROM maintenance_reports"
        )
        .get().reporter_username,
      null
    );
    const bathroom = (await call("GET", "/bathrooms/b1")).body
      .bathroom;
    assert.equal(bathroom.busyness, "Low");
    assert.equal(bathroom.reviewCount, 1);
    assert.equal(
      (
        await call("POST", "/auth/login", {
          body: { username: "lia", password: "a-strong-pass" }
        })
      ).status,
      401
    );
  });
});

test("favorites are saved per account and listed in the order starred", async () => {
  await withApi(async (call) => {
    const lia = { user: "lia" };
    assert.equal(
      (await call("GET", "/me/favorites")).status,
      401
    );
    assert.equal(
      (await call("PUT", "/me/favorites/b1")).status,
      401
    );

    const first = await call("PUT", "/me/favorites/b2", lia);
    assert.equal(first.status, 200);
    assert.deepEqual(first.body, { favorites: ["b2"] });
    assert.deepEqual(
      (await call("PUT", "/me/favorites/b1", lia)).body,
      {
        favorites: ["b2", "b1"]
      }
    );
    // Starring twice is harmless.
    assert.deepEqual(
      (await call("PUT", "/me/favorites/b1", lia)).body,
      {
        favorites: ["b2", "b1"]
      }
    );
    assert.equal(
      (await call("PUT", "/me/favorites/nope", lia)).status,
      404
    );
    assert.deepEqual(
      (await call("GET", "/me/favorites", lia)).body,
      {
        favorites: ["b2", "b1"]
      }
    );
    assert.deepEqual(
      (await call("GET", "/me/favorites", { user: "sam" }))
        .body,
      { favorites: [] }
    );

    const removed = await call(
      "DELETE",
      "/me/favorites/b2",
      lia
    );
    assert.equal(removed.status, 200);
    assert.deepEqual(removed.body, { favorites: ["b1"] });
  });
});

test("deleting an account deletes its favorites", async () => {
  await withApi(async (call, database) => {
    await signup(call, "lia");
    await call("PUT", "/me/favorites/b1", { user: "lia" });
    const deleted = await call("DELETE", "/auth/account", {
      user: "lia",
      body: { username: "lia", password: "a-strong-pass" }
    });
    assert.equal(deleted.status, 200);
    assert.equal(
      database
        .prepare("SELECT COUNT(*) AS n FROM favorites")
        .get().n,
      0
    );
  });
});

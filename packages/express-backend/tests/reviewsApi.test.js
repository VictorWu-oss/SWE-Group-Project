const assert = require("node:assert/strict");
const test = require("node:test");
const jwt = require("jsonwebtoken");
const { DatabaseSync } = require("node:sqlite");
const { createApiApp } = require("../src/app");
const {
  createDatabase,
  seedBathrooms
} = require("../src/db/database");

const TOKEN_SECRET = "test-jwt-secret";
const bearer = (username) =>
  `Bearer ${jwt.sign({ username }, TOKEN_SECRET)}`;
const BATHROOM = "union-west";

async function withApi(
  callback,
  database = createDatabase(":memory:")
) {
  seedBathrooms(database, [
    {
      id: BATHROOM,
      name: "West Bathroom",
      building: "University Union",
      demo: true
    },
    {
      id: "library-1",
      name: "Library",
      building: "Library",
      demo: true
    }
  ]);
  const server = createApiApp(database, {
    tokenSecret: TOKEN_SECRET
  }).listen(0, "127.0.0.1");
  await new Promise((resolve) =>
    server.once("listening", resolve)
  );
  try {
    await callback(
      `http://127.0.0.1:${server.address().port}/api`,
      database
    );
  } finally {
    await new Promise((resolve) => server.close(resolve));
    database.close();
  }
}

function postReview(
  apiUrl,
  username,
  body,
  bathroomId = BATHROOM
) {
  return fetch(`${apiUrl}/bathrooms/${bathroomId}/reviews`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(username ? { Authorization: bearer(username) } : {})
    },
    body: JSON.stringify({
      installationId: `install-${username || "none"}-0001`,
      cleanliness: 4,
      busyness: "Low",
      ...body
    })
  });
}

function storedReviews(database) {
  return database
    .prepare(
      "SELECT author_username, anonymous, comment, updated_at FROM reviews ORDER BY id"
    )
    .all()
    .map((row) => ({ ...row }));
}

test("a new review stores its author, comment and anonymous flag", async () => {
  await withApi(async (apiUrl, database) => {
    const named = await postReview(apiUrl, "lia", {
      comment: "  Clean and quiet.  "
    });
    assert.equal(named.status, 201);
    const hidden = await postReview(
      apiUrl,
      "sam",
      { anonymous: true },
      "library-1"
    );
    assert.equal(hidden.status, 201);
    assert.deepEqual(storedReviews(database), [
      {
        author_username: "lia",
        anonymous: 0,
        comment: "Clean and quiet.",
        updated_at: null
      },
      {
        author_username: "sam",
        anonymous: 1,
        comment: null,
        updated_at: null
      }
    ]);
  });
});

test("blank comments are stored as none", async () => {
  await withApi(async (apiUrl, database) => {
    const response = await postReview(apiUrl, "lia", {
      comment: "   "
    });
    assert.equal(response.status, 201);
    assert.equal(storedReviews(database)[0].comment, null);
  });
});

test("comments over 500 characters or of the wrong type are rejected", async () => {
  await withApi(async (apiUrl, database) => {
    const long = await postReview(apiUrl, "lia", {
      comment: "x".repeat(501)
    });
    assert.equal(long.status, 400);
    assert.match((await long.json()).error, /500 characters/);
    const wrongType = await postReview(apiUrl, "lia", {
      comment: 42
    });
    assert.equal(wrongType.status, 400);
    const badFlag = await postReview(apiUrl, "lia", {
      anonymous: "yes"
    });
    assert.equal(badFlag.status, 400);
    assert.equal(storedReviews(database).length, 0);
    const exact = await postReview(apiUrl, "lia", {
      comment: "y".repeat(500)
    });
    assert.equal(exact.status, 201);
  });
});

test("an existing database without the new review columns is upgraded", async () => {
  const legacy = new DatabaseSync(":memory:");
  legacy.exec(`
    CREATE TABLE bathrooms (id TEXT PRIMARY KEY, name TEXT NOT NULL, building TEXT NOT NULL);
    CREATE TABLE reviews (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      bathroom_id TEXT NOT NULL REFERENCES bathrooms(id),
      installation_id TEXT NOT NULL,
      review_day TEXT NOT NULL,
      cleanliness INTEGER NOT NULL CHECK (cleanliness BETWEEN 1 AND 5),
      busyness TEXT NOT NULL CHECK (busyness IN ('Low', 'Medium', 'High')),
      created_at TEXT NOT NULL,
      UNIQUE (installation_id, bathroom_id, review_day)
    );
    INSERT INTO bathrooms VALUES ('${BATHROOM}', 'West Bathroom', 'University Union');
    INSERT INTO reviews (bathroom_id, installation_id, review_day, cleanliness, busyness, created_at)
      VALUES ('${BATHROOM}', 'legacy-install-01', '2026-01-01', 3, 'High', '2026-01-01T10:00:00.000Z');
  `);
  const {
    migrateReviewColumns
  } = require("../src/db/database");
  migrateReviewColumns(legacy);
  assert.deepEqual(storedReviews(legacy), [
    {
      author_username: null,
      anonymous: 0,
      comment: null,
      updated_at: null
    }
  ]);
  legacy.close();
});

function getReviews(
  apiUrl,
  authorization,
  bathroomId = BATHROOM
) {
  return fetch(`${apiUrl}/bathrooms/${bathroomId}/reviews`, {
    headers: authorization
      ? { Authorization: authorization }
      : {}
  });
}

function insertLegacyReview(database) {
  database
    .prepare(
      `INSERT INTO reviews (bathroom_id, installation_id, review_day, cleanliness, busyness, created_at)
       VALUES (?, 'legacy-install-01', '2026-01-01', 3, 'High', '2026-01-01T10:00:00.000Z')`
    )
    .run(BATHROOM);
}

test("the review list is newest first and hides anonymous authors", async () => {
  await withApi(async (apiUrl, database) => {
    insertLegacyReview(database);
    await postReview(apiUrl, "lia", { comment: "Great." });
    await postReview(apiUrl, "sam", {
      anonymous: true,
      cleanliness: 2,
      busyness: "High"
    });
    const response = await getReviews(apiUrl, bearer("lia"));
    assert.equal(response.status, 200);
    const { reviews } = await response.json();
    assert.deepEqual(
      reviews.map((review) => ({
        username: review.username,
        anonymous: review.anonymous,
        cleanliness: review.cleanliness,
        busyness: review.busyness,
        comment: review.comment,
        isMine: review.isMine
      })),
      [
        {
          username: null,
          anonymous: true,
          cleanliness: 2,
          busyness: "High",
          comment: null,
          isMine: false
        },
        {
          username: "lia",
          anonymous: false,
          cleanliness: 4,
          busyness: "Low",
          comment: "Great.",
          isMine: true
        },
        {
          username: null,
          anonymous: false,
          cleanliness: 3,
          busyness: "High",
          comment: null,
          isMine: false
        }
      ]
    );
    for (const review of reviews) {
      assert.equal(typeof review.id, "number");
      assert.ok(!Number.isNaN(Date.parse(review.createdAt)));
      assert.equal(review.updatedAt, null);
      assert.ok(!("installationId" in review));
      assert.ok(!("installation_id" in review));
      assert.ok(!("authorUsername" in review));
    }
    assert.ok(!JSON.stringify(reviews).includes("sam"));
  });
});

test("an anonymous author sees their own review marked as theirs", async () => {
  await withApi(async (apiUrl) => {
    await postReview(apiUrl, "sam", { anonymous: true });
    const { reviews } = await (
      await getReviews(apiUrl, bearer("sam"))
    ).json();
    assert.equal(reviews[0].isMine, true);
    assert.equal(reviews[0].username, null);
  });
});

test("the review list works signed out or with a bad token", async () => {
  await withApi(async (apiUrl) => {
    await postReview(apiUrl, "lia", {});
    for (const authorization of [
      undefined,
      "Bearer not-a-token"
    ]) {
      const response = await getReviews(apiUrl, authorization);
      assert.equal(response.status, 200);
      const { reviews } = await response.json();
      assert.equal(reviews.length, 1);
      assert.equal(reviews[0].isMine, false);
    }
  });
});

test("the review list is 404 for an unknown bathroom", async () => {
  await withApi(async (apiUrl) => {
    const response = await getReviews(
      apiUrl,
      undefined,
      "nope"
    );
    assert.equal(response.status, 404);
  });
});

function changeReview(
  apiUrl,
  method,
  reviewId,
  authorization,
  body
) {
  return fetch(
    `${apiUrl}/bathrooms/${BATHROOM}/reviews/${reviewId}`,
    {
      method,
      headers: {
        "Content-Type": "application/json",
        ...(authorization
          ? { Authorization: authorization }
          : {})
      },
      body: body ? JSON.stringify(body) : undefined
    }
  );
}

async function reviewIdFor(apiUrl, username) {
  const { reviews } = await (
    await getReviews(apiUrl, bearer(username))
  ).json();
  return reviews.find((review) => review.isMine).id;
}

test("the author can edit their review, including comment and anonymity", async () => {
  await withApi(async (apiUrl) => {
    await postReview(apiUrl, "lia", { comment: "Okay." });
    const id = await reviewIdFor(apiUrl, "lia");
    const response = await changeReview(
      apiUrl,
      "PATCH",
      id,
      bearer("lia"),
      {
        cleanliness: 2,
        busyness: "High",
        comment: "Out of soap now.",
        anonymous: true
      }
    );
    assert.equal(response.status, 200);
    const { bathroom } = await response.json();
    assert.equal(bathroom.averageCleanliness, 2);
    assert.equal(bathroom.busyness, "High");
    const { reviews } = await (
      await getReviews(apiUrl, bearer("lia"))
    ).json();
    assert.equal(reviews[0].comment, "Out of soap now.");
    assert.equal(reviews[0].anonymous, true);
    assert.equal(reviews[0].username, null);
    assert.equal(reviews[0].isMine, true);
    assert.ok(!Number.isNaN(Date.parse(reviews[0].updatedAt)));
  });
});

test("an edit validates its fields", async () => {
  await withApi(async (apiUrl) => {
    await postReview(apiUrl, "lia", {});
    const id = await reviewIdFor(apiUrl, "lia");
    for (const body of [
      { cleanliness: 9, busyness: "Low" },
      { cleanliness: 3, busyness: "Packed" },
      {
        cleanliness: 3,
        busyness: "Low",
        comment: "z".repeat(501)
      }
    ]) {
      const response = await changeReview(
        apiUrl,
        "PATCH",
        id,
        bearer("lia"),
        body
      );
      assert.equal(response.status, 400);
    }
  });
});

test("only the author can edit or delete; signed out is 401", async () => {
  await withApi(async (apiUrl, database) => {
    await postReview(apiUrl, "lia", {});
    const id = await reviewIdFor(apiUrl, "lia");
    const edit = { cleanliness: 1, busyness: "High" };
    assert.equal(
      (
        await changeReview(
          apiUrl,
          "PATCH",
          id,
          bearer("sam"),
          edit
        )
      ).status,
      403
    );
    assert.equal(
      (await changeReview(apiUrl, "DELETE", id, bearer("sam")))
        .status,
      403
    );
    assert.equal(
      (await changeReview(apiUrl, "PATCH", id, undefined, edit))
        .status,
      401
    );
    assert.equal(
      (await changeReview(apiUrl, "DELETE", id, undefined))
        .status,
      401
    );
    assert.equal(
      (
        await changeReview(
          apiUrl,
          "DELETE",
          9999,
          bearer("lia")
        )
      ).status,
      404
    );
    assert.equal(
      database
        .prepare("SELECT COUNT(*) AS n FROM reviews")
        .get().n,
      1
    );
  });
});

test("older reviews without an author cannot be edited or deleted", async () => {
  await withApi(async (apiUrl, database) => {
    insertLegacyReview(database);
    const { id } = database
      .prepare("SELECT id FROM reviews")
      .get();
    assert.equal(
      (await changeReview(apiUrl, "DELETE", id, bearer("lia")))
        .status,
      403
    );
  });
});

test("deleting the newest review falls back to the previous busyness", async () => {
  await withApi(async (apiUrl) => {
    await postReview(apiUrl, "lia", { busyness: "Low" });
    await new Promise((resolve) => setTimeout(resolve, 5));
    await postReview(apiUrl, "sam", { busyness: "High" });
    const samId = await reviewIdFor(apiUrl, "sam");
    const afterFirst = await (
      await changeReview(apiUrl, "DELETE", samId, bearer("sam"))
    ).json();
    assert.equal(afterFirst.bathroom.busyness, "Low");
    assert.equal(afterFirst.bathroom.reviewCount, 1);
    const liaId = await reviewIdFor(apiUrl, "lia");
    const afterAll = await (
      await changeReview(apiUrl, "DELETE", liaId, bearer("lia"))
    ).json();
    assert.equal(afterAll.bathroom.busyness, null);
    assert.equal(afterAll.bathroom.reviewCount, 0);
  });
});

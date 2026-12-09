const assert = require("node:assert/strict");
const test = require("node:test");
const jwt = require("jsonwebtoken");
const { createApiApp } = require("../src/app");
const {
  createDatabase,
  seedBathrooms
} = require("../src/db/database");
const {
  containsBlockedLanguage
} = require("../src/services/moderation");

const TOKEN_SECRET = "test-jwt-secret";
const bearer = (username) =>
  `Bearer ${jwt.sign({ username }, TOKEN_SECRET)}`;

async function withApi(callback, options = {}) {
  const database = createDatabase(":memory:");
  seedBathrooms(database, [
    { id: "b1", name: "West", building: "Union", demo: true }
  ]);
  const server = createApiApp(database, {
    tokenSecret: TOKEN_SECRET,
    ...options
  }).listen(0, "127.0.0.1");
  await new Promise((resolve) =>
    server.once("listening", resolve)
  );
  try {
    await callback(
      `http://127.0.0.1:${server.address().port}/api`
    );
  } finally {
    await new Promise((resolve) => server.close(resolve));
    database.close();
  }
}

test("blocked language: slurs and strong swears", () => {
  for (const text of [
    "this is fucking gross",
    "F U C K this",
    "what a sh1tty f*cking place",
    "absolute cunt",
    "go away fag"
  ]) {
    assert.equal(containsBlockedLanguage(text), true, text);
  }
});

test("allowed language: complaints and mild annoyance", () => {
  for (const text of [
    "Damn, out of soap again.",
    "This place sucks, gross floor, ugh.",
    "crap, the hand dryer is broken",
    "wtf, no paper towels. hell no",
    "nasty and disgusting, shit everywhere",
    "Scunthorpe is a town; class assessment; cocktail party"
  ]) {
    assert.equal(containsBlockedLanguage(text), false, text);
  }
});

test("reviews and reports reject blocked language", async () => {
  await withApi(async (apiUrl) => {
    const review = await fetch(
      `${apiUrl}/bathrooms/b1/reviews`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: bearer("lia")
        },
        body: JSON.stringify({
          installationId: "install-lia-0001",
          cleanliness: 2,
          busyness: "Low",
          comment: "fucking filthy"
        })
      }
    );
    assert.equal(review.status, 400);
    assert.match((await review.json()).error, /offensive/i);
    const report = await fetch(
      `${apiUrl}/bathrooms/b1/maintenance-reports`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          installationId: "install-lia-0001",
          category: "other",
          description: "who the fuck broke this"
        })
      }
    );
    assert.equal(report.status, 400);
    const ok = await fetch(
      `${apiUrl}/bathrooms/b1/maintenance-reports`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          installationId: "install-lia-0001",
          category: "supplies",
          description: "Ugh, damn soap is out again."
        })
      }
    );
    assert.equal(ok.status, 201);
  });
});

test("sign-in attempts are rate limited when RATE_LIMIT_AUTH is set", async () => {
  await withApi(
    async (apiUrl) => {
      const statuses = [];
      for (let i = 0; i < 4; i += 1) {
        const response = await fetch(`${apiUrl}/auth/login`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            username: "x",
            password: "wrong-pass"
          })
        });
        statuses.push(response.status);
      }
      assert.deepEqual(statuses.slice(0, 3), [401, 401, 401]);
      assert.equal(statuses[3], 429);
    },
    { rateLimits: { auth: 3, writes: 100 } }
  );
});

test("failed sign-ins never lock anyone out by default", async () => {
  await withApi(async (apiUrl) => {
    for (let i = 0; i < 25; i += 1) {
      const response = await fetch(`${apiUrl}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: "x",
          password: "wrong-pass"
        })
      });
      assert.equal(response.status, 401);
    }
  });
});

test("writes are rate limited per IP", async () => {
  await withApi(
    async (apiUrl) => {
      const statuses = [];
      for (let i = 0; i < 3; i += 1) {
        const response = await fetch(
          `${apiUrl}/bathrooms/b1/maintenance-reports`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              installationId: "install-lia-0001",
              category: "supplies",
              description: `Out of soap ${i}`
            })
          }
        );
        statuses.push(response.status);
      }
      assert.deepEqual(statuses, [201, 201, 429]);
      const read = await fetch(`${apiUrl}/bathrooms`);
      assert.equal(read.status, 200);
    },
    { rateLimits: { auth: 100, writes: 2 } }
  );
});

test("CORS allows the app's sites and localhost, not other sites", async () => {
  await withApi(async (apiUrl) => {
    const allowed = [
      "https://gray-island-04e78671e.5.azurestaticapps.net",
      "https://toilet-tracker-cal-poly.expo.app",
      "http://localhost:8081",
      "http://127.0.0.1:5173"
    ];
    for (const origin of allowed) {
      const response = await fetch(`${apiUrl}/health`, {
        headers: { Origin: origin }
      });
      assert.equal(
        response.headers.get("access-control-allow-origin"),
        origin
      );
    }
    const blocked = await fetch(`${apiUrl}/health`, {
      headers: { Origin: "https://evil.example.com" }
    });
    assert.equal(
      blocked.headers.get("access-control-allow-origin"),
      null
    );
    const noOrigin = await fetch(`${apiUrl}/health`);
    assert.equal(noOrigin.status, 200);
  });
});

test("extra allowed origins come from ALLOWED_ORIGINS", async () => {
  await withApi(
    async (apiUrl) => {
      const response = await fetch(`${apiUrl}/health`, {
        headers: { Origin: "https://teammate.example.com" }
      });
      assert.equal(
        response.headers.get("access-control-allow-origin"),
        "https://teammate.example.com"
      );
    },
    { allowedOrigins: "https://teammate.example.com" }
  );
});

test("starring favorites shares the write rate limit", async () => {
  await withApi(
    async (apiUrl) => {
      const statuses = [];
      for (let i = 0; i < 3; i += 1) {
        const response = await fetch(
          `${apiUrl}/me/favorites/b1`,
          {
            method: "PUT"
          }
        );
        statuses.push(response.status);
      }
      // Unauthenticated (401) until the limit, then 429.
      assert.deepEqual(statuses, [401, 401, 429]);
    },
    { rateLimits: { auth: 100, writes: 2 } }
  );
});

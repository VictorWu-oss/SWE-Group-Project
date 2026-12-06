const assert = require("node:assert/strict");
const test = require("node:test");
const { createApiApp } = require("../src/app");
const {
  decodePolyline
} = require("../src/routes/routingRoutes");

test("decodes Valhalla polyline-6 geometry", () => {
  assert.deepEqual(decodePolyline("??AA"), [
    { latitude: 0, longitude: 0 },
    { latitude: 0.000001, longitude: 0.000001 }
  ]);
});

test("walking route endpoint returns pedestrian geometry and instructions", async () => {
  const app = createApiApp(
    {},
    {
      routingFetch: async () => ({
        ok: true,
        json: async () => ({
          trip: {
            summary: { length: 0.12, time: 96.7 },
            legs: [
              {
                shape: "??AA",
                maneuvers: [
                  { instruction: "Walk north on Campus Way." }
                ]
              }
            ]
          }
        })
      })
    }
  );
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) =>
    server.once("listening", resolve)
  );
  const { port } = server.address();

  try {
    const response = await fetch(
      "http://127.0.0.1:" + port + "/api/routes/walking",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          origin: { latitude: 35.3, longitude: -120.66 },
          destination: { latitude: 35.31, longitude: -120.67 }
        })
      }
    );
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
      route: {
        coordinates: [
          { latitude: 0, longitude: 0 },
          { latitude: 0.000001, longitude: 0.000001 }
        ],
        distanceMeters: 120,
        durationSeconds: 97,
        instructions: ["Walk north on Campus Way."],
        steps: [
          {
            instruction: "Walk north on Campus Way.",
            type: 0,
            distanceMeters: 0,
            durationSeconds: 0,
            startIndex: 0,
            endIndex: 0
          }
        ]
      }
    });
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("walking route steps carry maneuver type, distance, time and shape range", async () => {
  const app = createApiApp(
    {},
    {
      routingFetch: async () => ({
        ok: true,
        json: async () => ({
          trip: {
            summary: { length: 0.3, time: 240 },
            legs: [
              {
                shape: "??AA",
                maneuvers: [
                  {
                    type: 2,
                    instruction: "Walk north.",
                    length: 0.1204,
                    time: 90.4,
                    begin_shape_index: 0,
                    end_shape_index: 3
                  },
                  { type: 15, length: 0.01 },
                  {
                    type: 10,
                    instruction: "Turn right onto Via Carta.",
                    length: 0.18,
                    time: 140,
                    begin_shape_index: 3,
                    end_shape_index: 9
                  },
                  {
                    type: 4,
                    instruction: "You have arrived.",
                    length: 0,
                    time: 0,
                    begin_shape_index: 9,
                    end_shape_index: 9
                  }
                ]
              }
            ]
          }
        })
      })
    }
  );
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) =>
    server.once("listening", resolve)
  );
  try {
    const response = await fetch(
      "http://127.0.0.1:" +
        server.address().port +
        "/api/routes/walking",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          origin: { latitude: 35.3, longitude: -120.66 },
          destination: { latitude: 35.31, longitude: -120.67 }
        })
      }
    );
    const { route } = await response.json();
    assert.deepEqual(route.steps, [
      {
        instruction: "Walk north.",
        type: 2,
        distanceMeters: 120,
        durationSeconds: 90,
        startIndex: 0,
        endIndex: 3
      },
      {
        instruction: "Turn right onto Via Carta.",
        type: 10,
        distanceMeters: 180,
        durationSeconds: 140,
        startIndex: 3,
        endIndex: 9
      },
      {
        instruction: "You have arrived.",
        type: 4,
        distanceMeters: 0,
        durationSeconds: 0,
        startIndex: 9,
        endIndex: 9
      }
    ]);
    assert.deepEqual(route.instructions, [
      "Walk north.",
      "Turn right onto Via Carta.",
      "You have arrived."
    ]);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

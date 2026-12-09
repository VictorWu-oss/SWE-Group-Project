const cors = require("cors");
const express = require("express");
const { rateLimit } = require("express-rate-limit");
const {
  createBathroomRouter
} = require("./routes/bathroomRoutes");
const {
  createRoutingRouter
} = require("./routes/routingRoutes");
const { createAuthRouter } = require("./routes/authRoutes");
const { createMeRouter } = require("./routes/meRoutes");
const {
  createOptionalUser,
  createRequireUser
} = require("./auth/authMiddleware");

function createApiApp(
  database,
  {
    adminToken = process.env.ADMIN_API_TOKEN,
    adminName = process.env.ADMIN_DISPLAY_NAME ||
      "authorized administrator",
    routingFetch,
    tokenSecret = process.env.JWT_SECRET,
    allowedOrigins = process.env.ALLOWED_ORIGINS,
    adminUsernames = process.env.ADMIN_USERNAMES,
    rateLimits = {}
  } = {}
) {
  const requireUser = createRequireUser(tokenSecret);
  const optionalUser = createOptionalUser(tokenSecret);
  // Admin accounts (can delete any review or report) are listed by username
  // in ADMIN_USERNAMES, e.g. "admin". No credentials live in code.
  const admins = new Set(
    String(adminUsernames || "")
      .split(",")
      .map((name) => name.trim())
      .filter(Boolean)
  );
  const isAdmin = (username) =>
    Boolean(username) && admins.has(username);
  const app = express();
  // Render (and most hosts) put one proxy in front of the app; trust it so
  // rate limits apply to each visitor's IP, not the proxy's.
  app.set("trust proxy", 1);
  app.use(cors({ origin: createOriginCheck(allowedOrigins) }));

  // Per-IP limits: sign-in/sign-up/account deletion are tight (password
  // guessing); writes are looser. Reads are not limited.
  const tooMany = (message) => ({
    windowMs: 15 * 60 * 1000,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    message: { error: message }
  });
  // Sign-in, sign-up and account deletion are not limited by default, so
  // nobody is locked out after mistyping a password. Set RATE_LIMIT_AUTH
  // (requests per IP per 15 minutes) to turn a limit back on.
  const authLimit =
    rateLimits.auth ??
    (Number(process.env.RATE_LIMIT_AUTH) || 0);
  const authLimiter =
    authLimit > 0
      ? rateLimit({
          ...tooMany(
            "Too many sign-in attempts. Try again in 15 minutes."
          ),
          limit: authLimit
        })
      : (_request, _response, next) => next();
  const writeLimiter = rateLimit({
    ...tooMany(
      "Too many changes in a short time. Try again in a few minutes."
    ),
    limit:
      rateLimits.writes ??
      (Number(process.env.RATE_LIMIT_WRITES) || 30)
  });
  app.use(
    [
      "/api/auth/login",
      "/api/auth/signup",
      "/api/auth/account"
    ],
    (request, response, next) =>
      request.method === "POST" || request.method === "DELETE"
        ? authLimiter(request, response, next)
        : next()
  );
  app.use(
    ["/api/bathrooms", "/api/me/favorites"],
    (request, response, next) =>
      request.method === "GET"
        ? next()
        : writeLimiter(request, response, next)
  );
  app.use(express.json({ limit: "16kb" }));
  app.get("/api/health", (_request, response) =>
    response.json({ status: "ok" })
  );
  app.use(
    "/api/auth",
    createAuthRouter(database, {
      tokenSecret,
      requireUser,
      isAdmin
    })
  );
  app.use("/api/me", createMeRouter(database, { requireUser }));
  app.use(
    "/api/bathrooms",
    createBathroomRouter(database, {
      adminToken,
      adminName,
      requireUser,
      optionalUser,
      isAdmin
    })
  );
  app.use("/api/routes", createRoutingRouter({ routingFetch }));
  app.use((error, _request, response, _next) => {
    if (error instanceof SyntaxError && "body" in error) {
      return response
        .status(400)
        .json({ error: "Request body must be valid JSON." });
    }
    console.error(error);
    return response.status(500).json({
      error: "The server could not complete the request."
    });
  });
  return app;
}

// Browsers may call the API only from the app's own sites and local
// development. Requests without an Origin header (the phone app, curl,
// server-to-server) are not browser cross-site requests and are allowed.
const defaultOrigins = [
  "https://gray-island-04e78671e.5.azurestaticapps.net",
  "https://toilet-tracker-cal-poly.expo.app"
];

function createOriginCheck(extraOrigins = "") {
  const allowed = new Set([
    ...defaultOrigins,
    ...String(extraOrigins || "")
      .split(",")
      .map((origin) => origin.trim())
      .filter(Boolean)
  ]);
  return (origin, callback) => {
    if (
      !origin ||
      allowed.has(origin) ||
      /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)
    ) {
      return callback(null, origin || true);
    }
    return callback(null, false);
  };
}

module.exports = { createApiApp, createOriginCheck };

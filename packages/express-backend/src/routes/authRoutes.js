const bcrypt = require("bcryptjs");
const express = require("express");
const { signAccessToken } = require("../auth/token");
const { isUniqueConstraintError } = require("../db/database");
const { deleteAccount } = require("../services/accountService");

const INVALID_CREDENTIALS = {
  error: "Invalid username or password."
};
const USERNAME_PATTERN = /^[A-Za-z0-9._-]{3,32}$/;
const PASSWORD_MINIMUM_LENGTH = 8;
const PASSWORD_MAXIMUM_LENGTH = 128;
const PASSWORD_HASH_ROUNDS = 12;

// A real bcrypt hash of a random string. Comparing against it when the
// username doesn't exist keeps the response time similar either way, so
// timing can't reveal which usernames are registered.
const DUMMY_HASH =
  "$2a$10$8TSa75dpr2Gq/cKYgPmkROGGZypVb3eeBzrer6npJgdGcrvHYTPBe";

function createAuthRouter(
  database,
  {
    tokenSecret,
    requireUser = (_request, _response, next) => next(),
    isAdmin = () => false
  }
) {
  const router = express.Router();

  // GET /api/auth/me — who is signed in (and whether they are an admin).
  router.get("/me", requireUser, (request, response) =>
    response.json({
      user: {
        username: request.user.username,
        isAdmin: isAdmin(request.user.username)
      }
    })
  );

  // DELETE /api/auth/account  body: { username, password }
  router.delete(
    "/account",
    requireUser,
    async (request, response, next) => {
      try {
        await deleteAccount(
          database,
          request.user.username,
          request.body
        );
        return response.json({ deleted: true });
      } catch (error) {
        if (error.statusCode)
          return response
            .status(error.statusCode)
            .json({ error: error.message });
        return next(error);
      }
    }
  );

  // POST /api/auth/signup  body: { username, password }
  router.post("/signup", async (request, response, next) => {
    if (!tokenSecret) {
      return response
        .status(503)
        .json({ error: "Sign-in is not configured." });
    }

    const credentials = validateCredentials(request.body);
    if (credentials.error)
      return response.status(400).json(credentials.error);

    const { username, password } = credentials;
    if (
      database
        .prepare("SELECT 1 FROM users WHERE username = ?")
        .get(username)
    ) {
      return response.status(409).json({
        error: "That username is already registered."
      });
    }

    try {
      const passwordHash = await bcrypt.hash(
        password,
        PASSWORD_HASH_ROUNDS
      );
      database
        .prepare(
          "INSERT INTO users (username, password_hash, created_at) VALUES (?, ?, ?)"
        )
        .run(username, passwordHash, new Date().toISOString());
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        return response.status(409).json({
          error: "That username is already registered."
        });
      }
      return next(error);
    }

    return response.status(201).json({
      token: signAccessToken(username, tokenSecret),
      user: { username }
    });
  });

  // POST /api/auth/login  body: { username, password }
  router.post("/login", async (request, response) => {
    if (!tokenSecret) {
      return response
        .status(503)
        .json({ error: "Sign-in is not configured." });
    }

    const { username, password } = request.body || {};
    if (
      typeof username !== "string" ||
      typeof password !== "string" ||
      !username.trim() ||
      !password
    ) {
      return response
        .status(400)
        .json({ error: "Username and password are required." });
    }

    const user = database
      .prepare(
        "SELECT username, password_hash FROM users WHERE username = ?"
      )
      .get(username.trim());

    // Same 401 whether the username or the password is wrong.
    const matched = await bcrypt.compare(
      password,
      user ? user.password_hash : DUMMY_HASH
    );
    if (!user || !matched) {
      return response.status(401).json(INVALID_CREDENTIALS);
    }

    return response.json({
      token: signAccessToken(user.username, tokenSecret),
      user: { username: user.username }
    });
  });

  return router;
}

function validateCredentials(input) {
  if (
    typeof input !== "object" ||
    input === null ||
    Array.isArray(input)
  ) {
    return {
      error: { error: "Username and password are required." }
    };
  }
  const { username, password } = input;
  if (
    typeof username !== "string" ||
    !USERNAME_PATTERN.test(username.trim())
  ) {
    return {
      error: {
        error:
          "Username must be 3 to 32 letters, numbers, dots, underscores, or hyphens."
      }
    };
  }
  if (
    typeof password !== "string" ||
    password.length < PASSWORD_MINIMUM_LENGTH ||
    password.length > PASSWORD_MAXIMUM_LENGTH
  ) {
    return {
      error: {
        error:
          "Password must contain between 8 and 128 characters."
      }
    };
  }
  return { username: username.trim(), password };
}

module.exports = { createAuthRouter };

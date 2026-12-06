# Persistent production data with Turso — design

**Approved:** 2026-12-06 (short design, small change)

## Intent

Accounts, ratings and maintenance reports on the hosted API must survive
redeploys and restarts. Render's free plan has no persistent disk, so the
SQLite file is wiped on every deploy (every merge, now that CD is on).
Everything must stay free; local development must not need an account.

## Goals / non-goals

- Goal: when `TURSO_DATABASE_URL` (and `TURSO_AUTH_TOKEN`) are set, the API
  stores data in a hosted Turso (libSQL) database.
- Goal: without them (teammates, CI, tests), behavior is unchanged: local
  SQLite file via `node:sqlite`.
- Non-goal: async rewrite, Postgres, data migration from the old Render file
  (it is wiped anyway).
- Anti-goal: committing or logging the Turso token.

## Approaches considered

1. **Swap the driver to the synchronous `libsql` package for production
   (chosen).** `libsql` aims to be better-sqlite3 compatible and connects to a
   remote Turso URL with an auth token; the codebase already uses the same
   synchronous `prepare/get/all/run/exec` shape. Smallest change. Cost: each
   query is a blocking network round-trip (fine at class-project traffic).
2. Async `@libsql/client` rewrite — cleaner, but touches every route, service
   and test.
3. Postgres (Neon/Render) — async rewrite plus SQL dialect changes; Render's
   free Postgres expires after 30 days.

## Design

- `selectDatabaseTarget(env)` (pure) returns `{ kind: "turso", url,
  authToken }` when `TURSO_DATABASE_URL` is set, else `{ kind: "file", path }`
  (`DATABASE_PATH` or the default file).
- `createDatabase(path, { driver })`: `node:sqlite` for files (unchanged);
  `libsql` for Turso (and, for tests, a `driver: "libsql"` option on a local
  path or `:memory:`). For Turso, skip `mkdir` and `PRAGMA journal_mode`.
- A thin wrapper removes the `_metadata` key that `libsql` adds to `get()`
  rows, so API responses and assertions are identical across drivers.
- `isUniqueConstraintError(error)` recognizes duplicates from both drivers
  (`node:sqlite`: `ERR_SQLITE_*` + "UNIQUE constraint failed"; `libsql`:
  `SQLITE_CONSTRAINT_UNIQUE` / raw code 2067). Used by auth sign-up and
  reviews.
- Spike (2026-12-06): the full backend suite on `libsql` (file mode) passed
  45/46; the one failure was the `_metadata` key.

## Left to the builder

Wrapper shape; test file names; README wording. Remote Turso behavior is
verified after the user creates the database and sets the Render env vars.

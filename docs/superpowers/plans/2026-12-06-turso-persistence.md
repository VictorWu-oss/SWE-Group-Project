# Turso persistence Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Hosted API stores data in Turso when `TURSO_DATABASE_URL` is set; local SQLite otherwise.

**Architecture:** Pure target selection + driver switch inside `packages/express-backend/src/db/database.js`; `libsql` (sync, better-sqlite3-like) for Turso, `node:sqlite` for files; shared unique-violation helper.

**Tech Stack:** Node 22, node:sqlite, libsql, node:test.

**Spec:** docs/superpowers/specs/2026-12-06-turso-persistence-design.md

## Global Constraints

- Node 22.13+; backend stays CommonJS.
- No secrets in code, logs, README or tests.
- `npm run lint && npm run build && npm test` green at the repo root.

## Review Focus

- Turso env set but token missing → clear startup error, not a silent local fallback.
- `_metadata` never reaches JSON responses (any `get()` row).
- Duplicate sign-up / duplicate review via the DB constraint path → 409, both drivers.
- Local/CI runs without TURSO vars → exactly today's behavior (node:sqlite file).
- Turso path skips filesystem work (`mkdir`, WAL pragma).

---

### Task 1: Target selection and libsql driver

**Files:** Modify `packages/express-backend/src/db/database.js`, `packages/express-backend/package.json`; Test `packages/express-backend/tests/database.test.js`

**Interfaces — Produces:** `selectDatabaseTarget(env) -> {kind:"file",path} | {kind:"turso",url,authToken}`; `createDatabase(path?, {driver?: "node"|"libsql", authToken?})`; `openDatabaseFromEnv(env)`.

- [ ] Step 1: Failing tests — `selectDatabaseTarget({})` → file default; `{DATABASE_PATH:"x.db"}` → file x.db; `{TURSO_DATABASE_URL:"libsql://a", TURSO_AUTH_TOKEN:"t"}` → turso; URL without token → throws /TURSO_AUTH_TOKEN/. `createDatabase(":memory:", {driver:"libsql"})` + `seedBathrooms` → a `get()` row has no `_metadata` key.
- [ ] Step 2: Run `node --test tests/database.test.js` → FAIL (not exported).
- [ ] Step 3: Implement; `npm install libsql -w express-backend`.
- [ ] Step 4: Run → PASS; full backend suite PASS.
- [ ] Step 5: Commit.

### Task 2: Driver-neutral unique-constraint detection

**Files:** Modify `src/db/database.js`, `src/routes/authRoutes.js`, `src/services/reviewService.js`; Test `tests/database.test.js`

**Interfaces — Produces:** `isUniqueConstraintError(error) -> boolean`.

- [ ] Step 1: Failing tests — real duplicate insert errors from node:sqlite and libsql both → true; a non-unique error → false.
- [ ] Step 2: Run → FAIL.
- [ ] Step 3: Implement; use it in authRoutes and reviewService.
- [ ] Step 4: Run backend suite → PASS.
- [ ] Step 5: Commit.

### Task 3: Server wiring, docs

**Files:** Modify `src/server.js`, `packages/express-backend/.env.example`, `README.md`

- [ ] Step 1: `server.js` uses `openDatabaseFromEnv(process.env)`; logs which kind (never the token).
- [ ] Step 2: README Deployment: Turso env vars on Render, how to create the DB/token; .env.example documents the optional vars.
- [ ] Step 3: Root `npm run lint && npm run build && npm test` → PASS; commit.

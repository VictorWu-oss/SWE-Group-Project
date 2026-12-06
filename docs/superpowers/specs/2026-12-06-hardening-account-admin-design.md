# Hardening, account panel, admin, dark mode, report resolution — design

**Approved:** 2026-12-06 (requirements from the user; calls below)

## Requirements and calls

| Area | Decision |
|---|---|
| Rate limiting | `express-rate-limit`; auth (login/signup/account delete) 10 requests / 15 min / IP; writes (reviews, reports, resolve, deletes) 30 / 15 min / IP; `trust proxy` 1 for Render. Limits injectable for tests. |
| Keep API awake | Scheduled GitHub Action pings `/api/health` every 10 min (repo is public: Actions minutes are free). |
| CORS | Allow the Azure site, the EAS site, and `http://localhost:*` / `http://127.0.0.1:*`; extra origins via `ALLOWED_ORIGINS`. Requests without an Origin (phones, curl) are allowed. Disallowed browser origins get no CORS headers. |
| Profanity | Block slurs/hate terms and strong swears (f-word family, sexual terms) in review comments and report descriptions → 400. Allow complaint words (damn, crap, hell, sucks, gross, ugh, wtf, nasty, disgusting, shit). Word-boundary matching so "Scunthorpe"-style substrings pass. |
| Account panel | "Signed in as X" (+ Admin badge), Appearance (System/Light/Dark), My reviews, My reports, Sign out, Delete account. |
| Delete account | Re-enter username + password; deletes the account and its reviews; reports stay but lose the reporter's name; busyness recomputed for affected bathrooms. |
| Reports | Store `reporter_username` when signed in. Any signed-in user can **Mark resolved** (records who/when). Open = red card, resolved = green card with resolved timestamp. |
| Admin | Usernames in `ADMIN_USERNAMES` (Render: `admin`). Admin can delete any review and any report. The account is created by the user with a strong password; no credentials in code. |
| Dark mode | Light/dark palettes; follows the device by default, manual override saved on the device. Map tiles darkened with a CSS filter in dark mode. |
| E2E | Playwright in CI (new `e2e` job): builds the web app, runs the API on a temp DB, drives sign up → review → edit/delete, report → resolve, account page, dark mode, CORS rejection. |

## API additions

- `GET /api/auth/me` → `{ user: { username, isAdmin } }` (requires sign-in).
- `GET /api/me/reviews`, `GET /api/me/reports` (requires sign-in).
- `DELETE /api/auth/account` body `{ username, password }`.
- `POST /api/bathrooms/:id/maintenance-reports/:reportId/resolve` (signed in).
- `DELETE /api/bathrooms/:id/maintenance-reports/:reportId` (admin).
- Review list gains `canDelete` (author or admin); review DELETE allows admin.
- Report objects gain `reporterUsername`? No — not public. They gain `resolvedAt`, `resolvedBy` and `canDelete`.

## Non-goals

Seed data (later), password change, email, moderation queue.

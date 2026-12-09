# Mobile bathroom API contract

The mobile app calls the Express API at `EXPO_PUBLIC_API_URL` (default
`http://localhost:3000/api`). The current API is account-free. Review
identification uses an anonymous installation ID stored by the client; it is
not authentication and does not prove one person submitted only one review.

## Bathroom summary

Every successful list, details, and review response uses the following shape:

| Field | Type | Meaning |
|---|---|---|
| `id` | string | Stable bathroom identifier |
| `name` | string | Bathroom name |
| `building` | string | Building label |
| `latitude` | number or `null` | Decimal-degree latitude; `null` disables map pin/directions |
| `longitude` | number or `null` | Decimal-degree longitude; `null` disables map pin/directions |
| `demo` | boolean | `true` means demo/unverified location data |
| `averageCleanliness` | number from 1–5 or `null` | Mean of saved cleanliness reports, rounded to one decimal |
| `reviewCount` | non-negative integer | Number of saved reports |
| `busyness` | `Low`, `Medium`, `High`, or `null` | Latest community busyness report |
| `busynessReportedAt` | ISO timestamp or `null` | Time of the latest busyness report |
| `busynessStatus` | `unknown`, `current`, or `stale` | `current` means reported within 24 hours; future/invalid timestamps are unknown |
| `reviewedToday` | boolean | Whether this installation submitted today in the LA calendar |
| `restroomType` | `single-stall`, `multi-stall`, or `null` | Unknown until entered by an authorized directory editor |
| `openIssues` | Array of `{ id, category, description, status, createdAt }` | Open or in-progress maintenance reports, newest first; `[]` when none. The app marks these bathrooms red. |
| `amenities` | object or `null` | Tri-state fields: `babyChanging`, `menstrualProducts`, `hooks`, `shelves`. A directory value wins; otherwise the majority of user reports; ties and no reports are `null` (unknown). `null` object when nothing is known |
| `accessibility` | object or `null` | Tri-state fields: `wheelchairAccessible`, `grabBars`, `accessibleSink`, `stepFreeRoute`; same rules as `amenities`; unknown is not false |
| `featureReports` | object | Yes/no tallies from signed-in users, keyed by feature, e.g. `{ "hooks": { "yes": 2, "no": 1 } }`; only features with reports appear; `{}` when none |
| `hours` | weekly object or `null` | Days `sun` through `sat`; `null` means unknown, `[]` means explicitly closed, intervals use local `HH:MM` and support overnight closing |
| `timezone` | IANA timezone or `null` | Bathroom's local timezone for operating hours |
| `openStatus` | `open`, `closed`, or `unknown` | Calculated only from verified hours using the bathroom's local timezone |
| `indoorDirections` | string or `null` | Verified building/entrance instructions |
| `directoryVerified` | boolean | Only set by an authorized directory update |
| `verificationSource` | string or `null` | Source recorded with the last directory review |
| `verifiedAt` | ISO timestamp or `null` | Time of current verification |
| `verifiedBy` | string or `null` | Server-configured administrator display name |

Identity fields are required. Coordinates can be unknown. The mobile client accepts omitted
aggregate/status fields for compatibility: averages, busyness and timestamp
become `null`; count becomes `0`; `reviewedToday` becomes `false`; missing
`demo` becomes `true` so older responses are not accidentally presented as
verified locations. Present but malformed fields cause a visible response
error, not a successful empty result.

The discovery screen combines loaded summaries by average cleanliness `4+`,
fresh latest busyness (`Low`, `Medium`, or `High`), verified restroom type,
and accessibility and amenities that are `true` (from the directory or the
majority of user reports). Combined filters use AND semantics; fields with `null`/unknown
values never match. Stale busyness is older than 24 hours and does not match an
active busyness filter. Sorting supports recommended (distance when opted-in,
otherwise name), name, distance, and rating. The same filtered records are
used by the map and list.

All bathroom locations and directory attributes begin unverified. Missing hours
are `unknown`, never assumed open. `openStatus` is calculated by the API only
when the directory record is verified and its schedule/timezone are valid.
Hours come from Cal Poly's all-gender restroom list for verified records only.
No campus amenities or accessibility source has been imported; those fields
come from user reports (see the last section).

## Routes

### `POST /auth/signup`

Required JSON request:

```json
{ "username": "new.user", "password": "a-secure-password" }
```

Usernames must match `^[A-Za-z0-9._-]{3,32}$`; passwords must contain 8–128
characters. Passwords are bcrypt-hashed before they are stored, and neither a
password nor a hash is returned to the client.

| Status | Response |
|---|---|
| `201` | `{ "token": "<signed JWT>" }` |
| `400` | `{ "error": "<credential validation message>" }` |
| `409` | `{ "error": "That username is already registered." }` |
| `503` | `{ "error": "Sign-in is not configured." }` when `JWT_SECRET` is unset |

### `GET /bathrooms?installationId=<id>&search=<text>`

Both query parameters are optional. `installationId` controls
`reviewedToday`; `search` performs a case-insensitive substring match against
the bathroom name or building. Search is optional, whitespace is trimmed, and
an empty search returns the full directory.

**200**

```json
{ "bathrooms": [{ "id": "demo-university-union", "name": "Demo Bathroom 01", "building": "University Union", "latitude": 35.3002, "longitude": -120.6608, "demo": true, "averageCleanliness": null, "reviewCount": 0, "busyness": null, "busynessReportedAt": null, "reviewedToday": false }] }
```

No matches are a successful empty result:

```json
{ "bathrooms": [] }
```

### `GET /bathrooms/:bathroomId?installationId=<id>`

Returns `{ "bathroom": <BathroomSummary> }` with `200`, or
`{ "error": "Bathroom not found." }` with `404`.

### `POST /bathrooms/:bathroomId/reviews`

Required JSON request:

Requires `Authorization: Bearer <JWT>`.

```json
{
  "installationId": "tt-example-installation-id",
  "cleanliness": 4,
  "busyness": "Medium",
  "comment": "Clean, soap stocked.",
  "anonymous": false
}
```

`cleanliness` must be an integer from 1 through 5. `busyness` must be exactly
`Low`, `Medium`, or `High`. `installationId` must match
`^[A-Za-z0-9._:-]{8,128}$`. `comment` is optional text (trimmed; blank means
none; at most 500 characters). `anonymous` is an optional boolean (default
`false`) that hides the author's username from other people. The bathroom ID
comes from the URL; the author is the signed-in user.

| Status | Response |
|---|---|
| `201` | `{ "bathroom": <updated BathroomSummary> }` |
| `400` | `{ "error": "<validation message>" }`, including malformed JSON |
| `404` | `{ "error": "Bathroom not found." }` |
| `409` | `{ "error": "You've already submitted today's review for this bathroom." }` |
| `500` | `{ "error": "The server could not complete the request." }` |

The backend enforces one review per installation, bathroom, and
`America/Los_Angeles` calendar day with a SQLite unique constraint. A successful
response contains the refreshed aggregate and `reviewedToday` status. Busyness
is a community report with a timestamp, not live occupancy.

### `GET /bathrooms/:bathroomId/reviews`

Public; an optional `Authorization: Bearer <JWT>` marks the viewer's own
reviews (an invalid token is treated as signed out). Returns `200`:

```json
{
  "reviews": [
    {
      "id": 12,
      "username": "lia",
      "anonymous": false,
      "demo": false,
      "cleanliness": 4,
      "busyness": "Medium",
      "comment": "Clean, soap stocked.",
      "createdAt": "2026-12-06T20:00:00.000Z",
      "updatedAt": null,
      "isMine": true
    }
  ]
}
```

Newest first. `username` is `null` for anonymous reviews and for reviews saved
before usernames were recorded. `demo` is `true` for seeded sample reviews,
which the app labels "Demo review"; they count toward `averageCleanliness` and
`reviewCount` like any review. `404` for an unknown bathroom.

### `PATCH /bathrooms/:bathroomId/reviews/:reviewId?installationId=<id>`

Author only (`401` signed out, `403` someone else's or a legacy review, `404`
missing). Body: `cleanliness`, `busyness`, `comment`, `anonymous` (same rules
as creating). Returns `{ "bathroom": <updated BathroomSummary> }`.

### `DELETE /bathrooms/:bathroomId/reviews/:reviewId?installationId=<id>`

Author only (same errors). Returns `{ "bathroom": <updated BathroomSummary> }`.
Busyness falls back to the newest remaining review, or none.

### `PATCH /bathrooms/:bathroomId/directory`

Requires `Authorization: Bearer <ADMIN_API_TOKEN>`. The server returns `503`
when no administrator token is configured and `401` for missing/invalid
credentials. This credential is server-side only and must never be embedded in
the mobile application.

The JSON body requires `verified` (boolean) and `source` (3–300 characters).
Optional fields may update the name, building, nullable coordinates, restroom
type, tri-state amenities/accessibility, local timezone and weekly hours,
and indoor directions. Example:

```json
{
  "verified": true,
  "source": "Facilities inspection, ticket FM-123",
  "latitude": null,
  "longitude": null,
  "restroomType": "single-stall",
  "amenities": {
    "babyChanging": true,
    "menstrualProducts": null,
    "hooks": false,
    "shelves": null
  },
  "accessibility": {
    "wheelchairAccessible": true,
    "grabBars": true,
    "accessibleSink": null,
    "stepFreeRoute": null
  },
  "timezone": "America/Los_Angeles",
  "hours": {
    "sun": [],
    "mon": [{"open": "08:00", "close": "22:00"}],
    "tue": [{"open": "08:00", "close": "22:00"}],
    "wed": [{"open": "08:00", "close": "22:00"}],
    "thu": [{"open": "08:00", "close": "22:00"}],
    "fri": [{"open": "08:00", "close": "22:00"}],
    "sat": null
  },
  "indoorDirections": "Second floor, east entrance"
}
```

For each weekday, `null` means unknown, `[]` means confirmed closed, and
intervals with `close` earlier than `open` continue overnight. A valid IANA
timezone is required when a schedule is supplied. The admin name comes from
`ADMIN_DISPLAY_NAME`; verification dates are assigned by the API. Setting
`verified: false` clears current verifier/date and marks the record demo or
unverified. Re-seeding updates names/coordinates only while an entry is
unverified and never removes reviews.

### `GET /bathrooms/:bathroomId/maintenance-reports`

Returns up to 50 reports for that bathroom, newest first. Public response
records include their category, description, workflow status, and timestamps,
but not the submitter's installation ID.

### `POST /bathrooms/:bathroomId/maintenance-reports`

Request: `{ "installationId": "tt-example-installation-id", "category": "fixture", "description": "Sink faucet is leaking." }`.
Categories are `cleanliness`, `supplies`, `fixture`, `accessibility`,
`safety`, and `other`; descriptions must be 5–500 characters. A successful
submission returns `201` with a report in `open` status. Reports are user
submissions, not confirmed maintenance events.

### `PATCH /bathrooms/maintenance-reports/:reportId`

Requires the administrator bearer token. The request body is
`{ "status": "in_progress" }`. Allowed statuses are `open`, `in_progress`,
`resolved`, and `dismissed`. The API assigns the update time and configured
administrator name; unauthenticated management is not available.

## Fixtures

- [`bathrooms-list.json`](./fixtures/bathrooms-list.json): normal list.
- [`bathrooms-empty.json`](./fixtures/bathrooms-empty.json): no search matches.
- [`bathroom-missing-optionals.json`](./fixtures/bathroom-missing-optionals.json):
  compatibility shape with optional fields omitted.

## Accounts, admin and report resolution

All of these need `Authorization: Bearer <JWT>` unless noted.

| Endpoint | Purpose | Responses |
|---|---|---|
| `GET /auth/me` | Who is signed in | `200 { "user": { "username", "isAdmin" } }`, `401` |
| `GET /me/reviews` | Your reviews (incl. anonymous), newest first, with `bathroomName` | `200 { "reviews": [...] }`, `401` |
| `GET /me/reports` | Reports you sent while signed in, with `bathroomName` | `200 { "reports": [...] }`, `401` |
| `GET /me/favorites` | Your starred bathroom ids, oldest star first | `200 { "favorites": ["id", ...] }`, `401` |
| `PUT /me/favorites/:bathroomId` | Star a bathroom (starring twice is harmless) | `200 { "favorites": [...] }`, `401`, `404` unknown bathroom |
| `DELETE /me/favorites/:bathroomId` | Un-star a bathroom | `200 { "favorites": [...] }`, `401` |
| `DELETE /auth/account` body `{ "username", "password" }` | Delete your account, reviews and favorites (reports stay, unnamed) | `200 { "deleted": true }`, `400` wrong username, `401` wrong password/signed out |
| `POST /bathrooms/:id/maintenance-reports/:reportId/resolve` | Any signed-in user marks a report resolved | `200 { "report" }` with `status: "resolved"`, `resolvedAt`, `resolvedBy`; `401`; `404` |
| `DELETE /bathrooms/:id/maintenance-reports/:reportId` | Admin deletes a report | `200 { "deleted": true }`, `401`, `403` not admin, `404` |
| `DELETE /bathrooms/:id/reviews/:reviewId` | Author **or admin** deletes a review | as above; admins cannot edit others' reviews (`PATCH` → `403`) |

Report objects now include `resolvedAt`, `resolvedBy` and `canDelete` (true
for admins). Review list items include `canDelete` (author or admin).
`POST /bathrooms/:id/maintenance-reports` accepts an optional sign-in to link
the report to the reporter. Review comments and report descriptions with
slurs or strong swearing return `400`. Rate-limited requests return `429`.

## Amenity and accessibility reports

Signed-in users (Bearer token) report what they found at a restroom. Each user
keeps one current answer per feature; the bathroom shows the majority answer,
and ties stay unknown. A value set through the admin directory update wins over
user answers. Deleting an account deletes that user's answers.

`GET /api/bathrooms/:bathroomId/feature-reports` returns the caller's own
answers: `{ "mine": { "hooks": true, "grabBars": false } }`.

`PUT /api/bathrooms/:bathroomId/feature-reports?installationId=...` with body:

```json
{ "features": { "hooks": true, "grabBars": false, "shelves": null } }
```

Allowed features are the four `amenities` and four `accessibility` fields.
`true` means present, `false` means not present, and `null` clears the caller's
answer. The response is `{ "bathroom": <summary>, "mine": { ... } }`. Errors:
`400` for an empty body, an unknown feature or a non-boolean value; `401`
without a token; `404` for an unknown bathroom.


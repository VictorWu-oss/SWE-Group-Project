# ToiletTracker — Software Requirements Document (SRD)

CSC 3100, Fall 2026 · Team: Victor Wu, Justin Tran, Gavin Luong, Aaliyah Kelly
Last updated: 2026-12-10

## 1. Introduction

### 1.1 Purpose

This document describes what ToiletTracker does, who it is for, and the
requirements it meets. It collects the product vision, user stories and
requirements produced during the semester in one place, and links to the
architecture and design documents in this repository.

### 1.2 Product description

ToiletTracker is a mobile and web app for finding bathrooms on the Cal Poly SLO
campus. Students, staff and visitors can search a map of campus restrooms,
filter by what they need (single-stall or all-gender, wheelchair accessible,
baby changing, free menstrual products, open now), see cleanliness and
busyness ratings from other users, and get walking directions that continue
inside the building to the right floor and room. Signed-in users rate
restrooms, report maintenance issues, star favorites and confirm amenities.
An admin account can moderate reviews and reports.

### 1.3 Scope

In scope: Cal Poly SLO campus restrooms, including lactation rooms and free
menstrual product locations from official Cal Poly lists; iPhone, Android and
web from one codebase.

Out of scope (future work): 3D building maps, real-time occupancy sensors,
push notifications, and text chat.

### 1.4 Definitions

| Term | Meaning |
|---|---|
| Verified | A restroom or attribute confirmed from an official Cal Poly source (restroom list, all-gender restroom map, floor plans, Facilities lists). |
| Demo | Sample data shown for demonstration; labeled as such in the app. |
| Unknown | No verified value. The app shows "Unknown" and never presents it as "No". |
| Installation ID | An anonymous per-device ID used to limit one rating per restroom per day. |

## 2. Overall description

### 2.1 Users

| User | Needs |
|---|---|
| Student / visitor (anonymous) | Find the nearest suitable restroom quickly, see if it is open, clean and not busy, and get there. |
| Signed-in user | Everything above, plus rate restrooms, report problems, save favorites, confirm amenities, see and delete their own contributions. |
| Admin | Remove inappropriate reviews and reports; update maintenance report status. |

### 2.2 Operating environment

- iPhone and Android (Expo / React Native) and modern desktop and mobile
  browsers (Expo web build).
- Backend: Node.js / Express API on Render; Turso (hosted SQLite) database.
- Map data: OpenStreetMap tiles; walking routes from Valhalla (OpenStreetMap).

### 2.3 Constraints

- Free hosting tiers only (Render free plan sleeps after 15 minutes idle).
- No secrets in the repository; credentials live in hosting environment
  settings.
- Only official sources may mark a restroom or attribute as verified.

## 3. User stories

1. **Find a bathroom.** As a student, I want to see nearby bathrooms on a map
   and in a list, so that I can find the closest one quickly.
2. **Filter by need.** As a student with specific needs, I want to filter by
   restroom type, accessibility and amenities, so that I only see bathrooms
   that work for me.
3. **Rate a bathroom.** As a signed-in user, I want to rate cleanliness and
   busyness, so that others know what to expect.
4. **Report a problem.** As a signed-in user, I want to report a maintenance
   issue, so that others are warned and the issue gets fixed.
5. **Get directions.** As a visitor, I want turn-by-turn walking directions
   that continue inside the building, so that I can find a restroom in an
   unfamiliar building.
6. **Save favorites.** As a regular user, I want to star the bathrooms I use,
   so that they appear first.
7. **Moderate content.** As an admin, I want to remove abusive reviews and
   update report status, so that the information stays trustworthy.

## 4. Functional requirements

| ID | Requirement | Story |
|---|---|---|
| FR-1 | The app shows campus restrooms on a map and in a list, sorted by distance when location is shared and alphabetically otherwise. | 1 |
| FR-2 | Users can search by restroom or building name; the map frames the matching pins. | 1 |
| FR-3 | Users can filter by single-stall/all-gender, wheelchair accessible, baby changing, menstrual products and open now; the list shows "N/M bathrooms available". | 2 |
| FR-4 | Each restroom shows building, room, hours and open/closed state, restroom type, amenities, accessibility, average ratings and open issues. Unknown values display as "Unknown". | 1, 2 |
| FR-5 | Users can create an account and sign in with a username and password. | 3, 4, 6 |
| FR-6 | Signed-in users can rate cleanliness (1–5) and busyness (Low/Medium/High) with an optional comment, post anonymously if they choose, and rate each restroom at most once per day. | 3 |
| FR-7 | Signed-in users can submit maintenance reports by category; restrooms with open reports are marked red on the map and in the list, with the issue shown on hover or tap. | 4 |
| FR-8 | The app provides walking directions with live tracking, step progress, rerouting when off route, and indoor directions to the floor and room. | 5 |
| FR-9 | Signed-in users can star favorites, which appear at the top of the list. | 6 |
| FR-10 | Signed-in users can confirm which amenities and accessibility features a restroom has. | 2 |
| FR-11 | Users can view and delete their own reviews and reports, and delete their account. | 3, 4 |
| FR-12 | Admins can delete any review or report and change report status (open, in progress, resolved, dismissed). | 7 |

## 5. Non-functional requirements

| ID | Category | Requirement |
|---|---|---|
| NFR-1 | Security | Passwords are stored only as bcrypt hashes; authenticated requests use signed JWTs; admin actions are checked server-side. |
| NFR-2 | Security | Write endpoints are rate limited; API keys and database tokens are never committed. |
| NFR-3 | Privacy | Location is opt-in and is not stored on the server; reviewers can hide their username by posting anonymously. |
| NFR-4 | Data integrity | Official data never overwrites user-reported values; reseeding never deletes reviews or reports. |
| NFR-5 | Usability | Works on phones and desktop browsers, in light and dark mode; anonymous users can browse without an account. |
| NFR-6 | Reliability | Data persists across redeploys (hosted Turso database); the app shows a clear message when the API is unreachable. |
| NFR-7 | Maintainability | Every change passes lint, unit, system, UI and end-to-end tests in CI before it can merge to the protected main branch. |

## 6. Design and architecture

- [Architecture and monorepo structure](architecture.md)
- [UML class diagram](class-diagram.md)
- [API contract](api-contract.md)
- [Access control sequences (TE6)](access-control-sequences.md)
- [Campus data sources](campus-data.md)
- TE4 deliverables: [`docs/TE4/`](TE4/)

## 7. Verification

| Level | Tooling | Location |
|---|---|---|
| Unit | Node test runner | `packages/*/tests/*.test.mjs`, `packages/express-backend/tests` |
| System (API) | Node test runner against a running API (`fetch`) | `packages/express-backend/tests` |
| UI components | Jest + React Native Testing Library | `packages/mobile-app/tests/*.ui.test.tsx` |
| End-to-end | Playwright | `e2e/app.spec.mjs` |

CI runs all of these on every pull request (`.github/workflows/ci-testing.yml`).

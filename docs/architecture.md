# Architecture

Last updated: 2026-12-10

## Pattern: layered client–server

ToiletTracker is a client–server application with a layered backend:

```
Expo app (iPhone / Android / web)
        │  HTTPS + JSON (JWT for signed-in requests)
        ▼
Express API ── routes → services → database layer
        │                                  │
        │                                  ▼
        │                         Turso (hosted SQLite)
        ▼
Valhalla walking routes (OpenStreetMap)
```

- **Client** (`packages/mobile-app`): screens, map, navigation and local
  state. It never talks to the database directly; everything goes through the
  API.
- **Routes** (`packages/express-backend/src/routes`): HTTP endpoints. They
  parse and validate requests, check authentication and admin rights, and
  turn service errors into status codes.
- **Services** (`packages/express-backend/src/services`): business rules,
  such as one rating per restroom per day, open/closed from hours, and
  moderation.
- **Database layer** (`packages/express-backend/src/db`): schema, migrations
  and seeding of the official restroom data.

Communication flows one way down the layers; lower layers never call upward.
This is the architecture proposed in TE4
([`docs/TE4/ToiletTracker_Step_1_Proposed_Architecture.pdf`](TE4/ToiletTracker_Step_1_Proposed_Architecture.pdf)),
and the [high-level design diagram](high-level-design.mmd) shows the same
components.

## Monorepo structure

The repository is an npm workspaces monorepo. The root `package.json` runs
lint, tests and builds across all packages.

```
SWE-Group-Project/
├── packages/
│   ├── mobile-app/        Expo / React Native client (iPhone, Android, web)
│   ├── express-backend/   Express API, services and database
│   └── react-frontend/    Early Vite web client (legacy, see below)
├── e2e/                   Playwright end-to-end tests
├── docs/                  SRD, architecture, diagrams, API contract
└── .github/workflows/     CI and deployment pipelines
```

### `packages/mobile-app` — client

| Folder | Responsibility |
|---|---|
| `src/app/` | Expo Router screens (routes only) |
| `src/2d/` | Campus map (Leaflet page in a WebView/iframe), bottom sheet, place cards, issue badges |
| `src/navigation/` | Turn-by-turn navigation: GPS tracking, progress along the route, rerouting, compass heading |
| `src/rating/` | Bathroom details, reviews, maintenance reports, amenity confirmations |
| `src/main/` | API client and response parsing, account and theme state, shared types, hours and indoor-direction formatting |
| `src/3d/` | Placeholder for the future 3D view |
| `tests/` | Unit tests (`*.test.mjs`) and Jest component tests (`*.ui.test.tsx`) |

### `packages/express-backend` — API

| Folder | Responsibility |
|---|---|
| `src/routes/` | `authRoutes` (sign up/in), `bathroomRoutes` (directory, reviews, reports, moderation), `meRoutes` (own content, favorites, account deletion), `routingRoutes` (walking routes) |
| `src/services/` | `directoryService`, `reviewService`, `maintenanceService`, `favoriteService`, `featureReportService`, `accountService`, `moderation`, `hours` / `buildingHours` |
| `src/auth/` | JWT creation and verification, auth middleware |
| `src/db/` | Schema, migrations, official-data seeding, demo reviews |
| `data/` | `bathrooms.seed.json`: official Cal Poly restroom data |
| `tests/` | Unit tests for services and system tests against a running API |

### `packages/react-frontend` — legacy web client

The first web client from the early sprints (Vite + React). The Expo app's web
build replaced it and is what is deployed. It still builds and is linted in CI
but is not deployed.

## Data model

The database has six tables: `bathrooms`, `reviews`, `maintenance_reports`,
`users`, `favorites` and `feature_reports`. See the
[class diagram page](class-diagram.md) for how the TE4 design maps to them.

## External services

| Service | Used for |
|---|---|
| Turso | Hosted SQLite database in production (local runs use a SQLite file) |
| OpenStreetMap tiles + Leaflet | Map display |
| Valhalla (OpenStreetMap) | Walking routes and turn instructions, called through the API |
| Cal Poly Facilities data | Official restroom list, all-gender restroom map, floor plans |

## Deployment

| Part | Host | Trigger |
|---|---|---|
| Web app (Expo web export) | Azure Static Web Apps; mirror on EAS Hosting | After CI passes on `main` |
| API | Render web service | Auto-deploy after CI checks pass |
| Database | Turso Cloud | — |

See [Deployment (CI/CD)](../README.md#deployment-cicd) in the README for the
full pipeline.

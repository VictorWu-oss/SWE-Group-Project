# ToiletTracker

ToiletTracker is a mobile and web app for finding bathrooms on the Cal Poly
SLO campus and sharing cleanliness and busyness reports. Anyone can browse
bathrooms without an account; submitting a rating requires signing in. The first
milestone includes the 2D map, search, synchronized directory filters,
bathroom details, ratings, directions, operating-hours states, and maintenance
reports. A campus safety-information label and filter are available for
bathrooms with verified source entries; the source is pending approval, so no
safety locations are currently populated. A staff interface, 3D maps, and
text chat remain future work.

## Try It

| What | URL |
|---|---|
| Expo app (web version, anyone can open it) | https://toilet-tracker-cal-poly.expo.app |
| API (Render) | https://toilettracker.onrender.com/api/health |
| React web client (Azure Static Web Apps) | https://gray-island-04e78671e.5.azurestaticapps.net |
| React web client (Render, older copy) | https://toilettrackerweb.onrender.com |

The web version of the Expo app shows the same campus map as the phone app,
plus the bathroom list, details, directions, sign-in, and ratings.
Share the Expo web URL (or a QR code of it) with anyone who should try the app:
Expo Go development QR codes only open for the developer's own Expo account
(see [Start The Mobile App](#start-the-mobile-app)).

## Requirements

- Node.js 22.13 or newer (the API uses Node's built-in `node:sqlite`)
- npm 10 or newer
- Expo Go on a physical phone, or an iOS/Android simulator
- An Expo account, signed in on both Expo Go and the Expo CLI
  (`npx expo login`) to open a development server in Expo Go

## Install

From the repository root:

```bash
npm install
```

## Bathroom Data

Bathrooms are listed in `packages/express-backend/data/bathrooms.seed.json`.
The checked-in list has 53 all-gender restrooms from Cal Poly Facilities'
[all-gender restroom map and list](https://afd.calpoly.edu/facilities/campus-maps/docs/all_gender_restroom_map_and_list.pdf)
(dated 2024-02-01), marked `directoryVerified: true` with that source. Map pins
sit at building centers, not exact restroom entrances. No ratings, hours, or
busyness values are seeded. New bathrooms without reports show
"No reviews yet."

Seed or update the local database from the repository root:

```bash
npm run seed
```

The SQLite file is created at
`packages/express-backend/data/toilet-tracker.sqlite` and is ignored by Git.
The API seeds the editable bathroom list on startup as well. Seeding upserts
unverified location/name fields but preserves submitted reviews, busyness,
verified directory fields, and maintenance reports. Unknown coordinates,
hours, accessibility, and amenities are represented as unknown rather than
assumed absent or open.

## Start The API

Open a terminal at the repository root and start the API:

```bash
npm run dev:api
```

The API listens on port `3000` on all network interfaces. Confirm it is up:

```bash
curl http://localhost:3000/api/health
```

To use a different database file or port, create
`packages/express-backend/.env`:

```dotenv
PORT=3000
DATABASE_PATH=./data/toilet-tracker.sqlite
JWT_SECRET=a-long-random-string
```

`JWT_SECRET` is required for sign-up, sign-in, and ratings; without it those
endpoints return `503 Sign-in is not configured`. Generate one with:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

Directory verification and maintenance-status management are disabled until
the data owner configures backend-only credentials:

```dotenv
ADMIN_API_TOKEN=use-a-private-random-token
ADMIN_DISPLAY_NAME=Facilities data owner
```

Never put `ADMIN_API_TOKEN` in the mobile app's `.env`, source control, or
client requests. Management endpoints return `503` until configured. The
token is a deployment-level gate, not a staff identity/role system. Setup,
verification workflows, hours semantics, and report statuses are documented
in [`docs/directory-safety-maintenance.md`](docs/directory-safety-maintenance.md).

## Start The Web Demo

With the API still running, open a second terminal at the repository root:

```bash
npm run dev --workspace react-frontend
```

Open the Vite web app in a browser:

```text
http://localhost:5173
```

The web app uses `http://localhost:3000/api` by default. To point it to a
different API, create `packages/react-frontend/.env`:

```dotenv
VITE_API_URL=http://localhost:3000/api
```

## Run The Expo App In A Browser

The Expo app also runs on the web, which needs no Expo Go and no Expo login.
With the API running, from `packages/mobile-app`:

```bash
npx expo start --web
```

This opens `http://localhost:8081`. The app calls `EXPO_PUBLIC_API_URL` on
every platform (web included) and falls back to `http://localhost:3000/api`
when it is not set.

## Publish The Web Version (EAS Hosting)

Publishing is automatic: every merge into `main` runs the tests and then
publishes https://toilet-tracker-cal-poly.expo.app (see
`.github/workflows/publish-website.yml` and the repo's **Actions** tab). It
uses the `EXPO_TOKEN` repository secret (an access token from
https://expo.dev/settings/access-tokens). To publish again without a merge,
open **Actions → Publish website → Run workflow**.

Continuous integration (`.github/workflows/ci-testing.yml`) runs on every pull
request and every push to `main`: `npm ci`, `npm run lint` (ESLint and a
Prettier check), `npm run build`, then `npm test`, and shows ✅ or ❌. Run the
same checks locally with `npm run lint && npm run build && npm test`; fix
formatting with `npm run format`.

To publish by hand from a computer instead:

From `packages/mobile-app`, set the API URL, export, and deploy (PowerShell
shown; on macOS/Linux use `export EXPO_PUBLIC_API_URL=...`):

```powershell
$env:EXPO_PUBLIC_API_URL = "https://toilettracker.onrender.com/api"
npx expo export -p web
npx eas-cli@latest login
npx eas-cli@latest deploy --prod
```

`EXPO_PUBLIC_API_URL` is baked into the exported bundle, so set it before
`npx expo export`.

## Start The Mobile App

Expo Go only opens a development server when Expo Go and the Expo CLI are
signed in to the same Expo account. Run `npx expo login` on the computer before
`npm run dev:mobile`. Other people cannot open your development QR code; share
the [published web version](#try-it) instead.

### Recommended: Expo Go with the hosted API

For a physical phone, the simplest setup uses the deployed HTTPS API and an
Expo tunnel. This avoids local-network, firewall, and iOS HTTPS-only issues.
Create `packages/mobile-app/.env` with:

```dotenv
EXPO_PUBLIC_API_URL=https://toilettracker.onrender.com/api
```

From the repository root, start Expo with a fresh cache and tunnel:

```bash
npm run dev:mobile -- --tunnel -c
```

If Expo reports that port 8081 is already in use, allow it to use port 8082.
Wait for the QR code, then scan it from Expo Go. Confirm the hosted API first
from the phone browser at `https://toilettracker.onrender.com/api/health`.

### Local API option

With the API still running, configure the mobile API URL. For the iOS
simulator, the default `http://localhost:3000/api` works. For the Android
emulator, use `http://10.0.2.2:3000/api`. For a physical phone, replace the
example address with the computer's Wi-Fi IP address.

On Windows, use this command to find the Wi-Fi IPv4 address:

```bash
ipconfig
```

On macOS, use:

```bash
ipconfig getifaddr en0
```

Copy `packages/mobile-app/.env.example` to
`packages/mobile-app/.env`, then replace the example address with that IP:

```dotenv
EXPO_PUBLIC_API_URL=http://192.168.1.25:3000/api
```

Keep the phone and computer on the same Wi-Fi network and allow local network
connections to port `3000` in the computer firewall. In another terminal at
the repository root, start Expo:

```bash
npm run dev:mobile -- --lan
```

Open the QR code with Expo Go on your phone. If you change the `.env` file,
restart Expo so it reloads the setting.

### Mobile Setup Troubleshooting

- **"You're signed in to Expo Go ... but not signed in to Expo CLI" or "You
  need to be signed in to Expo Go and Expo CLI":** run `npx expo login` on the
  computer with the same account as Expo Go, then restart Expo.
- **Expo Go takes longer than expected or cannot load the bundle:** restart it
  with `npm run dev:mobile -- --tunnel -c`. Tunnel mode requires internet but
  avoids local Metro/firewall routing problems.
- **Phone browser refuses a local `http://` API address:** use the hosted HTTPS
  configuration above instead of a local IP address.
- **"Couldn't load bathrooms" on a phone:** the app is
  probably using `localhost`, which means the phone itself.
  Check that `packages/mobile-app/.env` exists and its IP
  matches the one in Expo's `Metro: exp://<ip>:8081` line,
  then restart Expo with `npm run dev:mobile -- -c`.
- **Your IP changes between networks.** Update `.env` when
  you switch Wi-Fi (home, campus, hotspot).
- **"Cannot GET /bathrooms":** API routes start with `/api`,
  e.g. `http://<ip>:3000/api/bathrooms`.
- **Test from the phone first:** open
  `http://<ip>:3000/api/health` in the phone's browser. If it
  does not load, the network or firewall is blocking it.
- **Campus Wi-Fi (eduroam) blocks phone-to-laptop
  connections.** `--tunnel` lets Expo Go load the app, but
  the phone still cannot reach the API. Use home Wi-Fi or
  connect the laptop to your phone's hotspot instead.
- **"Port 3000 is already in use":** the API is already
  running in another terminal. Run `lsof -i :3000` to find
  it, and keep only one copy running.
- **Keep the repo out of iCloud-synced folders** (Desktop,
  Documents). iCloud can empty files and corrupt `.git`,
  causing errors like `couldn't read .git/packed-refs` or
  `EJSONPARSE`. Clone into a folder like `~/dev` instead.

## Maps And Location

The 2D map uses Leaflet and OpenStreetMap tiles; it requires an internet
connection but no API key or paid map credential. Map data includes
OpenStreetMap attribution in the app. Search matches bathroom names and
building names, and filters map markers and list results together.

The app asks for location access as soon as it opens: the system prompt on
phones, or the browser's permission popup on computers. With location on, each
bathroom shows a "0.2 mi · 4 min walk" label next to its name (in the list and
on its place card), measured to the building-center pin at 5 km/h. If location
is refused, the app explains how to turn it on for that device (browser
address bar on computers; Settings on phones, with **Open Settings** when the
phone won't ask again), labels read "Turn on location", and the map and list
stay usable. The list is A-Z by building by default; **Nearest** and **Top
rated** are optional sorts. The optional rating filters use the community
cleanliness average (4+) and latest busyness report.

Tapping a marker or list item opens an Apple Maps-style place card in the
bottom sheet (drag the top edge between small, half, and almost-full heights).
`/bathroom/<id>` still opens a full details page for direct links.

The app uses Expo Router for its discovery and bathroom-details screens. Its
directory filters can combine community ratings, verified restroom type,
verified accessibility, amenities, and verified campus safety information,
with A-Z (default), distance, or rating sorting. Bathroom details show opening-hours state,
sourced safety information, features, directions, and a user-submitted
maintenance report workflow. Unknown or unverified data is labeled rather than
inferred. The safety filter only matches verified campus-source entries; no
campus safety-location source has yet been approved or imported. The admin
verification workflow is API-only, and no trusted operating-hours source has
yet been approved or imported. Map tiles and Leaflet are loaded from
OpenStreetMap and unpkg, so map display requires an internet connection. No map
credential is required. Keep OpenStreetMap attribution visible when changing
the map UI.

## Access control (TE6)

The API supports **Sign up** through `POST /api/auth/signup` and **Sign in**
through `POST /api/auth/login`. A sign-up username must be 3–32 letters,
numbers, dots, underscores, or hyphens; passwords must be 8–128 characters.
Passwords are never stored or returned in plaintext; the API stores bcrypt
hashes in SQLite. Successful sign-up and sign-in return
`{ "token": "<JWT>", "user": { "username": "..." } }`. Clients send the token
as an `Authorization: Bearer <JWT>` header when submitting reviews; browsing
needs no token.
Set a strong `JWT_SECRET` in the backend `.env` file (see
`packages/express-backend/.env.example`), keep it out of source control, and
use HTTPS in production. Protected requests return `401` for missing, invalid,
or expired tokens. See
[`docs/access-control-sequences.md`](docs/access-control-sequences.md).

## API Contract

The mobile app and API share documented response shapes, validation, status
codes, and fixture examples in [`docs/api-contract.md`](docs/api-contract.md).
The API supports case-insensitive search by bathroom name or building using
the optional `search` query parameter. The mobile app locally filters the
loaded directory so list and map results update together.
Operating hours use bathroom-local IANA timezones and support overnight
intervals; unknown schedules do not imply open. Community busyness becomes
stale after 24 hours and stale values are excluded from busyness filters.
Maintenance submissions are public reports, not verified or resolved service
requests.

The official [Cal Poly Interactive Map](https://maps.calpoly.edu/) includes a
gender-inclusive restroom layer, but this release does not import it. The
source describes its data as current as of June 2024 and advisory/as-is, and
the layer is marked export-disabled in the map configuration. See
[`docs/campus-data.md`](docs/campus-data.md) for what was verified and why the
app's demo seed records remain unchanged.

## Reviews And Privacy

The app creates an anonymous random ID on first launch and stores it in the
device's secure storage. The API stores reviews in SQLite and shares their
aggregates with all app installations using that API database. A database
unique constraint enforces at most one review per installation, bathroom,
and `America/Los_Angeles` calendar day, including concurrent submissions.
Submitting a review requires a signed-in account, but reviews are stored
without the username or any other profile fields.

This limits repeat submissions from one installation. It cannot guarantee
one review per person: a person can use another installation or alter a
client request. Do not describe the ratings as verified or as one-person,
one-vote.

Busyness is the latest community report, not live occupancy. The app displays
the report timestamp. Cleanliness averages and review counts are computed
from saved submissions.

## Deployment (CI/CD)

Every push to `main` first runs **CI Testing**
(`.github/workflows/ci-testing.yml`: install, lint, build, test). Deployments
happen only after that passes:

| What | Where | How it deploys |
|---|---|---|
| React web client | Azure Static Web Apps (`toilettracker-web`, Free plan) | `.github/workflows/azure-static-web-apps-gray-island-04e78671e.yml` runs when CI Testing succeeds on `main`, builds `packages/react-frontend` with `VITE_API_URL` pointing at the Render API, and uploads `dist` |
| API | Render (`ToiletTracker`) | Render auto-deploy set to **After CI Checks Pass** |
| Expo web app | EAS Hosting | `.github/workflows/publish-website.yml` (runs the tests itself before publishing) |

The API stays on Render because the Azure for Students subscription has no
App Service quota (Free F1 and Basic B1 both report a limit of 0, and the
automatic quota request was denied).

### Render

| Service | Type | Settings |
|---|---|---|
| `ToiletTracker` | Web service | Build `npm install`; start `npm run start --workspace express-backend`; health check `/api/health`; environment variables `DATABASE_PATH` and `JWT_SECRET` |
| `ToiletTrackerWeb` | Static site | Build `npm install && npm run build --workspace react-frontend`; publish `packages/react-frontend/dist`; environment variable `VITE_API_URL` |

The API runs on Render's free plan, which has no persistent disk, so the SQLite
database (accounts, ratings, maintenance reports) is reset on every deploy or
restart. Add a Render persistent disk and point `DATABASE_PATH` at it, or move
to a hosted database, before relying on stored data. Changing `JWT_SECRET`
signs everyone out.

## Checks

From the repository root:

```bash
npm test
```

This runs backend persistence, directory, maintenance, validation,
permission, authentication, and timezone/staleness tests; mobile
discovery/filter/contract/API-URL utility tests; mobile UI tests; web frontend
lint/build checks; and the mobile TypeScript check.

## Manual Mobile Smoke Test

1. Start the API with `npm run dev:api` and confirm
   `http://localhost:3000/api/health` returns `{"status":"ok"}`.
2. Start the app with `npm run dev:mobile -- --lan`. For a phone, configure
   `EXPO_PUBLIC_API_URL` in `packages/mobile-app/.env` to the computer's LAN
   address, then restart Expo.
3. Open the app and confirm the map markers and bathroom list appear.
4. Confirm the location prompt appears at launch. Allow it and verify the
   "mi · min walk" labels and **Nearest** sorting; deny it and verify the
   help text, "Turn on location" labels, and A-Z list. Retry from the
   location button.
5. Search for a bathroom or building; verify both map markers and list rows
   filter together. Clear the query and verify both restore.
6. Tap **Cleanliness 4+** and each busyness filter; verify results reflect
   available ratings/reports. Clear filters and verify the full list returns.
7. Tap a marker and a list row; verify each opens the matching bathroom
   details. Return to the map and verify the selected bathroom remains
   highlighted when it is still in the search results.
8. Open a bathroom and sign in or create an account before submitting a valid
   cleanliness and busyness report. Verify the updated average, count,
   busyness, timestamp, and reviewed-today state. Submit again and verify the
   duplicate-report response is handled. Disconnect the API before submitting
   to verify that the app displays a readable network error.
9. Submit a maintenance report; verify it appears with `Submitted` status.
   Management status changes require the private backend admin token.
10. Disconnect the API and reload; verify the app presents an actionable error
    and retry recovers when the service returns.

The physical-device Expo Go flow and external OpenStreetMap tile/CDN loading
still require manual verification on a phone with the API host reachable over
the LAN. In the detail screen, verify unknown hours/features are not presented
as available. Bathroom pins use building-center coordinates, so verify
entrances on site before representing the app as ready for turn-by-turn campus
navigation. See the [API contract](docs/api-contract.md) and
[branch flows/data limitations](docs/directory-safety-maintenance.md).

# ToiletTracker

ToiletTracker is a mobile and web app for finding bathrooms on the Cal Poly
SLO campus and sharing cleanliness and busyness reports. Anyone can browse
bathrooms without an account; submitting a rating requires signing in. The first
milestone includes the 2D map, search, synchronized directory filters,
bathroom details, ratings, directions, operating-hours states, and maintenance
reports. Signed-in users can report which amenities and accessibility features
a restroom has; missing information is shown as "Unknown". Signed-in users can star favorites,
see their own reviews and reports, and delete their account; an admin account
can delete any review or report. 3D maps and text chat remain future work.

## Documentation

| Document | What it covers |
|---|---|
| [Software Requirements Document (SRD)](docs/SRD.md) | Vision, users, user stories, functional and non-functional requirements |
| [Architecture](docs/architecture.md) | Layered client–server design and how the monorepo packages implement it |
| [UML class diagram](docs/class-diagram.md) | TE4 class diagram, its source file, and how the built app differs |
| [API contract](docs/api-contract.md) | Endpoints, payloads and error codes |
| [All docs](docs/) | Access control, campus data sources, TE4 and TE5 deliverables |

## Try It

| What | URL |
|---|---|
| ToiletTracker web app (Azure Static Web Apps) | https://gray-island-04e78671e.5.azurestaticapps.net |
| Same app, mirror (EAS Hosting) | https://toilet-tracker-cal-poly.expo.app |
| API (Render) | https://toilettracker.onrender.com/api/health |

The hosted API is on Render's free plan: it sleeps after 15 minutes without
traffic, so the first request can take about a minute. Its data (accounts,
ratings, reports) lives in a hosted Turso database, so it survives redeploys
and restarts. To develop, run everything locally with the
[Quick Start](#quick-start-for-teammates) below; local runs use a local SQLite
file and need no Turso account.

## Quick Start (For Teammates)

Everything runs on your own computer: the API, its SQLite database, and the
web or mobile app. No accounts or cloud services are needed.

1. **Install Node.js 22.13 or newer** from https://nodejs.org (the API uses
   Node's built-in `node:sqlite`). Check with `node --version`.
2. **Clone and install** (keep the folder out of iCloud/OneDrive-synced
   folders such as Desktop or Documents):

   ```bash
   git clone https://github.com/VictorWu-oss/SWE-Group-Project.git
   cd SWE-Group-Project
   npm install
   ```

3. **Configure the API.** Copy `packages/express-backend/.env.example` to
   `packages/express-backend/.env` and set `JWT_SECRET` to a random value
   (needed for sign-up, sign-in and ratings). Generate one with:

   ```bash
   node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
   ```

4. **Start the API** (terminal 1, repository root). It creates and seeds the
   database on first run:

   ```bash
   npm run dev:api
   ```

   Check http://localhost:3000/api/health shows `{"status":"ok"}`.

5. **Start an app** (terminal 2, repository root), whichever you need:

   | App | Command | Open |
   |---|---|---|
   | React web client | `npm run dev --workspace react-frontend` | http://localhost:5173 |
   | Expo app in a browser | `npm run dev:mobile -- --web` | http://localhost:8081 |
   | Expo app on a phone | see [Start The Mobile App](#start-the-mobile-app) | Expo Go |

6. **Before opening a pull request**, run the same checks CI runs:

   ```bash
   npm run lint && npm run build && npm test
   ```

   `npm run format` fixes Prettier formatting problems. To also run the
   end-to-end browser tests (macOS/Linux; first run `npx playwright install
   chromium`):

   ```bash
   npm run e2e
   ```

### Team workflow

1. Create a branch from `main`, commit, push, and open a pull request.
2. **CI Testing** runs automatically on the pull request (install, lint,
   build, test, plus the end-to-end browser tests). Fix anything it reports;
   `main` is protected, so the PR can only be merged once the checks pass.
3. Merge into `main`. CI runs again, and when it passes the API redeploys on
   Render, and the web app redeploys to Azure and EAS Hosting, all
   automatically.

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
The checked-in list has 53 all-gender restroom entries from Cal Poly Facilities'
[all-gender restroom map and list](https://afd.calpoly.edu/facilities/campus-maps/docs/all_gender_restroom_map_and_list.pdf)
(dated 2024-02-01), marked `directoryVerified: true` with that source. Map pins
sit at building centers, not exact restroom entrances. No ratings, hours, or
busyness values are seeded. New bathrooms without reports show
"No reviews yet." Two additional entries describe the men's and women's
restrooms in the E. & J. Gallo Building from its [floor plan](https://afd.calpoly.edu/facilities/campus-maps/building-floor-plans/docs/building%20156-0_e.%20%26%20j.%20gallo%20winery%20%26%20family%20building.pdf).
Additional men's and women's restroom entries come from Cal Poly Facilities'
2022 room-use plan book. Its original URL currently returns 404; Cal Poly's
[building floor-plan directory](https://afd.calpoly.edu/facilities/campus-maps/building-floor-plans/)
has individual building plans, but may not identify the current restroom designation.
These floor-plan entries have no map coordinates, and their current access
and signage have not been verified. The floor-plan inventory is incomplete;
the original all-gender seed also includes two housing buildings.
The Engineering IV men's and women's entries are building-level placeholders:
their room numbers are unknown and their existence is reported by
[Mustang News](https://mustangnews.net/places-to-pee/).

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
With the API running, from the repository root:

```bash
npm run dev:mobile -- --web
```

This opens `http://localhost:8081`. The app calls `EXPO_PUBLIC_API_URL` on
every platform (web included) and falls back to `http://localhost:3000/api`
when it is not set.

## Publish The Web Version (EAS Hosting)

Publishing is automatic: every merge into `main` runs the tests and then
publishes https://toilet-tracker-cal-poly.expo.app (see
`.github/workflows/publish-website.yml` and the repo's **Actions** tab). It
uses the `EXPO_TOKEN` repository secret (an access token from
https://expo.dev/settings/access-tokens) and the `API_URL` repository
variable (see [Deployment](#deployment-cicd)). To publish again without a
merge, open **Actions → Publish website → Run workflow**.

To publish by hand from a computer instead:

From `packages/mobile-app`, set the API URL, export, and deploy (PowerShell
shown; on macOS/Linux use `export EXPO_PUBLIC_API_URL=...`):

```powershell
$env:EXPO_PUBLIC_API_URL = "https://<your-hosted-api>/api"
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

### Phone, simulator, or emulator

With the API running, configure the mobile API URL. For the iOS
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
- **Phone browser refuses a local `http://` API address:** make sure the
  phone and computer are on the same Wi-Fi and the firewall allows port 3000.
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

Typing a search or turning on a filter moves the map to fit the matching
pins (it no longer jumps to your location). The round **locate** button under
the search bar centers the map on you. The **Your location** pill is an
on/off switch: press it while on to stop using your location.

Tapping a marker or list item opens an Apple Maps-style place card in the
bottom sheet (drag the top edge between small, half, and almost-full heights).
On the place card, **Rate** scrolls to the rating form. **Directions**
previews the walking route; **Go** starts live navigation, where a dropdown
under the turn banner lists every step (walked steps greyed out, the next
turn highlighted) and the banner always shows the next turn.
`/bathroom/<id>` still opens a full details page for direct links.

The app uses Expo Router for its discovery and bathroom-details screens. Its
directory filters can combine community ratings, verified restroom type,
accessibility, and amenities (confirmed by the directory or by the majority of
user reports), with A-Z (default), distance, or rating sorting. Bathroom
details show opening-hours state, features, directions, a "Report what you
found" form for amenities and accessibility, and a user-submitted maintenance
report workflow. Missing data is shown as "Unknown" rather than inferred. The admin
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
intervals; unknown schedules do not imply open. Bathrooms without researched
hours use the team default of 8 AM – 8 PM daily, and any bathroom with hours
(verified or default) shows "Expected to be open/closed". Community busyness becomes
stale after 24 hours and stale values are excluded from busyness filters.
Maintenance submissions are public reports, not verified or resolved service
requests.

**Lactation lounges and free menstrual products.** Cal Poly's 10 lactation
lounges are pins marked **baby changing**, with their published hours, access
(HR access code, University Housing code, or key) and room details. Locations
on Cal Poly Facilities' free menstrual products list are marked **menstrual
products**: four existing restrooms (Crandall 106, Facilities 101, Aliso, Inyo)
plus new pins for University Union restroom 115 (Mustang Lanes), the Health
Center food pantry, University Housing, the Housing Depot, and residence halls.
Residence-hall locations are named **"Students only"**. Seeding fills unknown
amenities only; reported or edited values are kept.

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
Submitting a review requires a signed-in account. Each review stores its
author's username, an optional comment (up to 500 characters) and whether it
was posted anonymously. Anyone can read a bathroom's reviews (**See reviews**
on the place card); anonymous reviews show "Anonymous" and never reveal the
author to other people. Only the signed-in author can edit or delete a review,
anonymous or not. Reviews saved before usernames were added show "Anonymous"
and cannot be edited or deleted. Installation IDs are never shown.

Signed-in users can open **Account** (the person icon next to Location) to
see who they are signed in as, switch **Appearance** (System, Light, Dark;
remembered on the device), list their reviews and maintenance reports, sign
out, or delete their account. Deleting requires typing the username and
password again; it removes the account and all its reviews, and keeps the
person's maintenance reports without their name.

Signed-in users can **star** bathrooms (the blue star on a list row or on
the place card). Starred bathrooms appear in a **Favorites** section at the
top of the list, are saved to the account (so they follow you to other
devices), and are deleted with the account. Tapping a star while signed out
opens sign-in.

The list shows how many bathrooms match ("57/59 bathrooms available").
Bathrooms with an open maintenance report get a red **Issue** box on their
row and a red map pin; hovering the box (or tapping it on a phone) shows the
issue, and hovering the pin lists it under the building name.

Maintenance reports show red while open and green once resolved. Any
signed-in user can **Mark resolved**; the card then shows who resolved it and
when. Reports sent while signed in appear under the reporter's account.

This limits repeat submissions from one installation. It cannot guarantee
one review per person: a person can use another installation or alter a
client request. Do not describe the ratings as verified or as one-person,
one-vote.

Busyness is the latest community report, not live occupancy. The app displays
the report timestamp. After a review is edited or deleted, busyness falls back
to the newest remaining review. Cleanliness averages and review counts are computed
from saved submissions.

## Deployment (CI/CD)

Every pull request and every push to `main` runs **CI Testing**
(`.github/workflows/ci-testing.yml`): the `build` job (`npm ci`, `npm run lint`
with ESLint and Prettier, `npm run build`, `npm test`) and the `e2e` job
(Playwright drives the real web app against a throwaway API: sign-up, reviews,
edit/delete, profanity, reports and resolving, admin deletes, dark mode,
account deletion, CORS). Branch protection requires `build` before merging.
Deployments run only after CI passes on `main`:

| What | Where | How it deploys |
|---|---|---|
| API | Render web service `ToiletTracker` (free plan) | Render auto-deploy set to **After CI Checks Pass**. Build `npm install`; start `npm run start --workspace express-backend`; health check `/api/health`; env vars `JWT_SECRET`, `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`, `ADMIN_USERNAMES`, optional `DEMO_REVIEWS` |
| Web app (the Expo app's web build) | Azure Static Web Apps (`toilettracker-web`, Free plan, resource group `toilettracker-rg`) | `.github/workflows/azure-static-web-apps-gray-island-04e78671e.yml` starts when CI Testing succeeds on `main`, runs `npx expo export -p web` in `packages/mobile-app`, and uploads `dist` (`public/staticwebapp.config.json` sends direct links such as `/bathroom/<id>` to the app) |
| Same web app, mirror | EAS Hosting | `.github/workflows/publish-website.yml` runs the tests, exports, and deploys |

The older React web client (`packages/react-frontend`) is no longer deployed;
CI still lints, builds and tests it, and it still runs locally.

Both hosted web builds read the API address from the **`API_URL` repository
variable** (GitHub → Settings → Secrets and variables → Actions → Variables),
currently `https://toilettracker.onrender.com/api`. After changing it, re-run
both deploy workflows from the **Actions** tab (**Run workflow**).

`.github/workflows/keep-awake.yml` pings `/api/health` every 10 minutes so
Render's free plan does not put the API to sleep (no cold start for
visitors).

### Demo reviews

On startup the API adds a fixed set of sample reviews so the app has ratings
to show: 1 to 2 per restroom, and 4 to 5 for each Recreation Center (43) and
Kennedy Library (35) restroom (321 in total). They are stored with
`demo = 1`, labeled "Demo review" in the app, have no author, and count toward
averages. Starting again adds nothing new. To remove them all, set
`DEMO_REVIEWS=off` on the Render service and redeploy; real reviews are kept.
The set is defined in `packages/express-backend/src/db/demoReviews.js`.

### API protection

- **Rate limits (per IP, 15-minute window):** reviews, reports, resolving and
  deletions 30; over the limit the API answers `429`. Sign-in, sign-up and
  account deletion have **no limit by default**, so mistyped passwords never
  lock anyone out; set `RATE_LIMIT_AUTH` to a number to turn one on. Override
  writes with `RATE_LIMIT_WRITES` (the end-to-end tests raise both).
- **CORS:** browsers may call the API only from the Azure site, the EAS site
  and `http://localhost:*` / `http://127.0.0.1:*`. Add more with
  `ALLOWED_ORIGINS` (comma-separated). Phones and other non-browser clients
  are unaffected.
- **Profanity filter:** review comments and report descriptions with slurs or
  strong swearing (f-word family, sexual terms) are rejected with `400`;
  complaint words (damn, crap, hell, sucks, gross, ugh, wtf, nasty, disgusting)
  are allowed. Lists live in `packages/express-backend/src/services/moderation.js`.
- **Admin accounts:** usernames listed in `ADMIN_USERNAMES` (production:
  `admin`) can delete any review or report. Create that account in the app
  with a strong password; no credentials are stored in code.

The API is on Render rather than Azure because the Azure for Students
subscription has no App Service quota (Free F1 and Basic B1 report a limit of
0, and the automatic quota request was denied). Changing `JWT_SECRET` signs
everyone out.

### Production database (Turso)

Render's free plan has no persistent disk, so production data lives in a free
[Turso](https://turso.tech) database (hosted SQLite). The API picks its
database at startup:

| `TURSO_DATABASE_URL` / `TURSO_AUTH_TOKEN` | Database |
|---|---|
| Both set (Render) | Hosted Turso database, kept across deploys |
| Not set (local, CI, tests) | Local SQLite file (`DATABASE_PATH` or `packages/express-backend/data/toilet-tracker.sqlite`) |

Setting the URL without the token stops the API at startup with an error. The
startup log says which database is in use (never the token). Tables are
created and bathrooms seeded automatically on the first start.

To set it up or replace the database: sign in at https://app.turso.tech,
create a database, copy its URL (`libsql://...`) and create a token for it,
then add both as environment variables on the Render `ToiletTracker` service
and redeploy. Keep the token out of Git, chat and logs.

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

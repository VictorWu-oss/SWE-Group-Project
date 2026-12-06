# Walking Navigation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Apple Maps-style live walking navigation from a bathroom's place card.
**Architecture:** route steps from the API → pure progress math → map page with live updates and leaflet-rotate → `NavigationView` overlay driven by live GPS/compass.
**Tech Stack:** Express + Valhalla, Expo SDK 58 (`expo-location`), Leaflet 1.9.4 + leaflet-rotate 0.6.2 (unpkg), Node test runner.
**Spec:** `docs/superpowers/specs/2026-12-06-navigation-design.md`

## Global Constraints
- Web and native; no new npm dependencies (leaflet-rotate loads in the map page from unpkg like Leaflet).
- Existing `instructions` field stays in the API response.
- Root `npm test` passes.

## Review Focus
- GPS jitter near a turn: step index must not jump backwards along the route.
- Route of a single point or zero length: no division by zero; "Arrived".
- Heading unavailable (desktop, permission denied): navigation still works north-up; compass button still re-centers.
- Re-route failure (offline): keep the old route and banner; no crash or loop.
- End during a pending re-route: no route reappears after ending.

### Task 1: API route steps
**Files:** `packages/express-backend/src/routes/routingRoutes.js`, `tests/routingApi.test.js`.
**Produces:** `route.steps: Array<{ instruction: string; type: number; distanceMeters: number; durationSeconds: number; startIndex: number; endIndex: number }>`.
- [ ] Test: Valhalla maneuvers with `begin_shape_index`, `end_shape_index`, `length` (km), `time`, `type` map to steps (meters rounded); maneuvers without instruction skipped. → FAIL → implement → PASS → commit.

### Task 2: Progress math
**Files:** `packages/mobile-app/src/navigation/progress.ts`, `tests/navigationProgress.test.mjs`, `package.json test:unit`.
**Produces:** `navigationProgress(route, position, now: number, previousStep?: number): { stepIndex, distanceToManeuverMeters, remainingMeters, remainingSeconds, arrival: Date, offRouteMeters, arrived }`; `formatArrival(date)`, `formatShortDistance(meters)`, `maneuverIcon(type)`.
- [ ] Tests: on-route midway; off-route distance; step never decreases; arrival within 15 m; zero-length route; ETA = now + remainingSeconds; formats ("9:42 PM", "350 ft", "0.2 mi"). → FAIL → implement → PASS → commit.

### Task 3: Map live updates and rotation
**Files:** `src/2d/mapPage.ts`, `src/2d/CampusMap.tsx`, `tests/mapPage.test.mjs`.
**Produces:** `makeMapHtml(..., options?: { navigation?: boolean })`; `parseMapMessage` also returns `{ type: 'userpan' }`; `CampusMap` prop `navigation?: { location; heading: number | null; follow: boolean; headingUp: boolean } | null` and `onUserPan?`.
- [ ] Tests: nav page loads leaflet-rotate and handles `navigation` messages; `userpan` parsed. → FAIL → implement → PASS → commit.

### Task 4: Navigation UI
**Files:** `src/navigation/NavigationView.tsx`, `src/navigation/useDeviceHeading.ts`, `src/2d/CampusMapScreen.tsx`, `src/rating/BathroomDetailsScreen.tsx`, README.
- [ ] Implement; `npx tsc --noEmit` and root `npm test` pass; browser check with simulated movement along a route (banner counts down, ETA/min/mi update, End returns to the card, pan stops follow, compass cycles).
- [ ] Commit `feat(navigation): Apple Maps-style walking navigation`.

# Turn-by-turn walking navigation: design

**Date:** 2026-12-06 · **Status:** approved by Victor in chat

## Intent
Victor wants Apple Maps-style walking navigation to a bathroom: the app uses
the device's live location, shows the next turn on top, lets the user re-center
and follow the map turned to the direction they face, and shows arrival time,
time left, and miles left at the bottom with a cancel button. It updates as the
user walks.

## Goals
- Place card: **Directions** previews the route with a **Go** button.
- **Go** enters navigation (sheet hidden):
  - Top banner: maneuver icon, distance to the next maneuver, instruction, and
    the following instruction ("Then …"). Counts down as the user walks.
  - Map follows the user; the user dot shows a heading cone.
  - Re-center / compass button cycles: follow (north-up) → follow heading-up
    (map rotated so the facing direction is up). Panning the map stops following
    until the button is tapped.
  - Bottom bar: arrival clock time ("9:42 PM"), minutes left, miles left, and a
    red **End** button (cancels navigation).
- Live GPS (`watchPositionAsync`) and compass (native `watchHeadingAsync`; web
  `deviceorientation`, with iOS permission requested from the compass tap).
- Re-route when more than ~40 m off the route on two consecutive fixes (at most
  every 15 s). "Arrived" when within ~15 m of the destination.

## Non-goals
- Voice guidance, background tracking with the screen off, transit/driving.

## Approaches (map rotation — Victor chose rotation)
1. **leaflet-rotate add-on (chosen):** `map.setBearing(-heading)`; loaded from
   unpkg next to Leaflet. Apple-like heading-up.
2. North-up map with a heading cone only: simpler, not identical. Rejected by
   Victor.

## Design
- Backend `/api/routes/walking` adds `steps` (instruction, type, distance,
  time, start/end shape index) from Valhalla maneuvers; `instructions` kept.
- `src/navigation/progress.ts` (pure, tested): project the user onto the route
  polyline, remaining distance/time, current step, distance to the next
  maneuver, off-route and arrival checks, ETA and label formatting.
- Map page gains live updates: in navigation the page is not rebuilt; the app
  posts `{ type: 'navigation', location, heading, follow, headingUp }` (iframe
  `postMessage` on web, `injectJavaScript` on native). The page reports
  `{ type: 'userpan' }` when the user drags the map.
- `NavigationView` renders the banner, compass button, and bottom bar inside
  `CampusMapScreen`.

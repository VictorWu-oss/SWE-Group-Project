# Apple Maps-style place card: design

**Date:** 2026-12-05 · **Status:** approved by Victor in chat

## Intent
Tapping a map pin or list row jumps to a full-screen page. Victor wants it to
behave like Apple Maps: the map stays visible and the bathroom's information
appears in the bottom panel as a place card. The filters must stay visible
above the bathroom list.

## Goals
- One bottom panel ("sheet") that drags between three heights: small, half,
  almost full. Same sheet holds the bathroom list and the place card.
- Tapping a pin or list row opens the place card at half height; tapping
  another pin swaps it; ✕ returns to the list.
- Place card: title, "All-gender restroom · rooms · distance", ✕ close,
  primary Directions button + Rate button, info strip
  (HOURS · CLEANLINESS · BUSYNESS · DISTANCE), then everything the full page
  has (features, accessibility, safety, rating/sign-in, maintenance reports),
  scrolling inside the sheet.
- Directions draws the walking route on the main map behind the card.
- Filters stay pinned under the list header; chips more compact on phones.
- Works on iOS, Android and web.

## Non-goals
- No new native dependencies (gesture/bottom-sheet libraries don't run on web).
- The full-screen `/bathroom/[id]` route stays for direct links.
- Location-permission timing is unchanged (open question with Victor).

## Approaches
1. **Custom sheet with React Native `Animated` + `PanResponder` (chosen):**
   works on native and web, no new dependencies.
2. `@gorhom/bottom-sheet` / `@expo/ui` BottomSheet: closest native feel, but
   no web support and new dependencies. Rejected: web is the shared version.
3. Keep a fixed-height panel and only swap its content: simplest, but not the
   draggable Apple Maps behaviour Victor asked for. Rejected.

## Design
- `src/2d/sheetDetents.ts` (pure, tested): detent heights from the window
  height and a snap rule (fast flick moves one detent in the flick direction,
  otherwise nearest detent).
- `src/2d/BottomSheet.tsx`: animated height; dragging the grabber/header area
  resizes it and snaps on release.
- `BathroomDetailsScreen` gains `variant: 'page' | 'sheet'`. The sheet variant
  renders the Apple-style header, action row and info strip, and reports a
  walking route to the parent through `onShowRoute` instead of opening its
  own route modal.
- `CampusMapScreen` selects a bathroom in place (no navigation), renders the
  sheet, and passes the route to the main map. The old unused inline
  details block is removed.

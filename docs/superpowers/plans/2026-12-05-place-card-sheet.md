# Apple Maps-style Place Card Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Show bathroom details as a draggable Apple Maps-style place card in the home screen's bottom sheet instead of navigating to a full page.

**Architecture:** Pure detent math in `sheetDetents.ts`; an `Animated` + `PanResponder` `BottomSheet`; `BathroomDetailsScreen` gets a `sheet` variant; `CampusMapScreen` selects in place and draws routes on the main map.

**Tech Stack:** Expo SDK 58, React Native `Animated`/`PanResponder`, React Native Web, Node test runner.

**Spec:** `docs/superpowers/specs/2026-12-05-place-card-sheet-design.md`

## Global Constraints
- No new npm dependencies; must work on web and native.
- Full page route `/bathroom/[id]` keeps working.
- `npm test` at the repo root passes.

## Review Focus
- Very short windows (landscape phone, ~400px): detents must stay ordered (small < half < large) and positive.
- A selected bathroom hidden by a new search/filter: card closes back to the list instead of showing stale data.
- Directions with location denied: error shows in the card; no crash; route not drawn.
- Rating sign-in inside the sheet: keyboard/inputs still usable at half height (sheet can be dragged to large).
- Tapping a different pin while a route is shown: old route cleared.

---

### Task 1: Detent math
**Files:** Create `packages/mobile-app/src/2d/sheetDetents.ts`; Test `packages/mobile-app/tests/sheetDetents.test.mjs`; Modify `package.json` `test:unit`.
**Interfaces:** Produces `type SheetDetent = 'small' | 'medium' | 'large'`, `sheetDetentHeights(windowHeight: number): Record<SheetDetent, number>`, `snapToDetent(height: number, velocityY: number, heights: Record<SheetDetent, number>): SheetDetent` (velocityY < 0 = dragging up).
- [ ] Tests: heights for 900 → small 150, medium 450, large 810 (0.5 and 0.9 of height, small fixed 150); for 400 → ordered and medium > small; snap nearest with low velocity (e.g. height 500 → medium, 760 → large, 200 → small); flick up (−1.2) from 460 → large; flick down (1.2) from 460 → small.
- [ ] Run → FAIL (module missing); implement; run → PASS; commit `feat(sheet): add bottom sheet detent math`.

### Task 2: Sheet, place card, and in-place selection
**Files:** Create `src/2d/BottomSheet.tsx`; Modify `src/rating/BathroomDetailsScreen.tsx` (add `variant`, `distanceLabel`, `onShowRoute`), `src/2d/CampusMapScreen.tsx`.
**Interfaces:** Consumes Task 1. `BottomSheet({ detent, onDetentChange, header, children })`. `BathroomDetailsScreen` new optional props `variant?: 'page' | 'sheet'`, `distanceLabel?: string`, `onShowRoute?: (origin: Coordinates, route: WalkingRoute) => void`.
- [ ] Implement; `npx tsc --noEmit` → exit 0; root `npm test` → exit 0.
- [ ] Browser check on `npx expo start --web` at desktop and mobile (375×812) sizes: pin opens card at half height with map visible; another pin swaps; ✕ returns to list; drag handle resizes to small/large; list row opens card; filters visible above list; full page `/bathroom/<id>` still loads.
- [ ] Commit `feat(map): Apple Maps-style place card in a draggable sheet`; update README map/details notes.

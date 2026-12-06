# Reviews and styling Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Public review list with comments, anonymous option and author-only edit/delete; Apple Maps styling and a clean search field.

**Spec:** docs/superpowers/specs/2026-12-06-reviews-and-styling-design.md

## Global Constraints
- Backend CommonJS, node:test; mobile pure logic tested with `node --experimental-strip-types --test`.
- `npm run lint && npm run build && npm test` green at the root.
- Anonymous authors never appear in any response.

## Review Focus
- Anonymous review's author never in GET output, even to other signed-in users.
- Non-author PATCH/DELETE → 403; signed out → 401; legacy (no author) → 403.
- Comment >500 chars → 400; non-string → 400; whitespace → null.
- Delete newest review → bathroom busyness falls back to next newest or null.
- Invalid/expired token on GET reviews → still returns the list (isMine false).

### Task 1: Schema + submit with author/comment/anonymous (backend)
Files: `src/db/database.js`, `src/services/reviewService.js`, `src/routes/bathroomRoutes.js`; Test `tests/reviewsApi.test.js`.
- [ ] Failing tests: POST stores author; comment trimmed/limited; anonymous flag; legacy DB without columns gets migrated.
- [ ] Implement; suite green; commit.

### Task 2: GET list with optional auth (backend)
Produces `listReviews(db, bathroomId, viewer) -> Review[]`, `createOptionalUser(secret)`.
- [ ] Failing tests: newest first, anonymous hidden, isMine, 404 unknown bathroom, bad token tolerated.
- [ ] Implement; commit.

### Task 3: PATCH/DELETE by author (backend)
Produces `updateReview`, `deleteReview` returning the bathroom summary.
- [ ] Failing tests: author edits/deletes; 403 non-author/legacy; 401 signed out; busyness fallback; validation.
- [ ] Implement; commit.

### Task 4: Mobile review logic + API client
Files: `src/rating/reviews.ts` (pure: parseReview, reviewAuthorLabel, normalizeComment, commentCounter), `src/main/api.ts`; Test `tests/reviews.test.mjs`.
- [ ] Failing tests; implement; add to test:unit; commit.

### Task 5: UI — reviews section, form comment + anonymous, edit/delete
Files: `src/rating/ReviewsSection.tsx`, `src/rating/BathroomDetailsScreen.tsx`.
- [ ] Build; tsc; manual check in browser; commit.

### Task 6: Styling — theme, search field, cards, maintenance cards
Files: `src/main/theme.ts`, `src/2d/CampusMapScreen.tsx`, `src/rating/MaintenanceReportsSection.tsx`, place card styles.
- [ ] Build; manual check; commit.

### Task 7: Docs + final review
- [ ] README privacy/reviews, api-contract; root checks; PR; merge after CI.

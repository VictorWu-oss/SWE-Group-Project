# Reviews list, comments, author edit/delete, Apple Maps styling — design

**Approved:** 2026-12-06

## Intent

Make ratings social and trustworthy (see who said what, read comments) while
letting people stay anonymous, and make the app look and feel like Apple Maps.

## Decisions (from the conversation)

- New reviews store the author's username. A **Post anonymously** option hides
  the name from everyone else; the author can still edit/delete it.
- Older reviews (no author) show **Anonymous** and cannot be edited/deleted.
- Optional comment, trimmed, max 500 characters, plain text; blank = none.
- Edit/delete only by the signed-in author (403 otherwise, 401 signed out).
- After edit/delete, the bathroom's busyness falls back to the newest
  remaining review (or none).
- **See reviews (N)** on the place card expands a newest-first list; each
  review is its own card: name/Anonymous, stars, busyness, date, comment,
  and Edit/Delete on your own.
- Maintenance "Recent reports" stay separate, shown as bigger individual cards.
- Search bar: no focus box on web; blinking iOS-blue caret.
- Apple Maps look: system font, Apple grays (#F2F2F7, #8E8E93), iOS blue
  (#007AFF), white rounded cards with soft shadows.
- Non-goals: likes, moderation, review paging UI.

## API

- `reviews` gains `author_username TEXT`, `anonymous INTEGER NOT NULL DEFAULT
  0`, `comment TEXT`, `updated_at TEXT` (added on startup when missing).
- `POST /api/bathrooms/:id/reviews` accepts `comment?`, `anonymous?`.
- `GET /api/bathrooms/:id/reviews` (sign-in optional) →
  `{ reviews: [{ id, username|null, anonymous, cleanliness, busyness,
  comment|null, createdAt, updatedAt|null, isMine }] }`; never exposes the
  installation ID or an anonymous author.
- `PATCH /api/bathrooms/:id/reviews/:reviewId` (author) → `{ bathroom }`.
- `DELETE /api/bathrooms/:id/reviews/:reviewId` (author) → `{ bathroom }`.

## Approaches considered

Separate list endpoint shown inside the place card (chosen) vs. embedding all
reviews in the bathroom response (every map tap would download every review)
vs. a separate reviews page (breaks the Apple Maps place-card feel).

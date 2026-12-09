const losAngelesDate = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/Los_Angeles",
  year: "numeric",
  month: "2-digit",
  day: "2-digit"
});
const { mapDirectoryBathroom } = require("./directoryService");
const {
  featureCountsByBathroom,
  withFeatureReports
} = require("./featureReportService");
const { isUniqueConstraintError } = require("../db/database");
const { assertCleanText } = require("./moderation");
const busynessLevels = ["Low", "Medium", "High"];

function getLosAngelesDay(date = new Date()) {
  const parts = Object.fromEntries(
    losAngelesDate
      .formatToParts(date)
      .map(({ type, value }) => [type, value])
  );
  return `${parts.year}-${parts.month}-${parts.day}`;
}

class ReviewConflictError extends Error {
  constructor() {
    super(
      "You've already submitted today's review for this bathroom."
    );
    this.name = "ReviewConflictError";
    this.statusCode = 409;
  }
}

class BathroomNotFoundError extends Error {
  constructor() {
    super("Bathroom not found.");
    this.name = "BathroomNotFoundError";
    this.statusCode = 404;
  }
}

// Open (or in-progress) maintenance reports, newest first, keyed by bathroom,
// so the map and list can flag bathrooms with a known problem.
function openIssuesByBathroom(database, bathroomId) {
  const rows = database
    .prepare(
      `SELECT id, bathroom_id, category, description, status, created_at
       FROM maintenance_reports
       WHERE status IN ('open', 'in_progress')
         ${bathroomId ? "AND bathroom_id = ?" : ""}
       ORDER BY created_at DESC, id DESC`
    )
    .all(...(bathroomId ? [bathroomId] : []));
  const issues = new Map();
  for (const row of rows) {
    const list = issues.get(row.bathroom_id) ?? [];
    list.push({
      id: row.id,
      category: row.category,
      description: row.description,
      status: row.status,
      createdAt: row.created_at
    });
    issues.set(row.bathroom_id, list);
  }
  return issues;
}

function withOpenIssues(bathroom, issues) {
  return {
    ...bathroom,
    openIssues: issues.get(bathroom.id) ?? []
  };
}

function getBathroomSummaries(
  database,
  installationId,
  date = new Date(),
  search = ""
) {
  const issues = openIssuesByBathroom(database);
  const features = featureCountsByBathroom(database);
  return getBathroomRows(database, installationId, date, {
    search
  }).map((row) =>
    withFeatureReports(
      withOpenIssues(mapDirectoryBathroom(row, date), issues),
      features
    )
  );
}

function getBathroomSummary(
  database,
  bathroomId,
  installationId,
  date = new Date()
) {
  const [row] = getBathroomRows(
    database,
    installationId,
    date,
    { bathroomId }
  );
  return row
    ? withFeatureReports(
        withOpenIssues(
          mapDirectoryBathroom(row, date),
          openIssuesByBathroom(database, bathroomId)
        ),
        featureCountsByBathroom(database, bathroomId)
      )
    : null;
}

function getBathroomRows(
  database,
  installationId,
  date,
  { bathroomId, search } = {}
) {
  const filters = [];
  const parameters = [installationId, getLosAngelesDay(date)];
  if (typeof bathroomId === "string") {
    filters.push("b.id = ?");
    parameters.push(bathroomId);
  }
  const normalizedSearch =
    typeof search === "string" ? search.trim() : "";
  if (normalizedSearch) {
    filters.push(
      "(instr(lower(b.name), lower(?)) > 0 OR instr(lower(b.building), lower(?)) > 0)"
    );
    parameters.push(normalizedSearch, normalizedSearch);
  }
  const whereClause =
    filters.length > 0 ? `WHERE ${filters.join(" AND ")}` : "";
  return database
    .prepare(
      `
    SELECT b.*,
      COUNT(r.id) AS review_count,
      AVG(r.cleanliness) AS average_cleanliness,
      EXISTS (
        SELECT 1 FROM reviews today
        WHERE today.bathroom_id = b.id
          AND today.installation_id = ?
          AND today.review_day = ?
      ) AS reviewed_today
    FROM bathrooms b
    LEFT JOIN reviews r ON r.bathroom_id = b.id
    ${whereClause}
    GROUP BY b.id
    ORDER BY b.name COLLATE NOCASE
  `
    )
    .all(...parameters);
}

function submitReview(
  database,
  input,
  now = new Date(),
  authorUsername = null
) {
  const { bathroomId, installationId, cleanliness, busyness } =
    validateReviewInput(input);
  const { comment, anonymous } = validateReviewExtras(input);
  const day = getLosAngelesDay(now);
  const timestamp = now.toISOString();
  database.exec("BEGIN IMMEDIATE");
  try {
    if (
      !database
        .prepare("SELECT 1 FROM bathrooms WHERE id = ?")
        .get(bathroomId)
    ) {
      throw new BathroomNotFoundError();
    }

    const existing = database
      .prepare(
        `
      SELECT 1 FROM reviews
      WHERE installation_id = ? AND bathroom_id = ? AND review_day = ?
    `
      )
      .get(installationId, bathroomId, day);
    if (existing) throw new ReviewConflictError();

    database
      .prepare(
        `
      INSERT INTO reviews
        (bathroom_id, installation_id, review_day, cleanliness, busyness, created_at,
         author_username, anonymous, comment)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `
      )
      .run(
        bathroomId,
        installationId,
        day,
        cleanliness,
        busyness,
        timestamp,
        authorUsername,
        anonymous ? 1 : 0,
        comment
      );
    database
      .prepare(
        `
      UPDATE bathrooms SET busyness = ?, busyness_reported_at = ? WHERE id = ?
    `
      )
      .run(busyness, timestamp, bathroomId);
    database.exec("COMMIT");
  } catch (error) {
    database.exec("ROLLBACK");
    if (isUniqueConstraintError(error)) {
      throw new ReviewConflictError();
    }
    throw error;
  }

  return getBathroomSummary(
    database,
    bathroomId,
    installationId,
    now
  );
}

// Public review list, newest first. Anonymous reviews never reveal their
// author; isMine tells the signed-in viewer which reviews they can edit.
function listReviews(
  database,
  bathroomId,
  viewerUsername = null,
  { isAdmin = false } = {}
) {
  if (
    !database
      .prepare("SELECT 1 FROM bathrooms WHERE id = ?")
      .get(bathroomId)
  ) {
    throw new BathroomNotFoundError();
  }
  return database
    .prepare(
      `
    SELECT id, author_username, anonymous, cleanliness, busyness, comment,
      created_at, updated_at, demo
    FROM reviews
    WHERE bathroom_id = ?
    ORDER BY created_at DESC, id DESC
  `
    )
    .all(bathroomId)
    .map((row) => ({
      id: Number(row.id),
      username:
        row.anonymous || !row.author_username
          ? null
          : row.author_username,
      anonymous: Boolean(row.anonymous),
      demo: Boolean(row.demo),
      cleanliness: Number(row.cleanliness),
      busyness: row.busyness,
      comment: row.comment ?? null,
      createdAt: row.created_at,
      updatedAt: row.updated_at ?? null,
      canDelete:
        isAdmin ||
        (viewerUsername !== null &&
          row.author_username === viewerUsername),
      isMine:
        viewerUsername !== null &&
        row.author_username === viewerUsername
    }));
}

class ReviewNotFoundError extends Error {
  constructor() {
    super("Review not found.");
    this.name = "ReviewNotFoundError";
    this.statusCode = 404;
  }
}

class ReviewForbiddenError extends Error {
  constructor() {
    super("You can only change your own reviews.");
    this.name = "ReviewForbiddenError";
    this.statusCode = 403;
  }
}

function findOwnReview(
  database,
  bathroomId,
  reviewId,
  username,
  allowAdmin = false
) {
  const review = database
    .prepare(
      "SELECT id, author_username FROM reviews WHERE id = ? AND bathroom_id = ?"
    )
    .get(Number(reviewId), bathroomId);
  if (!review) throw new ReviewNotFoundError();
  if (allowAdmin) return review;
  if (
    !review.author_username ||
    review.author_username !== username
  ) {
    throw new ReviewForbiddenError();
  }
  return review;
}

// The bathroom shows the busyness of its most recent report; after an edit or
// delete that is the newest remaining review (by its latest change), or none.
function refreshBathroomBusyness(database, bathroomId) {
  const latest = database
    .prepare(
      `
    SELECT busyness, COALESCE(updated_at, created_at) AS reported_at
    FROM reviews
    WHERE bathroom_id = ?
    ORDER BY reported_at DESC, id DESC
    LIMIT 1
  `
    )
    .get(bathroomId);
  database
    .prepare(
      "UPDATE bathrooms SET busyness = ?, busyness_reported_at = ? WHERE id = ?"
    )
    .run(
      latest ? latest.busyness : null,
      latest ? latest.reported_at : null,
      bathroomId
    );
}

function updateReview(
  database,
  {
    bathroomId,
    reviewId,
    username,
    input,
    installationId = ""
  },
  now = new Date()
) {
  const review = findOwnReview(
    database,
    bathroomId,
    reviewId,
    username
  );
  if (
    typeof input !== "object" ||
    input === null ||
    Array.isArray(input)
  ) {
    throw Object.assign(
      new Error("A review request body is required."),
      { statusCode: 400 }
    );
  }
  const { cleanliness, busyness } = validateRatingFields(input);
  const { comment, anonymous } = validateReviewExtras(input);
  database
    .prepare(
      `
    UPDATE reviews
    SET cleanliness = ?, busyness = ?, comment = ?, anonymous = ?, updated_at = ?
    WHERE id = ?
  `
    )
    .run(
      cleanliness,
      busyness,
      comment,
      anonymous ? 1 : 0,
      now.toISOString(),
      review.id
    );
  refreshBathroomBusyness(database, bathroomId);
  return getBathroomSummary(
    database,
    bathroomId,
    installationId,
    now
  );
}

function deleteReview(
  database,
  {
    bathroomId,
    reviewId,
    username,
    installationId = "",
    isAdmin = false
  },
  now = new Date()
) {
  const review = findOwnReview(
    database,
    bathroomId,
    reviewId,
    username,
    isAdmin
  );
  database
    .prepare("DELETE FROM reviews WHERE id = ?")
    .run(review.id);
  refreshBathroomBusyness(database, bathroomId);
  return getBathroomSummary(
    database,
    bathroomId,
    installationId,
    now
  );
}

function validateRatingFields({ cleanliness, busyness }) {
  if (
    !Number.isInteger(cleanliness) ||
    cleanliness < 1 ||
    cleanliness > 5
  ) {
    throw Object.assign(
      new Error(
        "Cleanliness must be a whole number from 1 to 5."
      ),
      { statusCode: 400 }
    );
  }
  if (!busynessLevels.includes(busyness)) {
    throw Object.assign(
      new Error("Busyness must be Low, Medium, or High."),
      { statusCode: 400 }
    );
  }
  return { cleanliness, busyness };
}

function getReviewsByAuthor(database, username) {
  return database
    .prepare(
      `
    SELECT r.id, r.bathroom_id, r.anonymous, r.cleanliness, r.busyness, r.comment,
      r.created_at, r.updated_at, b.name AS bathroom_name
    FROM reviews r JOIN bathrooms b ON b.id = r.bathroom_id
    WHERE r.author_username = ?
    ORDER BY r.created_at DESC, r.id DESC
  `
    )
    .all(username)
    .map((row) => ({
      id: Number(row.id),
      bathroomId: row.bathroom_id,
      bathroomName: row.bathroom_name,
      anonymous: Boolean(row.anonymous),
      cleanliness: Number(row.cleanliness),
      busyness: row.busyness,
      comment: row.comment ?? null,
      createdAt: row.created_at,
      updatedAt: row.updated_at ?? null
    }));
}

const MAX_COMMENT_LENGTH = 500;

// Optional review fields: a comment (trimmed; blank means none) and whether
// to hide the author's name from other people.
function validateReviewExtras(input) {
  const { comment = null, anonymous = false } = input;
  if (comment !== null && typeof comment !== "string") {
    throw Object.assign(new Error("Comment must be text."), {
      statusCode: 400
    });
  }
  const trimmed = comment === null ? "" : comment.trim();
  if (trimmed.length > MAX_COMMENT_LENGTH) {
    throw Object.assign(
      new Error(
        `Comments can be at most ${MAX_COMMENT_LENGTH} characters.`
      ),
      { statusCode: 400 }
    );
  }
  if (typeof anonymous !== "boolean") {
    throw Object.assign(
      new Error("Anonymous must be true or false."),
      { statusCode: 400 }
    );
  }
  assertCleanText(trimmed);
  return { comment: trimmed || null, anonymous };
}

function validateReviewInput(input) {
  if (
    typeof input !== "object" ||
    input === null ||
    Array.isArray(input)
  ) {
    throw Object.assign(
      new Error("A review request body is required."),
      { statusCode: 400 }
    );
  }

  const { bathroomId, installationId, cleanliness, busyness } =
    input;
  if (
    typeof bathroomId !== "string" ||
    bathroomId.length === 0
  ) {
    throw Object.assign(
      new Error("A bathroom ID is required."),
      { statusCode: 400 }
    );
  }
  if (
    !Number.isInteger(cleanliness) ||
    cleanliness < 1 ||
    cleanliness > 5
  ) {
    throw Object.assign(
      new Error(
        "Cleanliness must be a whole number from 1 to 5."
      ),
      { statusCode: 400 }
    );
  }
  if (!busynessLevels.includes(busyness)) {
    throw Object.assign(
      new Error("Busyness must be Low, Medium, or High."),
      { statusCode: 400 }
    );
  }
  if (
    typeof installationId !== "string" ||
    !/^[A-Za-z0-9._:-]{8,128}$/.test(installationId)
  ) {
    throw Object.assign(
      new Error(
        "A valid anonymous installation ID is required."
      ),
      { statusCode: 400 }
    );
  }
  return { bathroomId, installationId, cleanliness, busyness };
}

module.exports = {
  BathroomNotFoundError,
  ReviewConflictError,
  deleteReview,
  getBathroomSummaries,
  getBathroomSummary,
  getLosAngelesDay,
  getReviewsByAuthor,
  refreshBathroomBusyness,
  listReviews,
  submitReview,
  updateReview
};

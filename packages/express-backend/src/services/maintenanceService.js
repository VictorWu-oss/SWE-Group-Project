const { assertCleanText } = require("./moderation");
const CATEGORIES = [
  "cleanliness",
  "supplies",
  "fixture",
  "accessibility",
  "safety",
  "other"
];
const STATUSES = [
  "open",
  "in_progress",
  "resolved",
  "dismissed"
];

class MaintenanceNotFoundError extends Error {
  constructor() {
    super("Maintenance report not found.");
    this.statusCode = 404;
  }
}

function validateMaintenanceDescription(description) {
  if (typeof description !== "string") {
    throw validationError(
      "Description must contain between 5 and 500 characters."
    );
  }
  const trimmed = description.trim();
  const characterCount = Array.from(trimmed).length;
  if (characterCount < 5 || characterCount > 500) {
    throw validationError(
      "Description must contain between 5 and 500 characters."
    );
  }
  assertCleanText(trimmed);
  return trimmed;
}

function createMaintenanceReport(
  database,
  bathroomId,
  input,
  now = new Date(),
  reporterUsername = null
) {
  if (!isRecord(input))
    throw validationError(
      "A maintenance report body is required."
    );
  const { installationId, category, description } = input;
  if (!CATEGORIES.includes(category)) {
    throw validationError(
      `Category must be one of: ${CATEGORIES.join(", ")}.`
    );
  }
  const validatedDescription =
    validateMaintenanceDescription(description);
  if (
    typeof installationId !== "string" ||
    !/^[A-Za-z0-9._:-]{8,128}$/.test(installationId)
  ) {
    throw validationError(
      "A valid anonymous installation ID is required."
    );
  }
  if (
    !database
      .prepare("SELECT 1 FROM bathrooms WHERE id = ?")
      .get(bathroomId)
  ) {
    throw Object.assign(new Error("Bathroom not found."), {
      statusCode: 404
    });
  }

  const timestamp = now.toISOString();
  const result = database
    .prepare(
      `
    INSERT INTO maintenance_reports
      (bathroom_id, installation_id, category, description, status, created_at, updated_at,
       reporter_username)
    VALUES (?, ?, ?, ?, 'open', ?, ?, ?)
  `
    )
    .run(
      bathroomId,
      installationId,
      category,
      validatedDescription,
      timestamp,
      timestamp,
      reporterUsername
    );
  return getMaintenanceReport(
    database,
    Number(result.lastInsertRowid)
  );
}

const REPORT_COLUMNS =
  "id, bathroom_id, category, description, status, created_at, updated_at, resolved_at, resolved_by";

function getMaintenanceReports(
  database,
  bathroomId,
  { isAdmin = false } = {}
) {
  return database
    .prepare(
      `
    SELECT ${REPORT_COLUMNS}
    FROM maintenance_reports
    WHERE bathroom_id = ?
    ORDER BY created_at DESC
    LIMIT 50
  `
    )
    .all(bathroomId)
    .map((row) => ({ ...mapReport(row), canDelete: isAdmin }));
}

function findReport(database, bathroomId, reportId) {
  const row = database
    .prepare(
      "SELECT id FROM maintenance_reports WHERE id = ? AND bathroom_id = ?"
    )
    .get(Number(reportId), bathroomId);
  if (!row) throw new MaintenanceNotFoundError();
  return Number(row.id);
}

// Community resolution: any signed-in user can mark a report resolved; the
// card shows who did and when.
function resolveMaintenanceReport(
  database,
  bathroomId,
  reportId,
  username,
  now = new Date()
) {
  const id = findReport(database, bathroomId, reportId);
  const timestamp = now.toISOString();
  database
    .prepare(
      `
    UPDATE maintenance_reports
    SET status = 'resolved', resolved_at = ?, resolved_by = ?, updated_at = ?, updated_by = ?
    WHERE id = ?
  `
    )
    .run(timestamp, username, timestamp, username, id);
  return getMaintenanceReport(database, id);
}

function deleteMaintenanceReport(
  database,
  bathroomId,
  reportId
) {
  const id = findReport(database, bathroomId, reportId);
  database
    .prepare("DELETE FROM maintenance_reports WHERE id = ?")
    .run(id);
}

function getReportsByReporter(database, username) {
  return database
    .prepare(
      `
    SELECT r.id, r.bathroom_id, r.category, r.description, r.status, r.created_at,
      r.updated_at, r.resolved_at, r.resolved_by, b.name AS bathroom_name
    FROM maintenance_reports r JOIN bathrooms b ON b.id = r.bathroom_id
    WHERE r.reporter_username = ?
    ORDER BY r.created_at DESC
  `
    )
    .all(username)
    .map((row) => ({
      ...mapReport(row),
      bathroomName: row.bathroom_name
    }));
}

function updateMaintenanceStatus(
  database,
  reportId,
  input,
  now = new Date(),
  adminName = "authorized administrator"
) {
  if (!isRecord(input) || !STATUSES.includes(input.status)) {
    throw validationError(
      `Status must be one of: ${STATUSES.join(", ")}.`
    );
  }
  const result = database
    .prepare(
      `
    UPDATE maintenance_reports
    SET status = ?, updated_at = ?, updated_by = ?
    WHERE id = ?
  `
    )
    .run(input.status, now.toISOString(), adminName, reportId);
  if (result.changes === 0)
    throw new MaintenanceNotFoundError();
  return getMaintenanceReport(database, reportId);
}

function getMaintenanceReport(database, id) {
  const row = database
    .prepare(
      `
    SELECT ${REPORT_COLUMNS}
    FROM maintenance_reports WHERE id = ?
  `
    )
    .get(id);
  return row ? mapReport(row) : null;
}

function mapReport(row) {
  return {
    id: row.id,
    bathroomId: row.bathroom_id,
    category: row.category,
    description: row.description,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    resolvedAt: row.resolved_at ?? null,
    resolvedBy: row.resolved_by ?? null
  };
}

function isRecord(value) {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value)
  );
}

function validationError(message) {
  return Object.assign(new Error(message), { statusCode: 400 });
}

module.exports = {
  CATEGORIES,
  STATUSES,
  createMaintenanceReport,
  deleteMaintenanceReport,
  getMaintenanceReports,
  getReportsByReporter,
  resolveMaintenanceReport,
  updateMaintenanceStatus,
  validateMaintenanceDescription
};

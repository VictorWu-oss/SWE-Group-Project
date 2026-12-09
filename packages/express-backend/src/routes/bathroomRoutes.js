const express = require("express");
const {
  getBathroomSummaries,
  deleteReview,
  getBathroomSummary,
  listReviews,
  submitReview,
  updateReview
} = require("../services/reviewService");
const {
  getMaintenanceReports,
  createMaintenanceReport,
  deleteMaintenanceReport,
  resolveMaintenanceReport,
  updateMaintenanceStatus
} = require("../services/maintenanceService");
const {
  updateBathroomDirectory
} = require("../services/directoryService");
const {
  getMyFeatureReports,
  saveFeatureReports
} = require("../services/featureReportService");
const { timingSafeEqual } = require("node:crypto");

function createBathroomRouter(
  database,
  {
    adminToken,
    adminName,
    requireUser = (_request, _response, next) => next(),
    optionalUser = (_request, _response, next) => next(),
    isAdmin = () => false
  }
) {
  const router = express.Router();

  router.get("/", (request, response) => {
    const installationId = request.query.installationId || "";
    const search = request.query.search || "";
    if (
      typeof installationId !== "string" ||
      typeof search !== "string"
    ) {
      return response.status(400).json({
        error: "Installation ID and search must be strings."
      });
    }
    return response.json({
      bathrooms: getBathroomSummaries(
        database,
        installationId,
        new Date(),
        search
      )
    });
  });

  router.get("/:bathroomId", (request, response) => {
    const installationId = request.query.installationId || "";
    if (typeof installationId !== "string") {
      return response
        .status(400)
        .json({ error: "Installation ID must be a string." });
    }
    const bathroom = getBathroomSummary(
      database,
      request.params.bathroomId,
      installationId
    );
    if (!bathroom)
      return response
        .status(404)
        .json({ error: "Bathroom not found." });
    return response.json({ bathroom });
  });

  router.get(
    "/:bathroomId/reviews",
    optionalUser,
    (request, response, next) => {
      try {
        return response.json({
          reviews: listReviews(
            database,
            request.params.bathroomId,
            request.user?.username ?? null,
            { isAdmin: isAdmin(request.user?.username) }
          )
        });
      } catch (error) {
        return sendServiceError(error, response, next);
      }
    }
  );

  router.post(
    "/:bathroomId/reviews",
    requireUser,
    (request, response, next) => {
      try {
        const requestBody = request.body;
        const reviewInput =
          typeof requestBody === "object" &&
          requestBody !== null &&
          !Array.isArray(requestBody)
            ? {
                ...requestBody,
                bathroomId: request.params.bathroomId
              }
            : requestBody;
        const bathroom = submitReview(
          database,
          reviewInput,
          new Date(),
          request.user?.username ?? null
        );
        return response.status(201).json({ bathroom });
      } catch (error) {
        if (error.statusCode) {
          return response
            .status(error.statusCode)
            .json({ error: error.message });
        }
        return next(error);
      }
    }
  );

  // Author-only changes to an existing review. installationId (query) only
  // personalizes the returned summary's reviewedToday flag.
  router.patch(
    "/:bathroomId/reviews/:reviewId",
    requireUser,
    (request, response, next) => {
      try {
        const bathroom = updateReview(database, {
          bathroomId: request.params.bathroomId,
          reviewId: request.params.reviewId,
          username: request.user.username,
          input: request.body,
          installationId: String(
            request.query.installationId || ""
          )
        });
        return response.json({ bathroom });
      } catch (error) {
        return sendServiceError(error, response, next);
      }
    }
  );

  router.delete(
    "/:bathroomId/reviews/:reviewId",
    requireUser,
    (request, response, next) => {
      try {
        const bathroom = deleteReview(database, {
          bathroomId: request.params.bathroomId,
          reviewId: request.params.reviewId,
          username: request.user.username,
          isAdmin: isAdmin(request.user.username),
          installationId: String(
            request.query.installationId || ""
          )
        });
        return response.json({ bathroom });
      } catch (error) {
        return sendServiceError(error, response, next);
      }
    }
  );

  // A signed-in user's own amenity/accessibility answers for one bathroom.
  router.get(
    "/:bathroomId/feature-reports",
    requireUser,
    (request, response) =>
      response.json({
        mine: getMyFeatureReports(
          database,
          request.user.username,
          request.params.bathroomId
        )
      })
  );

  // Body: { features: { hooks: true, grabBars: false, shelves: null } }.
  // null clears that answer. Returns the updated bathroom and the user's answers.
  router.put(
    "/:bathroomId/feature-reports",
    requireUser,
    (request, response, next) => {
      try {
        const mine = saveFeatureReports(
          database,
          request.user.username,
          request.params.bathroomId,
          request.body?.features
        );
        const installationId =
          typeof request.query.installationId === "string"
            ? request.query.installationId
            : "";
        return response.json({
          bathroom: getBathroomSummary(
            database,
            request.params.bathroomId,
            installationId
          ),
          mine
        });
      } catch (error) {
        if (error.statusCode)
          return response
            .status(error.statusCode)
            .json({ error: error.message });
        return next(error);
      }
    }
  );

  router.patch(
    "/:bathroomId/directory",
    (request, response, next) => {
      if (!authorizeAdmin(request, response, adminToken))
        return undefined;
      try {
        const row = updateBathroomDirectory(
          database,
          request.params.bathroomId,
          request.body,
          new Date(),
          adminName
        );
        return response.json({
          bathroom: getBathroomSummary(database, row.id, "")
        });
      } catch (error) {
        return sendServiceError(error, response, next);
      }
    }
  );

  router.get(
    "/:bathroomId/maintenance-reports",
    optionalUser,
    (request, response) => {
      if (
        !database
          .prepare("SELECT 1 FROM bathrooms WHERE id = ?")
          .get(request.params.bathroomId)
      ) {
        return response
          .status(404)
          .json({ error: "Bathroom not found." });
      }
      return response.json({
        reports: getMaintenanceReports(
          database,
          request.params.bathroomId,
          { isAdmin: isAdmin(request.user?.username) }
        )
      });
    }
  );

  router.post(
    "/:bathroomId/maintenance-reports",
    optionalUser,
    (request, response, next) => {
      try {
        const report = createMaintenanceReport(
          database,
          request.params.bathroomId,
          request.body,
          new Date(),
          request.user?.username ?? null
        );
        return response.status(201).json({
          report: {
            ...report,
            canDelete: isAdmin(request.user?.username)
          }
        });
      } catch (error) {
        return sendServiceError(error, response, next);
      }
    }
  );

  router.post(
    "/:bathroomId/maintenance-reports/:reportId/resolve",
    requireUser,
    (request, response, next) => {
      try {
        const report = resolveMaintenanceReport(
          database,
          request.params.bathroomId,
          request.params.reportId,
          request.user.username
        );
        return response.json({ report });
      } catch (error) {
        return sendServiceError(error, response, next);
      }
    }
  );

  router.delete(
    "/:bathroomId/maintenance-reports/:reportId",
    requireUser,
    (request, response, next) => {
      if (!isAdmin(request.user.username)) {
        return response
          .status(403)
          .json({ error: "Only an admin can delete reports." });
      }
      try {
        deleteMaintenanceReport(
          database,
          request.params.bathroomId,
          request.params.reportId
        );
        return response.json({ deleted: true });
      } catch (error) {
        return sendServiceError(error, response, next);
      }
    }
  );

  router.patch(
    "/maintenance-reports/:reportId",
    (request, response, next) => {
      if (!authorizeAdmin(request, response, adminToken))
        return undefined;
      const reportId = Number(request.params.reportId);
      if (!Number.isSafeInteger(reportId) || reportId < 1) {
        return response.status(400).json({
          error:
            "Maintenance report ID must be a positive integer."
        });
      }
      try {
        const report = updateMaintenanceStatus(
          database,
          reportId,
          request.body,
          new Date(),
          adminName
        );
        return response.json({ report });
      } catch (error) {
        return sendServiceError(error, response, next);
      }
    }
  );

  return router;
}

function authorizeAdmin(request, response, expectedToken) {
  if (!expectedToken) {
    response.status(503).json({
      error: "Administrative actions are not configured."
    });
    return false;
  }
  const authorization = request.get("authorization") || "";
  const suppliedToken = authorization.startsWith("Bearer ")
    ? authorization.slice("Bearer ".length)
    : "";
  const expected = Buffer.from(expectedToken);
  const supplied = Buffer.from(suppliedToken);
  if (
    expected.length !== supplied.length ||
    !timingSafeEqual(expected, supplied)
  ) {
    response.status(401).json({
      error: "A valid administrator token is required."
    });
    return false;
  }
  return true;
}

function sendServiceError(error, response, next) {
  if (error.statusCode)
    return response
      .status(error.statusCode)
      .json({ error: error.message });
  return next(error);
}

module.exports = { createBathroomRouter };

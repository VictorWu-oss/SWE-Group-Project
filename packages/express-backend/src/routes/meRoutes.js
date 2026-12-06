const express = require("express");
const {
  getReviewsByAuthor
} = require("../services/reviewService");
const {
  getReportsByReporter
} = require("../services/maintenanceService");

// The signed-in user's own reviews (including anonymous ones) and reports.
function createMeRouter(database, { requireUser }) {
  const router = express.Router();
  router.use(requireUser);
  router.get("/reviews", (request, response) =>
    response.json({
      reviews: getReviewsByAuthor(
        database,
        request.user.username
      )
    })
  );
  router.get("/reports", (request, response) =>
    response.json({
      reports: getReportsByReporter(
        database,
        request.user.username
      )
    })
  );
  return router;
}

module.exports = { createMeRouter };

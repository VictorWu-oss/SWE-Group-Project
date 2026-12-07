const express = require("express");
const {
  getReviewsByAuthor
} = require("../services/reviewService");
const {
  getReportsByReporter
} = require("../services/maintenanceService");
const {
  addFavorite,
  listFavorites,
  removeFavorite
} = require("../services/favoriteService");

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
  router.get("/favorites", (request, response) =>
    response.json({
      favorites: listFavorites(database, request.user.username)
    })
  );
  router.put("/favorites/:bathroomId", (request, response) => {
    const added = addFavorite(
      database,
      request.user.username,
      request.params.bathroomId
    );
    if (!added)
      return response
        .status(404)
        .json({ error: "Bathroom not found." });
    return response.json({
      favorites: listFavorites(database, request.user.username)
    });
  });
  router.delete(
    "/favorites/:bathroomId",
    (request, response) => {
      removeFavorite(
        database,
        request.user.username,
        request.params.bathroomId
      );
      return response.json({
        favorites: listFavorites(
          database,
          request.user.username
        )
      });
    }
  );
  return router;
}

module.exports = { createMeRouter };

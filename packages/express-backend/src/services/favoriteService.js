// Bathrooms a signed-in user has starred, oldest star first.
function listFavorites(database, username) {
  return database
    .prepare(
      "SELECT bathroom_id FROM favorites WHERE username = ? ORDER BY created_at, rowid"
    )
    .all(username)
    .map((row) => row.bathroom_id);
}

// Returns false when the bathroom does not exist. Starring twice is a no-op.
function addFavorite(
  database,
  username,
  bathroomId,
  now = new Date()
) {
  const exists = database
    .prepare("SELECT 1 FROM bathrooms WHERE id = ?")
    .get(bathroomId);
  if (!exists) return false;
  database
    .prepare(
      "INSERT OR IGNORE INTO favorites (username, bathroom_id, created_at) VALUES (?, ?, ?)"
    )
    .run(username, bathroomId, now.toISOString());
  return true;
}

function removeFavorite(database, username, bathroomId) {
  database
    .prepare(
      "DELETE FROM favorites WHERE username = ? AND bathroom_id = ?"
    )
    .run(username, bathroomId);
}

module.exports = { addFavorite, listFavorites, removeFavorite };

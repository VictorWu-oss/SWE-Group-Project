const bcrypt = require("bcryptjs");
const { refreshBathroomBusyness } = require("./reviewService");

// Deletes a user's account and reviews after re-checking their password.
// Their maintenance reports stay (facilities still need them) but lose the
// reporter's name. Busyness is recomputed for bathrooms they had reviewed.
async function deleteAccount(
  database,
  signedInUsername,
  input
) {
  const { username, password } =
    typeof input === "object" && input !== null ? input : {};
  if (
    typeof username !== "string" ||
    typeof password !== "string"
  ) {
    throw Object.assign(
      new Error(
        "Enter your username and password to delete your account."
      ),
      { statusCode: 400 }
    );
  }
  if (username.trim() !== signedInUsername) {
    throw Object.assign(
      new Error(
        "That is not the username you are signed in as."
      ),
      { statusCode: 400 }
    );
  }
  const user = database
    .prepare(
      "SELECT password_hash FROM users WHERE username = ?"
    )
    .get(signedInUsername);
  if (
    !user ||
    !(await bcrypt.compare(password, user.password_hash))
  ) {
    throw Object.assign(
      new Error("Invalid username or password."),
      {
        statusCode: 401
      }
    );
  }

  const bathroomIds = database
    .prepare(
      "SELECT DISTINCT bathroom_id FROM reviews WHERE author_username = ?"
    )
    .all(signedInUsername)
    .map((row) => row.bathroom_id);
  database
    .prepare("DELETE FROM reviews WHERE author_username = ?")
    .run(signedInUsername);
  database
    .prepare(
      "UPDATE maintenance_reports SET reporter_username = NULL WHERE reporter_username = ?"
    )
    .run(signedInUsername);
  database
    .prepare("DELETE FROM favorites WHERE username = ?")
    .run(signedInUsername);
  database
    .prepare("DELETE FROM feature_reports WHERE username = ?")
    .run(signedInUsername);
  database
    .prepare("DELETE FROM users WHERE username = ?")
    .run(signedInUsername);
  for (const bathroomId of bathroomIds) {
    refreshBathroomBusyness(database, bathroomId);
  }
}

module.exports = { deleteAccount };

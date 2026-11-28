/*
What this file does:
1. Checks the user's authenticated team.
2. Determines which document teams that user is allowed to access.
3. Removes documents belonging to other teams.
4. Excludes superseded documents.
5. Returns only permitted, current document records.
Notice that this file does not read the user's question to determine their permissions. The API authentication layer will supply the team later.
*/

const VALID_TEAMS = ["all", "finance", "hr"];

/**
 * Returns the document teams an authenticated user may access.
 */
function getAllowedTeams(authenticatedTeam) {
  if (!VALID_TEAMS.includes(authenticatedTeam)) {
    throw new Error("Invalid authenticated team.");
  }

  if (authenticatedTeam === "all") {
    return ["all"];
  }

  return [authenticatedTeam, "all"];
}

/**
 * Filters documents before they are used in retrieval.
 * Superseded documents are excluded from normal searches.
 */
function filterAccessibleRecords(records, authenticatedTeam) {
  const allowedTeams = getAllowedTeams(authenticatedTeam);

  return records.filter(
    (record) =>
      allowedTeams.includes(record.team) && record.status === "current"
  );
}

module.exports = {
  getAllowedTeams,
  filterAccessibleRecords
};

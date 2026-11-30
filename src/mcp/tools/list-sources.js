const fs = require("fs");
const path = require("path");

const { getAllowedTeams } = require("../../retrieval/access-control");

const SECTIONS_PATH = path.join(
  __dirname,
  "../../../data/processed/sections.json"
);

function listSources({ authenticatedTeam }) {
  const allowedTeams = getAllowedTeams(authenticatedTeam);

  const sections = JSON.parse(fs.readFileSync(SECTIONS_PATH, "utf8"));

  // Include only accessible, current document sections.
  const accessibleSections = sections.filter(
    (section) =>
      allowedTeams.includes(section.team) && section.status === "current"
  );

  // Group sections so each document appears only once.
  const sourceMap = new Map();

  for (const section of accessibleSections) {
    const key = `${section.documentId}:${section.version}`;

    if (!sourceMap.has(key)) {
      sourceMap.set(key, {
        documentId: section.documentId,
        title: section.title,
        team: section.team,
        sourceFile: section.sourceFile,
        date: section.date,
        version: section.version,
        status: section.status,
        sectionCount: 0
      });
    }

    sourceMap.get(key).sectionCount++;
  }

  return {
    sources: [...sourceMap.values()].sort((a, b) =>
      a.title.localeCompare(b.title)
    )
  };
}

module.exports = {
  listSources
};

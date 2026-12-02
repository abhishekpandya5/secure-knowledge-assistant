const fs = require("fs");
const path = require("path");

const { sanitizeEvidence } = require("../../agent/evidence");

const { filterAccessibleRecords } = require("../../retrieval/access-control");

const SECTIONS_PATH = path.join(
  __dirname,
  "../../../data/processed/sections.json"
);

const NOT_FOUND_MESSAGE = "Document section not found.";

function getDocumentSection({ sectionId, authenticatedTeam }) {
  if (!sectionId || !sectionId.trim()) {
    throw new Error("Section ID is required.");
  }

  const sections = JSON.parse(fs.readFileSync(SECTIONS_PATH, "utf8"));

  // Apply access control before looking up the requested section.
  const accessibleSections = filterAccessibleRecords(
    sections,
    authenticatedTeam
  );

  const section = accessibleSections.find(
    (item) => item.sectionId === sectionId
  );

  // Identical response for inaccessible and nonexistent sections.
  if (!section) {
    return {
      found: false,
      message: NOT_FOUND_MESSAGE
    };
  }

  return {
    found: true,
    section: {
      documentId: section.documentId,
      title: section.title,
      team: section.team,
      heading: section.heading,
      content: sanitizeEvidence(section.content),
      sourceFile: section.sourceFile,
      startLine: section.startLine,
      endLine: section.endLine,
      date: section.date,
      version: section.version,
      status: section.status,
      sectionId: section.sectionId
    }
  };
}

module.exports = {
  getDocumentSection
};

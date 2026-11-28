const fs = require("fs");
const path = require("path");

const DOCUMENTS_DIR = path.join(__dirname, "../../data/documents");
const OUTPUT_FILE = path.join(__dirname, "../../data/processed/sections.json");

// Read simple YAML frontmatter (key: value pairs).
function extractMetadata(lines, fileName) {
  if (lines[0]?.trim() !== "---") {
    throw new Error(`${fileName}: YAML metadata is missing.`);
  }

  const endIndex = lines.findIndex(
    (line, index) => index > 0 && line.trim() === "---"
  );

  if (endIndex === -1) {
    throw new Error(`${fileName}: YAML metadata is not closed.`);
  }

  const metadata = {};

  for (const line of lines.slice(1, endIndex)) {
    const match = line.match(/^([a-zA-Z_]+):\s*(.*)$/);

    if (match) {
      metadata[match[1]] = match[2].trim().replace(/^["']|["']$/g, "");
    }
  }

  const required = ["title", "doc_id", "team", "date", "version", "status"];

  for (const field of required) {
    if (!metadata[field]) {
      throw new Error(`${fileName}: Missing metadata field '${field}'.`);
    }
  }

  if (!["all", "finance", "hr"].includes(metadata.team)) {
    throw new Error(`${fileName}: Invalid team '${metadata.team}'.`);
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(metadata.date)) {
    throw new Error(`${fileName}: Invalid date '${metadata.date}'.`);
  }

  return {
    metadata,
    bodyLines: lines.slice(endIndex + 1),
    bodyStartLine: endIndex + 2
  };
}

// Split document content into sections using Markdown headings.
function splitIntoSections(bodyLines, bodyStartLine, metadata, fileName) {
  const headings = [];

  bodyLines.forEach((line, index) => {
    const match = line.match(/^(#{1,6})\s+(.+?)\s*#*\s*$/);

    if (match) {
      headings.push({
        level: match[1].length,
        title: match[2].trim(),
        index
      });
    }
  });

  const sections = [];

  // If there are no headings, preserve the complete document body.
  if (headings.length === 0) {
    const content = bodyLines.join("\n").trim();

    if (content) {
      sections.push({
        documentId: metadata.doc_id,
        title: metadata.title,
        team: metadata.team,
        date: metadata.date,
        version: metadata.version,
        status: metadata.status,
        sourceFile: fileName,
        heading: "Full document",
        sectionPath: ["Full document"],
        headingLevel: 0,
        startLine: bodyStartLine,
        endLine: bodyStartLine + bodyLines.length - 1,
        content
      });
    }

    return sections;
  }

  const hierarchy = [];

  for (let i = 0; i < headings.length; i++) {
    const heading = headings[i];

    // Skip H1: it is normally the document title.
    if (heading.level === 1) {
      continue;
    }

    const nextHeading = headings
      .slice(i + 1)
      .find((item) => item.level <= heading.level);

    const endIndex = nextHeading ? nextHeading.index : bodyLines.length;

    const content = bodyLines
      .slice(heading.index + 1, endIndex)
      .join("\n")
      .trim();

    // Maintain the parent/child heading hierarchy.
    while (
      hierarchy.length > 0 &&
      hierarchy[hierarchy.length - 1].level >= heading.level
    ) {
      hierarchy.pop();
    }

    const sectionPath = [...hierarchy.map((item) => item.title), heading.title];

    hierarchy.push(heading);

    if (!content) {
      continue;
    }

    sections.push({
      documentId: metadata.doc_id,
      title: metadata.title,
      team: metadata.team,
      date: metadata.date,
      version: metadata.version,
      status: metadata.status,
      sourceFile: fileName,
      heading: heading.title,
      sectionPath,
      headingLevel: heading.level,
      startLine: bodyStartLine + heading.index,
      endLine: bodyStartLine + endIndex - 1,
      content
    });
  }

  return sections;
}

// Main ingestion process.
function ingestDocuments() {
  const files = fs
    .readdirSync(DOCUMENTS_DIR)
    .filter((file) => file.endsWith(".md"))
    .sort();

  const allSections = [];
  const errors = [];

  for (const fileName of files) {
    try {
      const filePath = path.join(DOCUMENTS_DIR, fileName);
      const fileContent = fs.readFileSync(filePath, "utf8");
      const lines = fileContent.split(/\r?\n/);

      const { metadata, bodyLines, bodyStartLine } = extractMetadata(
        lines,
        fileName
      );

      const sections = splitIntoSections(
        bodyLines,
        bodyStartLine,
        metadata,
        fileName
      );

      allSections.push(...sections);

      console.log(`Processed: ${fileName} (${sections.length} sections)`);
    } catch (error) {
      errors.push({ fileName, message: error.message });
      console.error(`Failed: ${fileName} - ${error.message}`);
    }
  }

  // Give each section a stable identifier.
  allSections.forEach((section, index) => {
    section.sectionId = [
      section.documentId,
      section.version,
      section.startLine,
      index
    ].join("-");
  });

  fs.mkdirSync(path.dirname(OUTPUT_FILE), { recursive: true });

  fs.writeFileSync(OUTPUT_FILE, JSON.stringify(allSections, null, 2), "utf8");

  console.log("\n--- Ingestion Summary ---");
  console.log(`Documents found: ${files.length}`);
  console.log(`Sections created: ${allSections.length}`);
  console.log(`Errors: ${errors.length}`);
  console.log(`Output: ${OUTPUT_FILE}`);

  if (errors.length > 0) {
    process.exitCode = 1;
  }
}

ingestDocuments();

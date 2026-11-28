
const CHUNK_SIZE = 1200;
const CHUNK_OVERLAP = 200;

function splitIntoChunks(section) {
  const text = section.content.trim();
  const chunks = [];

  let start = 0;
  let chunkIndex = 0;

  while (start < text.length) {
    let end = Math.min(start + CHUNK_SIZE, text.length);

    // Try to end at a word boundary.
    if (end < text.length) {
      const lastSpace = text.lastIndexOf(" ", end);

      if (lastSpace > start) {
        end = lastSpace;
      }
    }

    const chunkText = text.slice(start, end).trim();

    if (chunkText) {
      chunks.push({
        ...section,
        sectionContent: section.content,
        content: chunkText,
        chunkId: `${section.sectionId}-chunk-${chunkIndex}`,
        chunkIndex
      });

      chunkIndex++;
    }

    if (end >= text.length) {
      break;
    }

    // Overlap retains some context between consecutive chunks.
    start = end - CHUNK_OVERLAP;
  }

  return chunks;
}

function chunkSections(sections) {
  return sections.flatMap(splitIntoChunks);
}

module.exports = {
  splitIntoChunks,
  chunkSections
};

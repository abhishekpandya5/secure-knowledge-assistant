const { sanitizeEvidence } = require("../../agent/evidence");

const { searchSimilarChunks } = require("../../retrieval/retriever");

const { rerankResults } = require("../../retrieval/reranker");

/**
 * Searches company knowledge using the authenticated user's permissions.
 *
 * query: The user's search question.
 * authenticatedTeam: Supplied by the trusted server, never by the user.
 */
async function searchKnowledge({ query, authenticatedTeam, limit = 5 }) {
  if (!query || !query.trim()) {
    throw new Error("Search query cannot be empty.");
  }

  if (!Number.isInteger(limit) || limit < 1 || limit > 10) {
    throw new Error("Limit must be between 1 and 10.");
  }

  // Retrieve a larger candidate pool.
  // Access control is still applied inside searchSimilarChunks.
  const candidates = await searchSimilarChunks(query, authenticatedTeam, 20);

  // Rerank all candidates using semantic and keyword relevance.
  const rerankedResults = rerankResults(query, candidates);

  // Return only the requested number of results.
  return {
    query,
    results: rerankedResults.slice(0, limit).map((result) => ({
      documentId: result.documentId,
      title: result.title,
      team: result.team,
      heading: result.heading,
      content: sanitizeEvidence(result.content),
      sourceFile: result.sourceFile,
      startLine: result.startLine,
      endLine: result.endLine,
      date: result.date,
      version: result.version,
      status: result.status,
      sectionId: result.sectionId,
      similarity: result.similarity,
      keywordScore: result.keywordScore,
      rerankScore: result.rerankScore
    }))
  };
}

module.exports = {
  searchKnowledge
};

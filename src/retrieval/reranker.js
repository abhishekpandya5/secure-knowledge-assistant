const STOP_WORDS = new Set([
  "a",
  "an",
  "the",
  "is",
  "are",
  "was",
  "were",
  "do",
  "does",
  "did",
  "how",
  "what",
  "when",
  "where",
  "why",
  "who",
  "which",
  "for",
  "to",
  "of",
  "in",
  "on",
  "at",
  "and",
  "or",
  "with",
  "i",
  "you",
  "we",
  "they",
  "it",
  "my",
  "your",
  "me",
  "can",
  "could",
  "should",
  "would"
]);

// Extract meaningful words from text.
function tokenize(text) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((word) => word.length > 1 && !STOP_WORDS.has(word));
}

// Calculate how many query keywords appear in a document chunk.
function calculateKeywordScore(query, content) {
  const queryWords = [...new Set(tokenize(query))];

  if (queryWords.length === 0) {
    return 0;
  }

  const contentWords = new Set(tokenize(content));

  const matchedWords = queryWords.filter((word) => contentWords.has(word));

  return matchedWords.length / queryWords.length;
}

// Reorder semantic search results using keyword relevance too.
function rerankResults(query, results) {
  return results
    .map((result) => {
      const keywordScore = calculateKeywordScore(
        query,
        `${result.title || ""} ${result.heading || ""} ${result.content}`
      );

      // Keyword overlap gets more weight so exact topic terms (e.g. "facilities")
      // can lift the right section above semantically similar but off-topic ones.
      const rerankScore = 0.6 * result.similarity + 0.4 * keywordScore;

      return {
        ...result,
        keywordScore,
        rerankScore
      };
    })
    .sort((a, b) => b.rerankScore - a.rerankScore);
}

module.exports = {
  tokenize,
  calculateKeywordScore,
  rerankResults
};

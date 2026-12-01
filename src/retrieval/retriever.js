const fs = require("fs");
const path = require("path");

const { generateEmbedding } = require("./embed");
const { filterAccessibleRecords } = require("./access-control");

const VECTOR_STORE_PATH = path.join(
  __dirname,
  "../../data/vector-store/chunks.json"
);

const DEFAULT_TOP_K = 5;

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
  "would",
  "say"
]);

function loadVectorStore() {
  if (!fs.existsSync(VECTOR_STORE_PATH)) {
    throw new Error(
      "Vector store not found. Please build the vector store first."
    );
  }

  return JSON.parse(fs.readFileSync(VECTOR_STORE_PATH, "utf8"));
}

function cosineSimilarity(vectorA, vectorB) {
  if (vectorA.length !== vectorB.length) {
    throw new Error("Embedding dimensions do not match.");
  }

  let dotProduct = 0;
  let magnitudeA = 0;
  let magnitudeB = 0;

  for (let i = 0; i < vectorA.length; i++) {
    dotProduct += vectorA[i] * vectorB[i];
    magnitudeA += vectorA[i] * vectorA[i];
    magnitudeB += vectorB[i] * vectorB[i];
  }

  if (magnitudeA === 0 || magnitudeB === 0) {
    return 0;
  }

  return dotProduct / (Math.sqrt(magnitudeA) * Math.sqrt(magnitudeB));
}

function normalizeWords(text) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((word) => word.length > 1 && !STOP_WORDS.has(word))
    .map((word) =>
      word.length > 4 && word.endsWith("s") ? word.slice(0, -1) : word
    );
}

async function searchSimilarChunks(
  query,
  authenticatedTeam,
  topK = DEFAULT_TOP_K
) {
  if (!query || !query.trim()) {
    throw new Error("Search query cannot be empty.");
  }

  if (!Number.isInteger(topK) || topK < 1) {
    throw new Error("topK must be a positive integer.");
  }

  const allRecords = loadVectorStore();

  // Security: filter permissions before either retrieval method.
  const accessibleRecords = filterAccessibleRecords(
    allRecords,
    authenticatedTeam
  );

  const queryEmbedding = await generateEmbedding(query);

  // Semantic candidates.
  const semanticResults = accessibleRecords
    .map((record) => ({
      ...record,
      similarity: cosineSimilarity(queryEmbedding, record.embedding)
    }))
    .sort((a, b) => b.similarity - a.similarity)
    .slice(0, topK);

  // Lexical candidates: match exact words in titles, headings and content.
  const queryWords = new Set(normalizeWords(query));

  const lexicalResults = accessibleRecords
    .map((record) => {
      const searchableText = [
        record.title,
        record.heading,
        record.content
      ].join(" ");
      const documentWords = new Set(normalizeWords(searchableText));
      const matches = [...queryWords].filter((word) => documentWords.has(word));

      return {
        ...record,
        similarity: cosineSimilarity(queryEmbedding, record.embedding),
        keywordScore: queryWords.size ? matches.length / queryWords.size : 0
      };
    })
    .filter((record) => record.keywordScore > 0)
    .sort((a, b) => b.keywordScore - a.keywordScore)
    .slice(0, topK);

  // Combine both result sets without duplicating chunks.
  const combinedResults = new Map();

  for (const record of [...semanticResults, ...lexicalResults]) {
    const key = record.chunkId || record.sectionId;

    if (key && !combinedResults.has(key)) {
      combinedResults.set(key, record);
    }
  }

  return [...combinedResults.values()].map((record) => {
    const { embedding, ...result } = record;
    return result;
  });
}

module.exports = {
  searchSimilarChunks,
  cosineSimilarity
};

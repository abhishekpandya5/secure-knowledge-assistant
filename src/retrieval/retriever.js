const fs = require("fs");
const path = require("path");

const { generateEmbedding } = require("./embed");
const { filterAccessibleRecords } = require("./access-control");

const VECTOR_STORE_PATH = path.join(
  __dirname,
  "../../data/vector-store/chunks.json"
);

const DEFAULT_TOP_K = 5;

// Read the saved document vectors.
function loadVectorStore() {
  if (!fs.existsSync(VECTOR_STORE_PATH)) {
    throw new Error(
      "Vector store not found. Please build the vector store first."
    );
  }

  return JSON.parse(fs.readFileSync(VECTOR_STORE_PATH, "utf8"));
}

// Measure similarity between two embeddings.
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

// Find the most relevant chunks the authenticated team can access.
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

  // 1. Load all saved document chunks.
  const allRecords = loadVectorStore();

  // 2. Apply access control BEFORE calculating similarity.
  const accessibleRecords = filterAccessibleRecords(
    allRecords,
    authenticatedTeam
  );

  // 3. Convert the user's question into an embedding.
  const queryEmbedding = await generateEmbedding(query);

  // 4. Compare the question with permitted document chunks.
  const rankedRecords = accessibleRecords.map((record) => ({
    ...record,
    similarity: cosineSimilarity(queryEmbedding, record.embedding)
  }));

  // 5. Sort from most relevant to least relevant.
  rankedRecords.sort((a, b) => b.similarity - a.similarity);

  // 6. Return only the top results, without their embeddings.
  return rankedRecords.slice(0, topK).map((record) => {
    const { embedding, ...result } = record;
    return result;
  });
}

module.exports = {
  searchSimilarChunks,
  cosineSimilarity
};

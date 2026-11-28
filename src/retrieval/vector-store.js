const fs = require("fs");
const path = require("path");

const { generateEmbedding } = require("./embed");
const { chunkSections } = require("../ingestion/chunk");

const SECTIONS_PATH = path.join(
  __dirname,
  "../../data/processed/sections.json"
);

const VECTOR_STORE_PATH = path.join(
  __dirname,
  "../../data/vector-store/chunks.json"
);

async function buildVectorStore() {
  console.log("Reading document sections...");

  const sections = JSON.parse(fs.readFileSync(SECTIONS_PATH, "utf8"));

  const chunks = chunkSections(sections);

  console.log(`Found ${chunks.length} chunks.`);
  console.log("Generating embeddings. Please wait...");

  const vectorRecords = [];

  for (let i = 0; i < chunks.length; i++) {
    const chunk = chunks[i];

    const embedding = await generateEmbedding(chunk.content);

    // Avoid repeating the full original section in every record.
    const { sectionContent, ...chunkData } = chunk;

    vectorRecords.push({
      ...chunkData,
      embedding
    });

    if ((i + 1) % 25 === 0 || i + 1 === chunks.length) {
      console.log(`Processed ${i + 1} / ${chunks.length} chunks`);
    }
  }

  fs.mkdirSync(path.dirname(VECTOR_STORE_PATH), {
    recursive: true
  });

  const temporaryPath = `${VECTOR_STORE_PATH}.tmp`;

  fs.writeFileSync(temporaryPath, JSON.stringify(vectorRecords), "utf8");

  fs.renameSync(temporaryPath, VECTOR_STORE_PATH);

  console.log("\nVector store created successfully.");
  console.log("Total vectors:", vectorRecords.length);
  console.log("Embedding dimensions:", vectorRecords[0].embedding.length);
  console.log("Saved to:", VECTOR_STORE_PATH);
}

module.exports = { buildVectorStore };

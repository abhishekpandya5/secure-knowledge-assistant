const OLLAMA_URL = process.env.OLLAMA_BASE_URL || "http://localhost:11434";
const EMBEDDING_MODEL = "nomic-embed-text";

async function generateEmbedding(text) {
  if (!text || !text.trim()) {
    throw new Error("Text cannot be empty.");
  }

  const response = await fetch(`${OLLAMA_URL}/api/embeddings`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      model: EMBEDDING_MODEL,
      prompt: text
    })
  });

  if (!response.ok) {
    throw new Error(`Ollama error: ${response.status}`);
  }

  const data = await response.json();

  if (!data.embedding) {
    throw new Error("Ollama did not return an embedding.");
  }

  return data.embedding;
}

module.exports = { generateEmbedding };

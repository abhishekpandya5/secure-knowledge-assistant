const path = require("path");

require("dotenv").config({
  path: path.resolve(__dirname, "../../../.env"),
  quiet: true
});

const { getTeamForApiKey } = require("../../api/middleware/auth.middleware");

const { Client } = require("@modelcontextprotocol/sdk/client/index.js");

const {
  StdioClientTransport
} = require("@modelcontextprotocol/sdk/client/stdio.js");

const RETRIEVAL_LIMIT = 5;

/**
 * Split supported compound questions into independent search queries.
 * Ordinary questions are returned unchanged.
 */
function decomposeQuery(query) {
  const parts = query
    .trim()
    .split(/,?\s+and\s+(?=how (?:long|many|much|often)\b)/i);

  if (parts.length !== 2) {
    return [query];
  }

  const firstType = parts[0].match(/^how (long|many|much|often)\b/i);

  const secondType = parts[1].match(/^how (long|many|much|often)\b/i);

  // Only split questions with matching interrogative phrases.
  if (
    !firstType ||
    !secondType ||
    firstType[1].toLowerCase() !== secondType[1].toLowerCase()
  ) {
    return [query];
  }

  // Restore an omitted phrase in a shortened second question.
  // Example: "how long to..." -> "how long do I have to..."
  if (
    /^how long do I have to\b/i.test(parts[0]) &&
    /^how long to\b/i.test(parts[1])
  ) {
    parts[1] = parts[1].replace(/^how long to\b/i, "How long do I have to");
  }

  return parts.map((part) => {
    const cleaned = part.trim().replace(/[?]+$/, "");
    return `${cleaned}?`;
  });
}

/**
 * Prefer specific sections over broad numbered chapters.
 * Preserve the original ranking within each group.
 */
function prioritizeSections(results) {
  const specific = [];
  const chapters = [];

  for (const result of results) {
    const isChapter = /^\d+\.\s/.test(result.heading || "");

    if (isChapter) {
      chapters.push(result);
    } else {
      specific.push(result);
    }
  }

  return [...specific, ...chapters];
}

/**
 * Combine results from independent searches using round-robin selection.
 * This prevents one search from occupying all available result positions.
 */
function mergeResults(resultLists, limit) {
  const lists = resultLists.map(prioritizeSections);

  const merged = [];
  const seen = new Set();

  const maxLength = Math.max(...lists.map((list) => list.length));

  for (let rank = 0; rank < maxLength; rank++) {
    for (const list of lists) {
      const result = list[rank];

      if (!result) {
        continue;
      }

      const key = JSON.stringify([
        result.documentId,
        result.sectionId,
        result.content
      ]);

      if (seen.has(key)) {
        continue;
      }

      seen.add(key);
      merged.push(result);

      if (merged.length >= limit) {
        return merged;
      }
    }
  }

  return merged;
}

/**
 * Execute a search through an authenticated MCP connection.
 */
async function searchWithMcp(client, query, limit) {
  const response = await client.callTool({
    name: "search_knowledge",
    arguments: {
      query,
      limit
    }
  });

  if (response.isError) {
    throw new Error(response.content?.[0]?.text || "MCP search failed.");
  }

  let searchResult = response.structuredContent;

  // Fallback when structured content is unavailable.
  if (!searchResult) {
    const textContent = response.content?.find((item) => item.type === "text");

    if (!textContent) {
      throw new Error("MCP returned no search results.");
    }

    searchResult = JSON.parse(textContent.text);
  }

  return searchResult.results || [];
}

/**
 * Retrieve authorized evidence for the LangGraph agent.
 */
async function retrieveNode(state) {
  const query = state.searchQuery || state.question;
  const authenticatedTeam = state.authenticatedTeam;

  if (!authenticatedTeam) {
    throw new Error("Authenticated team is missing.");
  }

  // Select the server-configured API key.
  const teamApiKeys = {
    hr: process.env.HR_API_KEY,
    finance: process.env.FINANCE_API_KEY,
    all: process.env.ALL_API_KEY
  };

  const apiKey = teamApiKeys[authenticatedTeam];

  if (!apiKey || getTeamForApiKey(apiKey) !== authenticatedTeam) {
    throw new Error("Invalid authentication configuration.");
  }

  const client = new Client({
    name: "secure-knowledge-agent",
    version: "1.0.0"
  });

  const serverPath = path.resolve(__dirname, "../../mcp/server.js");

  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [serverPath],
    env: {
      ...process.env,
      MCP_API_KEY: apiKey
    }
  });

  try {
    await client.connect(transport);

    const queries = decomposeQuery(query);

    let results;

    if (queries.length === 1) {
      // Preserve existing retrieval behaviour.
      results = await searchWithMcp(client, query, RETRIEVAL_LIMIT);
    } else {
      // Search each part using the same authenticated connection.
      const resultLists = [];

      for (const subQuery of queries) {
        const matches = await searchWithMcp(client, subQuery, RETRIEVAL_LIMIT);

        resultLists.push(matches);
      }

      // Fall back to the original question if either search is empty.
      if (resultLists.some((list) => list.length === 0)) {
        results = await searchWithMcp(client, query, RETRIEVAL_LIMIT);
      } else {
        results = mergeResults(resultLists, RETRIEVAL_LIMIT);
      }
    }

    return {
      searchQuery: query,
      results,
      retryCount: state.retryCount || 0
    };
  } finally {
    await client.close();
  }
}

module.exports = { retrieveNode };

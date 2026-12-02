/**
 What this node does
1. Takes the question and authenticated team from the agent's internal state.
2. Starts your MCP server as a separate process.
3. Connects to it using the MCP client.
4. Calls search_knowledge.
5. Receives the matching document sections.
6. Closes the connection.
 */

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

// Connect to the actual MCP server and search permitted documents.
async function retrieveNode(state) {
  const query = state.searchQuery || state.question;
  const authenticatedTeam = state.authenticatedTeam;

  if (!authenticatedTeam) {
    throw new Error("Authenticated team is missing.");
  }

  // Select the server-configured key for the authenticated team.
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
    // Establish connection with the MCP server.
    await client.connect(transport);

    // Call the search_knowledge MCP tool.
    const response = await client.callTool({
      name: "search_knowledge",
      arguments: {
        query,
        limit: 5
      }
    });

    if (response.isError) {
      throw new Error(response.content?.[0]?.text || "MCP search failed.");
    }

    // Read the structured response from the MCP tool.
    let searchResult = response.structuredContent;

    // Fallback in case structured content is unavailable.
    if (!searchResult) {
      const textContent = response.content?.find(
        (item) => item.type === "text"
      );

      if (!textContent) {
        throw new Error("MCP returned no search results.");
      }

      searchResult = JSON.parse(textContent.text);
    }

    return {
      searchQuery: query,
      results: searchResult.results || [],
      retryCount: state.retryCount || 0
    };
  } finally {
    // Always close the MCP connection.
    await client.close();
  }
}

module.exports = { retrieveNode };

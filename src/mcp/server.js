/*
What we have designed
- The AI can supply a question or section ID.
- The AI cannot supply or change authenticatedTeam.
- The trusted application determines the team.
- The MCP server exposes exactly three tools.
- The local environment variable is only for standalone development and testing.

*/

const { McpServer } = require("@modelcontextprotocol/sdk/server/mcp.js");
const {
  StdioServerTransport
} = require("@modelcontextprotocol/sdk/server/stdio.js");
const { z } = require("zod");

const { searchKnowledge } = require("./tools/search-knowledge");
const { getDocumentSection } = require("./tools/get-document-section");
const { listSources } = require("./tools/list-sources");
const { getTeamForApiKey } = require("../api/middleware/auth.middleware");

function createMcpServer(getAuthenticatedTeam) {
  if (typeof getAuthenticatedTeam !== "function") {
    throw new Error("A trusted team provider is required.");
  }

  const server = new McpServer({
    name: "secure-knowledge-assistant",
    version: "1.0.0"
  });

  // Tool 1: Search accessible company knowledge.
  server.registerTool(
    "search_knowledge",
    {
      description:
        "Search company knowledge documents that the authenticated user is allowed to access.",
      inputSchema: {
        query: z.string().min(1).describe("The question or search query"),
        limit: z.number().int().min(1).max(10).optional()
      }
    },
    async ({ query, limit }) => {
      try {
        const authenticatedTeam = getAuthenticatedTeam();

        const result = await searchKnowledge({
          query,
          authenticatedTeam,
          limit: limit || 5
        });

        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(result, null, 2)
            }
          ],
          structuredContent: result
        };
      } catch (error) {
        return {
          isError: true,
          content: [{ type: "text", text: error.message }]
        };
      }
    }
  );

  // Tool 2: Retrieve one accessible document section.
  server.registerTool(
    "get_document_section",
    {
      description:
        "Retrieve a specific document section if the authenticated user has permission to access it.",
      inputSchema: {
        sectionId: z.string().min(1).describe("The document section ID")
      }
    },
    async ({ sectionId }) => {
      try {
        const authenticatedTeam = getAuthenticatedTeam();

        const result = getDocumentSection({
          sectionId,
          authenticatedTeam
        });

        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(result, null, 2)
            }
          ],
          structuredContent: result
        };
      } catch (error) {
        return {
          isError: true,
          content: [{ type: "text", text: error.message }]
        };
      }
    }
  );

  // Tool 3: List accessible document sources.
  server.registerTool(
    "list_sources",
    {
      description:
        "List current company knowledge sources available to the authenticated user.",
      inputSchema: {}
    },
    async () => {
      try {
        const authenticatedTeam = getAuthenticatedTeam();

        const result = listSources({ authenticatedTeam });

        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(result, null, 2)
            }
          ],
          structuredContent: result
        };
      } catch (error) {
        return {
          isError: true,
          content: [{ type: "text", text: error.message }]
        };
      }
    }
  );

  return server;
}

async function startServer() {
  // Load server-side API key configuration.
  require("dotenv").config({
    path: require("path").resolve(__dirname, "../../.env"),
    quiet: true
  });

  // Credential supplied by the MCP client.
  const providedKey = process.env.MCP_API_KEY;

  // Determine the team from the verified API key.
  const authenticatedTeam = getTeamForApiKey(providedKey);

  if (!authenticatedTeam) {
    throw new Error("Unauthorized. Missing or invalid API key.");
  }

  const server = createMcpServer(() => authenticatedTeam);
  const transport = new StdioServerTransport();

  await server.connect(transport);

  console.error(
    `Secure Knowledge MCP server running for team: ${authenticatedTeam}`
  );
}

if (require.main === module) {
  startServer().catch((error) => {
    console.error("MCP server failed:", error.message);
    process.exit(1);
  });
}

module.exports = { createMcpServer, startServer };

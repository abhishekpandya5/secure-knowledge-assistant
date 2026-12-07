require("dotenv").config();

const path = require("path");

const express = require("express");
const askRoutes = require("./routes/ask.routes");

const {
  StreamableHTTPServerTransport
} = require("@modelcontextprotocol/sdk/server/streamableHttp.js");

const { createMcpServer } = require("../mcp/server");

const { authenticateApiKey } = require("./middleware/auth.middleware");

const app = express();

app.use(express.json());

// Health check
app.get("/health", (req, res) => {
  res.json({
    status: "healthy",
    service: "Secure Knowledge Assistant API"
  });
});

// Authenticated identity for the web UI (team comes from the verified API key).
app.get("/api/identity", authenticateApiKey, (req, res) => {
  res.json({
    team: req.user.team
  });
});

// AI question-answering endpoint
app.use("/ask", askRoutes);

// Authenticate every HTTP MCP request.
app.use("/mcp", authenticateApiKey);

// Streamable HTTP endpoint for external MCP clients.
app.post("/mcp", async (req, res) => {
  const authenticatedTeam = req.user.team;

  const server = createMcpServer(() => authenticatedTeam);

  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true
  });

  // Release resources when the HTTP connection closes.
  res.on("close", () => {
    server.close().catch(() => {
      console.error("MCP server cleanup failed.");
    });
  });

  try {
    await server.connect(transport);

    await transport.handleRequest(req, res, req.body);
  } catch (error) {
    console.error("MCP request failed.");

    if (!res.headersSent) {
      res.status(500).json({
        jsonrpc: "2.0",
        error: {
          code: -32603,
          message: "Internal server error."
        },
        id: null
      });
    }
  }
});

// Stateless MCP does not require persistent sessions.
app.all("/mcp", (req, res) => {
  res.set("Allow", "POST");

  res.status(405).json({
    jsonrpc: "2.0",
    error: {
      code: -32000,
      message: "Method not allowed."
    },
    id: null
  });
});

const publicDir = path.join(__dirname, "../public");

app.use(
  express.static(publicDir, {
    index: "index.html",
    fallthrough: true
  })
);

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(`Secure Knowledge Assistant API running on port ${PORT}`);
});

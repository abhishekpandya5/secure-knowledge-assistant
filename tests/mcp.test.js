/**
 * We'll create a small test script that acts like an AI application connecting to your MCP server.

It will:
1. Start the MCP server as an HR user.
2. Connect an MCP client.
3. Ask the server which tools are available.
4. Call list_sources.
5. Close the connection.
 */

const { Client } = require("@modelcontextprotocol/sdk/client/index.js");
const {
  StdioClientTransport
} = require("@modelcontextprotocol/sdk/client/stdio.js");

async function testMcpServer() {
  const client = new Client({
    name: "secure-knowledge-test-client",
    version: "1.0.0"
  });

  const transport = new StdioClientTransport({
    command: process.execPath,
    args: ["src/mcp/server.js"],
    env: {
      ...process.env,
      AUTHENTICATED_TEAM: "hr"
    }
  });

  try {
    await client.connect(transport);

    console.log("Connected to MCP server successfully.");

    // Discover the registered tools.
    const toolResponse = await client.listTools();

    console.log("\nAvailable MCP tools:");

    for (const tool of toolResponse.tools) {
      console.log("-", tool.name);
    }

    // Call the list_sources tool.
    const result = await client.callTool({
      name: "list_sources",
      arguments: {}
    });

    console.log("\nlist_sources tool response:");
    console.log(result.content[0].text);

    console.log("\nMCP test completed successfully.");
  } finally {
    await client.close();
  }
}

testMcpServer().catch((error) => {
  console.error("MCP test failed:", error);
  process.exitCode = 1;
});

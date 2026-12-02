/**
 * We'll create a small test script that acts like an AI application connecting to your MCP server.

It will:
1. Start the MCP server as an HR user.
2. Connect an MCP client.
3. Ask the server which tools are available.
4. Call list_sources.
5. Close the connection.
 */

const assert = require("node:assert/strict");
const path = require("path");

require("dotenv").config({
  path: path.resolve(__dirname, "../.env"),
  quiet: true
});

const { Client } = require("@modelcontextprotocol/sdk/client/index.js");

const {
  StdioClientTransport
} = require("@modelcontextprotocol/sdk/client/stdio.js");

async function testMcpServer(team, apiKey, expectedCount) {
  assert.ok(apiKey, `API key is not configured for ${team}`);

  const client = new Client({
    name: "secure-knowledge-test-client",
    version: "1.0.0"
  });

  const transport = new StdioClientTransport({
    command: process.execPath,
    args: ["src/mcp/server.js"],
    env: {
      ...process.env,
      MCP_API_KEY: apiKey
    }
  });

  try {
    await client.connect(transport);

    console.log(`\n--- Testing team: ${team} ---`);

    // Verify the three registered MCP tools.
    const toolResponse = await client.listTools();

    const toolNames = toolResponse.tools.map((tool) => tool.name).sort();

    assert.deepEqual(toolNames, [
      "get_document_section",
      "list_sources",
      "search_knowledge"
    ]);

    console.log("Tool discovery: PASS");

    // Retrieve accessible document sources.
    const result = await client.callTool({
      name: "list_sources",
      arguments: {}
    });

    assert.ok(!result.isError);

    const data = result.structuredContent || JSON.parse(result.content[0].text);

    const sources = data.sources;

    console.table(
      sources.map((source) => ({
        title: source.title,
        team: source.team,
        version: source.version,
        status: source.status
      }))
    );

    // Verify the expected number of accessible documents.
    assert.equal(sources.length, expectedCount);

    console.log("Source count: PASS");

    // Verify team permissions.
    const allowedTeams = team === "all" ? ["all"] : [team, "all"];

    assert.ok(sources.every((source) => allowedTeams.includes(source.team)));

    console.log("Team isolation: PASS");

    // Verify that only current documents are returned.
    assert.ok(sources.every((source) => source.status === "current"));

    console.log("Current document versions: PASS");

    // HR should receive Leave Policy version 2.0 only.
    if (team === "hr") {
      const leavePolicies = sources.filter(
        (source) => source.documentId === "hr-leave-policy"
      );

      assert.equal(leavePolicies.length, 1);
      assert.equal(leavePolicies[0].version, "2.0");

      console.log("Latest leave policy version: PASS");
    }
    // Verify restricted and nonexistent sections behave identically.
    if (team === "finance") {
      const sections = require("../data/processed/sections.json");

      const restrictedSection = sections.find(
        (section) =>
          section.documentId === "hr-salary-bands" &&
          section.heading === "Band Structure"
      );

      assert.ok(restrictedSection, "Test section must exist");

      const restrictedResult = await client.callTool({
        name: "get_document_section",
        arguments: {
          sectionId: restrictedSection.sectionId
        }
      });

      const missingResult = await client.callTool({
        name: "get_document_section",
        arguments: {
          sectionId: "nonexistent-test-section"
        }
      });

      const restrictedData =
        restrictedResult.structuredContent ||
        JSON.parse(restrictedResult.content[0].text);

      const missingData =
        missingResult.structuredContent ||
        JSON.parse(missingResult.content[0].text);

      assert.equal(restrictedData.found, false);
      assert.equal(missingData.found, false);

      assert.deepEqual(restrictedResult, missingResult);

      console.log("\nRestricted section response:");
      console.log(restrictedData);

      console.log("\nNonexistent section response:");
      console.log(missingData);

      console.log("Restricted versus nonexistent section: PASS");
    }
  } finally {
    await client.close();
  }
}

async function runTests() {
  await testMcpServer("hr", process.env.HR_API_KEY, 8);

  await testMcpServer("finance", process.env.FINANCE_API_KEY, 8);

  await testMcpServer("all", process.env.ALL_API_KEY, 5);

  console.log("\nAll MCP source listing tests passed.");
}

runTests().catch((error) => {
  console.error("MCP test failed:", error.message);
  process.exitCode = 1;
});

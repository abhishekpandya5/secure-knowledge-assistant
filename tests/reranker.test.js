/**
 * Regression test for reranking.
 *
 * The question below must rank the "Notes for Facilities Team" section first.
 * Similarity values are the real semantic scores observed for this question.
 * With the previous 0.7/0.3 weighting, the unrelated "Religious and Cultural
 * Observance" section ranked first and the answer model replied "I don't know.".
 */

const assert = require("assert");

const { rerankResults } = require("../src/retrieval/reranker");

function testFacilitiesSectionRanksFirst() {
  const query = "What does the facilities team note in the holiday list say?";

  const candidates = [
    {
      title: "Employee Handbook 2026",
      heading: "16.6 Religious and Cultural Observance",
      content: "Staff may take time off for holiday observance with their manager team.",
      similarity: 0.654
    },
    {
      title: "Office Hours and Holiday List 2026",
      heading: "Notes for Facilities Team",
      content: "Badge readers are serviced on the first Monday of each month.",
      similarity: 0.496
    }
  ];

  const ranked = rerankResults(query, candidates);

  assert.strictEqual(ranked[0].heading, "Notes for Facilities Team");
  console.log("PASS: facilities section ranks first for the holiday-list question.");
}

try {
  testFacilitiesSectionRanksFirst();
  console.log("\nReranker tests completed successfully.");
} catch (error) {
  console.error("Reranker test failed:", error.message);
  process.exitCode = 1;
}

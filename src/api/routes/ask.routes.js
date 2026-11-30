const express = require("express");

const { createAgentGraph } = require("../../agent/graph");
const { retrieveNode } = require("../../agent/nodes/retrieve");
const { assessNode } = require("../../agent/nodes/assess");
const { answerNode } = require("../../agent/nodes/answer");
const { authenticateApiKey } = require("../middleware/auth.middleware");
const { logAudit } = require("../../utils/logger");

const router = express.Router();

const agent = createAgentGraph({
  retrieve: retrieveNode,
  assess: assessNode,
  answer: answerNode
});

router.post("/", authenticateApiKey, async (req, res) => {
  const team = req.user.team;
  const { question } = req.body;

  if (typeof question !== "string" || !question.trim()) {
    logAudit({
      team,
      tool: "ask",
      query: "[invalid or missing question]",
      outcome: "invalid_request"
    });

    return res.status(400).json({
      error: "Please provide a valid question."
    });
  }

  const cleanQuestion = question.trim();

  try {
    const result = await agent.invoke({
      question: cleanQuestion,
      authenticatedTeam: team,
      searchQuery: cleanQuestion,
      retryCount: 0
    });

    // console.log("\n--- Agent Debug ---");
    // console.log("Team:", team);
    // console.log("Relevant:", result.isRelevant);
    // console.log("Retrieved results:", result.results?.length || 0);
    // console.log("Answer:", result.answer);
    // console.log("-------------------\n");

    logAudit({
      team,
      tool: "ask",
      query: cleanQuestion,
      outcome: "success"
    });

    return res.json({
      team,
      question: cleanQuestion,
      answer: result.answer
    });
  } catch (error) {
    logAudit({
      team,
      tool: "ask",
      query: cleanQuestion,
      outcome: "error"
    });

    console.error("Agent request failed:", error.message);

    return res.status(500).json({
      error: "Unable to process your question at this time."
    });
  }
});

module.exports = router;

const express = require("express");

const { createAgentGraph } = require("../../agent/graph");
const { retrieveNode } = require("../../agent/nodes/retrieve");
const { assessNode } = require("../../agent/nodes/assess");
const { answerNode } = require("../../agent/nodes/answer");
const { authenticateApiKey } = require("../middleware/auth.middleware");

const router = express.Router();

// Build the LangGraph agent once when the API starts.
const agent = createAgentGraph({
  retrieve: retrieveNode,
  assess: assessNode,
  answer: answerNode
});

// POST /ask
router.post("/", authenticateApiKey, async (req, res) => {
  try {
    const { question } = req.body;

    if (typeof question !== "string" || !question.trim()) {
      return res.status(400).json({
        error: "Please provide a valid question."
      });
    }

    const result = await agent.invoke({
      question: question.trim(),
      authenticatedTeam: req.user.team,
      searchQuery: question.trim(),
      retryCount: 0
    });

    return res.json({
      team: req.user.team,
      question: question.trim(),
      answer: result.answer
    });
  } catch (error) {
    console.error("Agent request failed:", error.message);

    return res.status(500).json({
      error: "Unable to process your question at this time."
    });
  }
});

module.exports = router;

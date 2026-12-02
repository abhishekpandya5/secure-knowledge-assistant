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
  const question = req.body?.question;

  const cleanQuestion = typeof question === "string" ? question.trim() : "";

  try {
    if (!cleanQuestion) {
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

    const result = await agent.invoke({
      question: cleanQuestion,
      authenticatedTeam: team,
      searchQuery: cleanQuestion,
      retryCount: 0
    });

    logAudit({
      team,
      tool: "ask",
      query: cleanQuestion,
      outcome: result.answer === "I don't know." ? "refused" : "success"
    });

    return res.json({
      team,
      question: cleanQuestion,
      answer: result.answer
    });
  } catch (error) {
    try {
      logAudit({
        team,
        tool: "ask",
        query: cleanQuestion || "[invalid or missing question]",
        outcome: "error"
      });
    } catch (auditError) {
      console.error("API audit logging failed.");
    }

    console.error("Agent request failed.");

    return res.status(500).json({
      error: "Unable to process your question at this time."
    });
  }
});

module.exports = router;

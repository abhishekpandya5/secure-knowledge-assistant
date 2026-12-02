const { StateGraph, Annotation, START, END } = require("@langchain/langgraph");

// Shared information passed between agent nodes.
const AgentState = Annotation.Root({
  question: Annotation(),
  authenticatedTeam: Annotation(),
  searchQuery: Annotation(),
  results: Annotation(),
  isRelevant: Annotation(),
  retryCount: Annotation(),
  answer: Annotation()
});

// Build the agent workflow.
function createAgentGraph(nodes) {
  const workflow = new StateGraph(AgentState);

  // Register the three workflow nodes.
  workflow.addNode("retrieve", nodes.retrieve);
  workflow.addNode("assess", nodes.assess);
  workflow.addNode("generate_answer", nodes.answer);

  // Define the execution order.
  workflow.addEdge(START, "retrieve");
  workflow.addEdge("retrieve", "assess");

  // Decide whether to search again or generate an answer.
  workflow.addConditionalEdges(
    "assess",
    (state) => {
      if (
        !state.isRelevant &&
        state.retryCount === 1 &&
        state.searchQuery?.trim() &&
        state.searchQuery.trim().toLowerCase() !==
          state.question.trim().toLowerCase()
      ) {
        return "retrieve";
      }

      return "generate_answer";
    },
    {
      retrieve: "retrieve",
      generate_answer: "generate_answer"
    }
  );

  workflow.addEdge("generate_answer", END);

  return workflow.compile();
}

module.exports = {
  AgentState,
  createAgentGraph
};

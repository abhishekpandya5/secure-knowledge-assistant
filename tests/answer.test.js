const assert = require("node:assert/strict");
const { mock, test } = require("node:test");
const { ChatOllama } = require("@langchain/ollama");

const invoke = mock.fn();
const assess = mock.fn(async () => ({ parsed: { isRelevant: true } }));
const structuredOutput = mock.method(ChatOllama.prototype, "withStructuredOutput", (schema) => ({
  invoke: schema.shape.isRelevant ? assess : invoke
}));
const { answerNode } = require("../src/agent/nodes/answer");
const { assessNode } = require("../src/agent/nodes/assess");
structuredOutput.mock.restore();

const { createAgentGraph } = require("../src/agent/graph");

const results = [
  {
    title: "Employee Handbook 2026",
    heading: "11.3 Lost or Stolen Devices",
    content: "Report a lost laptop to the IT helpdesk within 1 hour.",
    startLine: 384,
    endLine: 387
  },
  {
    title: "Employee Handbook 2026",
    heading: "10.6 Reporting Accidents and Near Misses",
    content: "Report accidents to Facilities within 24 hours.",
    startLine: 354,
    endLine: 357
  }
];

const graph = createAgentGraph({
  retrieve: async () => ({ results }),
  assess: assessNode,
  answer: answerNode
});

test("keeps the cited sections selected by the answer model", async () => {
  invoke.mock.mockImplementation(async () => ({
    parsed: {
      answer: "Report the laptop within 1 hour and the accident within 24 hours.",
      sourceIds: [1, 2, 1]
    }
  }));

  const { answer } = await graph.invoke({
    question: "How long do I have to report a lost laptop and an accident?"
  });

  assert.equal(answer, [
    "Report the laptop within 1 hour and the accident within 24 hours.",
    "",
    "[Source: Employee Handbook 2026, Section: 11.3 Lost or Stolen Devices, Lines: 384-387]",
    "[Source: Employee Handbook 2026, Section: 10.6 Reporting Accidents and Near Misses, Lines: 354-357]"
  ].join("\n"));
  const messages = invoke.mock.calls.at(-1).arguments[0];
  assert.deepEqual(JSON.parse(messages[1][1]).sources.map((source) => source.id), [1, 2]);
});

test("refuses when the model reports no support or returns an invalid citation", async () => {
  for (const parsed of [
    { answer: "", sourceIds: [] },
    { answer: "The supplied documents do not mention a dress code.", sourceIds: [] },
    { answer: "The dress code is not mentioned in the provided documents.", sourceIds: [1] },
    { answer: "Wear business casual.", sourceIds: [3] },
    { answer: "Wear business casual. [Source: Invented]", sourceIds: [1] },
    null
  ]) {
    invoke.mock.mockImplementation(async () => ({ parsed }));
    const { answer } = await graph.invoke({ question: "What is the dress code?" });
    assert.equal(answer, "I don't know.");
  }
});

test("skips answer generation when retrieved evidence is unrelated", async () => {
  assess.mock.mockImplementationOnce(async () => ({ parsed: { isRelevant: false } }));
  const callCount = invoke.mock.callCount();
  const { answer } = await graph.invoke({ question: "What is the dress code?" });
  assert.equal(answer, "I don't know.");
  assert.equal(invoke.mock.callCount(), callCount);
});

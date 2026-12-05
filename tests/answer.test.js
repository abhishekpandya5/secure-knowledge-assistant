const assert = require("node:assert/strict");
const { mock, test } = require("node:test");
const { ChatOllama } = require("@langchain/ollama");

const invoke = mock.fn();
const assess = mock.fn(async () => ({
  parsed: { isRelevant: true, improvedQuery: "" }
}));
const structuredOutput = mock.method(
  ChatOllama.prototype,
  "withStructuredOutput",
  (schema) => ({
    invoke: schema.shape.isRelevant ? assess : invoke
  })
);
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
      facts: [
        {
          text: "Report the laptop within 1 hour.",
          sourceIds: [1]
        },
        {
          text: "Report the accident within 24 hours.",
          sourceIds: [2]
        }
      ]
    }
  }));

  const { answer } = await graph.invoke({
    question: "How long do I have to report a lost laptop and an accident?",
    isRelevant: true
  });

  assert.match(answer, /within 1 hour/);
  assert.match(answer, /within 24 hours/);
  assert.match(answer, /11\.3 Lost or Stolen Devices/);
  assert.match(answer, /10\.6 Reporting Accidents and Near Misses/);
  const messages = invoke.mock.calls.at(-1).arguments[0];
  assert.deepEqual(
    JSON.parse(messages[1][1]).sources.map((source) => source.id),
    [1, 2]
  );
});

test("refuses when the model reports no support or returns an invalid citation", async () => {
  for (const parsed of [
    { facts: [] },
    {
      facts: [
        {
          text: "The supplied documents do not mention a dress code.",
          sourceIds: [1]
        }
      ]
    },
    { facts: [{ text: "Wear business casual.", sourceIds: [3] }] },
    { facts: [{ text: "Wear business casual. [Source: Invented]", sourceIds: [1] }] },
    null
  ]) {
    invoke.mock.mockImplementation(async () => ({ parsed }));
    const { answer } = await graph.invoke({
      question: "What is the dress code?",
      isRelevant: true
    });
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

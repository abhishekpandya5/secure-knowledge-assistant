const assert = require("node:assert/strict");
const { test } = require("node:test");
const {
  buildAnswerFacts,
  buildFactCitations,
  deduplicateRedundantFacts,
  enrichSameSourceMandatoryRequirements,
  expandFactsToCompleteSourceSentences,
  filterUsableFacts,
  normalizeFactSources,
  pruneSubsumedFacts
} = require("../src/agent/fact-utils");

const context = [
  {
    id: 1,
    title: "IT Security Handbook",
    section: "Passwords and Access",
    content:
      "Passwords must be at least 14 characters long. Multi-factor authentication is mandatory for all company accounts. Passwords must never be shared, even with colleagues or IT staff."
  },
  {
    id: 2,
    title: "Employee Handbook 2026",
    section: "11.2 Passwords and Multi-Factor Authentication",
    content:
      "Passwords must be at least 14 characters long, and multi-factor authentication (MFA) is mandatory on all Company accounts. Never share a password, even with a colleague or with the IT team."
  },
  {
    id: 3,
    title: "Employee Handbook 2026",
    section: "11. Information Security and Data Privacy",
    content: "This section introduces broader information-security topics."
  }
];

test("expands paraphrased facts to complete source sentences", () => {
  const question =
    "How many days a year can I work from another country, and how early must I ask?";
  const remoteContext = [
    {
      id: 1,
      title: "Employee Handbook 2026",
      section: "5.3 Working from Another Location",
      content:
        "You may work from another country for a maximum of 20 working days per calendar year, you must request it at least 30 days in advance through the HR portal, and the People team must approve it before you travel."
    }
  ];
  const facts = expandFactsToCompleteSourceSentences(
    question,
    [
      {
        text: "You must request working from another country at least 30 days in advance through the HR portal.",
        sourceIds: [1]
      }
    ],
    remoteContext
  );

  assert.match(facts[0].text, /People team must approve/i);
});

test("adds tightly coupled mandatory requirements from the same source", () => {
  const question = "How long must passwords be?";
  const facts = enrichSameSourceMandatoryRequirements(
    question,
    [
      {
        text: "Passwords must be at least 14 characters long.",
        sourceIds: [1]
      }
    ],
    context
  );

  assert.ok(facts.some((fact) => /multi-factor authentication/i.test(fact.text)));
  assert.ok(
    !facts.some((fact) => /never\s+(?:be\s+)?shar(?:e|ed)/i.test(fact.text))
  );
});

test("drops operational password guidance for measurable password questions", () => {
  const question = "How long must passwords be?";
  const facts = filterUsableFacts(
    question,
    [
      {
        text: "Passwords must be at least 14 characters long.",
        sourceIds: [1]
      },
      {
        text: "Multi-factor authentication is mandatory for all company accounts.",
        sourceIds: [1]
      },
      {
        text: "Passwords must never be shared, even with colleagues or IT staff.",
        sourceIds: [1]
      }
    ],
    context
  );

  assert.equal(facts.length, 2, facts.map((fact) => fact.text).join(" | "));
  assert.ok(
    facts.some((fact) => /14 characters/i.test(fact.text)),
    "expected password length fact"
  );
  assert.ok(
    facts.some((fact) => /multi-factor authentication/i.test(fact.text)),
    "expected MFA fact"
  );
  assert.ok(
    !facts.some((fact) => /never be shared/i.test(fact.text)),
    "did not expect sharing guidance"
  );
});

test("merges semantically duplicate facts and prefers specific sources", () => {
  const question = "How long must passwords be?";
  let facts = [
    {
      text: "Passwords must be at least 14 characters long.",
      sourceIds: [1]
    },
    {
      text:
        "Passwords must be at least 14 characters long, and multi-factor authentication (MFA) is mandatory on all Company accounts.",
      sourceIds: [2]
    },
    {
      text: "Multi-factor authentication is mandatory for all company accounts.",
      sourceIds: [1]
    }
  ];

  facts = deduplicateRedundantFacts(facts, context);
  facts = pruneSubsumedFacts(facts);
  facts = normalizeFactSources(facts, context);

  const answerText = facts.map((fact) => fact.text).join(" ");
  assert.ok(/14 characters/i.test(answerText));
  assert.ok(/multi-factor authentication/i.test(answerText));
  assert.ok(
    !/never\s+(?:be\s+)?share/i.test(answerText),
    "did not expect sharing guidance"
  );
  assert.ok(facts.every((fact) => fact.sourceIds.length === 1));

  const citationIds = buildFactCitations(facts, context, [{}, {}, {}]);
  assert.deepEqual(citationIds, [2]);
});

test("answers the password question without repeats or unrelated advice", () => {
  const facts = buildAnswerFacts(
    "How long must passwords be?",
    [
      {
        text: "Passwords must be at least 14 characters long.",
        sourceIds: [1]
      },
      {
        text: "Passwords must never be shared, even with colleagues or IT staff.",
        sourceIds: [1]
      },
      {
        text: "Use the Company password manager rather than writing passwords down.",
        sourceIds: [2]
      },
      {
        text: "This section introduces broader information-security topics.",
        sourceIds: [3]
      }
    ],
    context
  );
  const answerText = facts.map((fact) => fact.text).join(" ");

  assert.match(answerText, /14 characters/i);
  assert.match(answerText, /multi-factor authentication/i);
  assert.ok(!/never\s+(?:be\s+)?shar/i.test(answerText));
  assert.ok(!/password manager/i.test(answerText));
  assert.ok(!/broader information-security/i.test(answerText));
  assert.deepEqual(buildFactCitations(facts, context, [{}, {}, {}]), [2]);
});

test("keeps the matching notice-period row and retirement conditions", () => {
  const policyContext = [
    {
      id: 1,
      title: "Employee Handbook 2026",
      section: "3.6 Notice Periods",
      content:
        "The notice period depends on your stage of employment.\n\n| Stage | Notice from employee | Notice from the Company |\n| --- | --- | --- |\n| During probation | 14 days | 14 days |\n| Confirmed employee (non-manager) | 60 days | 60 days |\n| Confirmed people manager | 90 days | 90 days |\n\nNotice must be given in writing."
    },
    {
      id: 2,
      title: "Employee Handbook 2026",
      section: "3.5 Probation",
      content:
        "New employees start with a probation period of 3 months. Employees who join as people managers have a probation period of 6 months."
    },
    {
      id: 3,
      title: "Employee Handbook 2026",
      section: "8.3 Retirement Savings",
      content:
        "The Company matches your retirement savings contributions at 100% up to 5% of your base salary. You are eligible to join from the first day of the month after you complete probation. Matching contributions vest immediately. You can change your contribution rate at any time through the benefits portal."
    }
  ];

  const notice = buildAnswerFacts(
    "What is the notice period for a confirmed people manager?",
    [],
    policyContext
  )
    .map((fact) => fact.text)
    .join(" ");

  assert.match(notice, /90 days/i);
  assert.ok(!/\b6 months\b/i.test(notice));
  assert.ok(!/\b14 days\b/i.test(notice));

  const retirement = buildAnswerFacts("What is the retirement match?", [], policyContext)
    .map((fact) => fact.text)
    .join(" ");

  assert.match(retirement, /100%/i);
  assert.match(retirement, /up to 5%/i);
  assert.match(retirement, /vest immediately/i);
  assert.match(retirement, /first day of the month after you complete probation/i);
  assert.ok(!/benefits portal/i.test(retirement));
});

test("keeps every part of a purchase amount and a two-part deadline", () => {
  const policyContext = [
    {
      id: 1,
      title: "Budget and Purchase Approval Guideline",
      section: "Approval Limits",
      content:
        "Purchases under 1,000 USD need manager approval. Purchases from 1,000 to 10,000 USD need department head approval. Purchases above 10,000 USD need CFO approval."
    },
    {
      id: 2,
      title: "Budget and Purchase Approval Guideline",
      section: "Vendor Quotes",
      content:
        "Any purchase above 5,000 USD requires at least 3 written vendor quotes. A single-vendor purchase above this amount needs a written justification approved by the CFO."
    },
    {
      id: 3,
      title: "Employee Handbook 2026",
      section: "11.3 Lost or Stolen Devices",
      content:
        "If a laptop, phone or security token is lost or stolen, report it to the IT helpdesk on extension 5000 within 1 hour."
    },
    {
      id: 4,
      title: "Employee Handbook 2026",
      section: "10.6 Reporting Accidents and Near Misses",
      content:
        "Every accident, injury and near miss must be reported to Facilities within 24 hours."
    }
  ];

  const purchase = buildAnswerFacts(
    "Who must approve a 7,500 USD purchase?",
    [],
    policyContext
  )
    .map((fact) => fact.text)
    .join(" ");

  assert.match(purchase, /department head/i);
  assert.match(purchase, /3 written vendor quotes/i);
  assert.match(purchase, /above 5,000 USD/i);
  assert.ok(!/under 1,000 USD/i.test(purchase));
  assert.ok(!/above 10,000 USD/i.test(purchase));

  const reports = buildAnswerFacts(
    "How long do I have to report a lost laptop, and how long to report an accident?",
    [],
    policyContext
  );
  const reportText = reports.map((fact) => fact.text).join(" ");

  assert.match(reportText, /within 1 hour/i);
  assert.match(reportText, /within 24 hours/i);
  assert.deepEqual(
    buildFactCitations(reports, policyContext, [{}, {}, {}, {}]).sort(),
    [3, 4]
  );
});
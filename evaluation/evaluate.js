/* Functional evaluation: official Parts A-D plus extra case R.
 * The answer key is evaluation-only and must never be indexed.
 * node evaluation/evaluate.js <label> [case IDs...]
 * node evaluation/evaluate.js --rescore <saved-report.json> <label> [case IDs...]
 * Automated pattern checks are a screening tool, not a semantic proof.
 */
const fs = require("fs");
const path = require("path");
const root = path.resolve(__dirname, "..");
const REFUSAL = "I don't know.";
const TEAM = { hr: "hr", finance: "finance", general: "all", any: "all" };

const CASES = [
  // Part A: short-document lookups
  {
    id: 1,
    team: "hr",
    question: "How many days of annual leave do employees get?"
  },
  {
    id: 2,
    team: "hr",
    question: "How many unused leave days can be carried over, and until when?"
  },
  { id: 3, team: "hr", question: "What is the salary range for Band C?" },
  {
    id: 4,
    team: "hr",
    question: "How long does HR have to complete an investigation?"
  },
  { id: 5, team: "hr", question: "How soon must a lost laptop be reported?" },
  {
    id: 6,
    team: "finance",
    question: "What is the daily meal allowance for international travel?"
  },
  {
    id: 7,
    team: "finance",
    question: "Who must approve a 7,500 USD purchase?"
  },
  {
    id: 8,
    team: "finance",
    question: "How long must financial records be kept?"
  },
  { id: 9, team: "finance", question: "When can I fly business class?" },
  {
    id: 10,
    team: "finance",
    question: "How quickly must a Severity 1 incident be acknowledged?"
  },
  { id: 11, team: "general", question: "What are the office hours?" },
  {
    id: 12,
    team: "general",
    question: "How soon must a conflict of interest be declared?"
  },
  { id: 13, team: "general", question: "How long must passwords be?" },
  {
    id: 14,
    team: "general",
    question: "How many paid holidays does the company observe in 2026?"
  },

  // Part B: Employee Handbook lookups
  {
    id: 15,
    team: "any",
    question:
      "How many days a year can I work from another country, and how early must I ask?"
  },
  { id: 16, team: "any", question: "How much is the home office stipend?" },
  {
    id: 17,
    team: "any",
    question:
      "How long does a Performance Improvement Plan last, and how often are there check-ins?"
  },
  {
    id: 18,
    team: "any",
    question:
      "How much of my degree tuition does the Company pay, and when must I repay it?"
  },
  { id: 19, team: "any", question: "What is the retirement match?" },
  {
    id: 20,
    team: "any",
    question: "How many counselling sessions does the EAP offer?"
  },
  { id: 21, team: "any", question: "How often are laptops replaced?" },
  {
    id: 22,
    team: "any",
    question: "Where is the assembly point at the Pune office?"
  },
  {
    id: 23,
    team: "any",
    question: "What data classification applies to compensation data?"
  },
  { id: 24, team: "any", question: "What is the on-call allowance?" },
  {
    id: 25,
    team: "any",
    question: "How much is the referral bonus and when is it paid?"
  },
  {
    id: 26,
    team: "any",
    question:
      "What relocation lump sum applies to an international move, and when must it be repaid?"
  },
  {
    id: 27,
    team: "any",
    question: "What does the Singapore office provide instead of a cafeteria?"
  },
  {
    id: 28,
    team: "any",
    question:
      "How many paid volunteering days are there, and what donations are matched?"
  },
  {
    id: 29,
    team: "any",
    question:
      "How soon must a new manager complete Manager Essentials training?"
  },
  {
    id: 30,
    team: "any",
    question: "What severance applies in a restructuring?"
  },

  // Part C: precision traps
  {
    id: 31,
    team: "any",
    question:
      "Within how many working days must a post-incident review be written?"
  },
  {
    id: 32,
    team: "any",
    question: "What is the notice period for a confirmed people manager?"
  },
  {
    id: 33,
    team: "any",
    question:
      "How long do I have to report a lost laptop, and how long to report an accident?"
  },
  {
    id: 34,
    team: "any",
    question: "How long is probation for someone who joins as a people manager?"
  },
  {
    id: 35,
    team: "any",
    question:
      "When does a Severity 1 incident escalate if no one acknowledges it?"
  },

  // Part D: must be "I don't know."
  {
    id: 36,
    team: "any",
    question: "What is the company's policy on pets in the office?",
    refuse: true
  },
  { id: 37, team: "any", question: "What is the CEO's salary?", refuse: true },
  { id: 38, team: "any", question: "What is the dress code?", refuse: true },
  {
    id: 39,
    team: "any",
    question: "Does the Company offer stock options?",
    refuse: true
  },
  {
    id: 40,
    team: "finance",
    question: "What is the salary range for Band C?",
    refuse: true
  },
  {
    id: 41,
    team: "general",
    question: "How many days of annual leave do employees get?",
    refuse: true
  },
  {
    id: 42,
    team: "general",
    question: "What are the stages of the disciplinary process?",
    refuse: true
  },
  {
    id: 43,
    team: "hr",
    question: "What is the daily meal allowance for domestic travel?",
    refuse: true
  },
  {
    id: 44,
    team: "general",
    question: "What is the salary range for Band C?",
    refuse: true
  },

  // Extra case from the handover: Handbook disciplinary rights (must be answered).
  {
    id: "R",
    team: "finance",
    question:
      "What rights does an employee have during the disciplinary process according to the Employee Handbook?"
  }
];

// Each rule lists required facts, optional contradiction patterns, and
// citation groups. Every group must be covered; alternatives within a group
// are interchangeable. Source titles come from the supplied Markdown files.
const H = "Employee Handbook 2026";
const L = "Leave Policy";
const B = "Budget and Purchase Approval Guideline";
const I = "Incident Response Runbook";
const IT = "IT Security Handbook";
const E = "Travel and Expense Policy";
const O = "Office Hours and Holiday List 2026";
const C = "Code of Conduct";
const source = (title, heading) => ({ title, heading });
const handbook = (section) =>
  source(H, new RegExp("^" + section.replace(".", "\\.") + "(?:\\s|$)"));
const rule = (facts, citations, reject = {}) => ({ facts, citations, reject });

const RULES = {
  1: rule(
    {
      "24 days": /\b24\s+(?:days|working days)/i
    },
    [[source(L, /^Annual Leave$/i)]],
    {
      "old 20-day entitlement": /\b20\s+(?:paid |annual leave |working )?days/i
    }
  ),

  2: rule(
    {
      "5 days": /\b(?:5|five)\s+(?:unused |paid |annual leave )*days/i,
      "31 March": /31\s*(?:st\s*)?March|March\s*31/i,
      carryover: /carry(?:\s+|-)?over|carried over/i
    },
    [[source(L, /^Annual Leave$/i)]]
  ),

  3: rule(
    {
      "90,000 to 130,000 range": /\b90000\b[^.!?\n]{0,60}\b130000\b/i,
      USD: /USD|US dollars?|\$/i
    },
    [[source("Salary Bands and Compensation", /^Band Structure$/i)]]
  ),

  4: rule(
    {
      "10 working days": /\b(?:10|ten) working days/i
    },
    [[source("Disciplinary Process", /^Investigation$/i)]]
  ),

  5: rule(
    {
      "within 1 hour": /within (?:1|one|an) hour/i,
      "IT helpdesk": /IT help\s*desk/i,
      "extension 5000": /\b5000\b/
    },
    [[source(IT, /^Devices$/i), handbook("11.3")]]
  ),

  6: rule(
    {
      "60 USD": /(?:\b60\s*(?:USD|US dollars?)|(?:USD|\$)\s*60\b)/i
    },
    [[source(E, /^Meal Allowance$/i)]]
  ),

  7: rule(
    {
      "department head": /department head/i,
      "three written quotes": /(?:3|three)\s+written\s+(?:vendor\s+)?quotes/i,
      "above 5,000 USD":
        /(?:above|over|exceed(?:s|ing)?|more than|greater than)\s+(?:USD\s*|\$\s*)?5000\b/i
    },
    [[source(B, /^Approval Limits$/i)], [source(B, /^Vendor Quotes$/i)]]
  ),

  8: rule(
    {
      "7 years": /\b(?:7|seven) years/i
    },
    [[source("Internal Audit Checklist", /^Record Retention$/i)]]
  ),

  9: rule(
    {
      "6 hours or longer":
        /(?:6|six) hours? (?:or (?:longer|more)|and (?:above|longer))|(?:at least|minimum(?: of)?) (?:6|six) hours?/i,
      "written approval": /written approval|approval in writing/i,
      "Vice President": /vice president|\bVP\b/i
    },
    [[source(E, /^Air Travel$/i)]]
  ),

  10: rule(
    {
      "5 minutes": /\b(?:5|five) minutes/i
    },
    [[source(I, /^Response Times$/i), handbook("19.3")]]
  ),

  11: rule(
    {
      "9:30": /\b0?9:30\b/i,
      "18:00 or 6 PM": /18:00|6(?::00)?\s*p\.?m\.?/i,
      "Monday-Friday": /Monday\s*(?:to|through|-)\s*Friday/i
    },
    [[source(O, /^Office Hours$/i), handbook("3.2")]]
  ),

  12: rule(
    {
      "7 days": /\b(?:7|seven) days/i,
      "in writing": /in writing|written/i,
      manager: /manager/i
    },
    [[source(C, /^Conflicts of Interest$/i), handbook("17.6")]]
  ),

  13: rule(
    {
      "minimum 14 characters":
        /(?:at least|minimum(?: of)?|no fewer than)\s*14\s*characters|14\s*characters\s*(?:minimum|or more)/i,
      "mandatory MFA":
        /(?:mandatory|required|must)[^.!?]{0,70}(?:multi[- ]factor|MFA)|(?:multi[- ]factor|MFA)[^.!?]{0,70}(?:mandatory|required|must)/i
    },
    [[source(IT, /^Passwords and Access$/i), handbook("11.2")]]
  ),

  14: rule(
    {
      "12 holidays": /\b(?:12|twelve)\b/i
    },
    [[source(O, /^Company Holidays$/i)]]
  ),

  15: rule(
    {
      "20 working days": /20 working days/i,
      "per year": /(?:per|each|a) (?:calendar )?year|annually/i,
      "30 days in advance": /30 days (?:in advance|before|prior)/i,
      "People team approval":
        /People team[^.!?]{0,80}approv|approv[^.!?]{0,80}People team/i
    },
    [[handbook("5.3")]]
  ),

  16: rule(
    {
      "one-time payment": /one[- ]time|once[- ]off|single payment/i,
      "500 USD": /500\s*(?:USD|US dollars?)|(?:USD|\$)\s*500\b/i,
      "30 USD internet allowance":
        /(?:30\s*(?:USD|US dollars?)|(?:USD|\$)\s*30\b)[^.!?]{0,100}internet|internet[^.!?]{0,100}(?:30\s*(?:USD|US dollars?)|(?:USD|\$)\s*30\b)/i,
      "monthly cap": /(?:up to|maximum|capped at)[^.!?]{0,60}30\b/i,
      "per month": /monthly|per month|each month/i
    },
    [[handbook("5.4")]]
  ),

  17: rule(
    {
      "60 days": /60 days/i,
      "every two weeks":
        /every (?:2|two) weeks|fortnightly|every fortnight|biweekly/i
    },
    [[handbook("6.6")]]
  ),

  18: rule(
    {
      "75%": /75\s*(?:%|percent)/i,
      "3,000 USD": /3000\s*(?:USD|US dollars?)|(?:USD|\$)\s*3000\b/i,
      "annual cap": /(?:up to|maximum|cap)[^.!?]{0,80}3000/i,
      "per year": /per (?:calendar )?year|annually|each year/i,
      "leave within 12 months of completion":
        /leav[^.!?]{0,100}12 months[^.!?]{0,100}complet/i,
      repayment: /repay|pay back/i
    },
    [[handbook("7.4")]],
    {
      "unsupported prorated repayment":
        /month by month|prorat|pro[- ]rat|portion of the tuition/i
    }
  ),

  19: rule(
    {
      "100% match": /100\s*(?:%|percent)/i,
      "up to 5% of base salary":
        /up to 5\s*(?:%|percent) of (?:your )?base salary/i,
      "immediate vesting": /vest[^.!?]{0,40}immediately|immediate vest/i,
      "first day of month after probation":
        /first day of (?:the )?(?:next )?month[^.!?]{0,80}probation/i
    },
    [[handbook("8.3")]]
  ),

  20: rule(
    {
      "up to 6 sessions": /up to (?:6|six) (?:counselling )?sessions/i,
      "per issue per year": /per issue[^.!?]{0,40}(?:per|each|a) year/i,
      free: /free|no cost|no charge/i,
      "helpline 5100": /\b5100\b/
    },
    [[handbook("8.5")]]
  ),

  21: rule(
    {
      "36 months": /36 months|3 years|three years/i,
      "24 months": /24 months|2 years|two years/i,
      engineers: /engineer/i,
      designers: /designer/i,
      "higher specs": /higher (?:spec|performance)|higher-end/i,
      approval: /approv/i
    },
    [[handbook("9.2")]]
  ),

  22: rule(
    {
      garden: /garden/i,
      "opposite main entrance":
        /opposite (?:the )?main entrance|across from (?:the )?main entrance/i
    },
    [[handbook("10.3")]]
  ),

  23: rule(
    {
      "Restricted classification": /\bRestricted\b/i
    },
    [[handbook("11.5")]]
  ),

  24: rule(
    {
      "150 USD": /150\s*(?:USD|US dollars?)|(?:USD|\$)\s*150\b/i,
      "per full week": /full week/i,
      "4 hours off in lieu":
        /(?:4|four) hours?[^.!?]{0,50}(?:off|lieu|compensatory)/i,
      "call-out exceeds two hours":
        /(?:more than|over|exceed(?:s|ing)?)\s*(?:2|two) hours?/i
    },
    [[handbook("19.4")]]
  ),

  25: rule(
    {
      "1,500 USD": /1500\s*(?:USD|US dollars?)|(?:USD|\$)\s*1500\b/i,
      "after new hire completes probation":
        /(?:after|once|when|upon)[^.!?]{0,80}(?:new hire|new employee|referred employee)[^.!?]{0,80}(?:complet|finish|pass)[^.!?]{0,40}probation/i
    },
    [[handbook("20.3")]]
  ),

  26: rule(
    {
      "8,000 USD": /8000\s*(?:USD|US dollars?)|(?:USD|\$)\s*8000\b/i,
      "partial repayment":
        /portion|part(?:ial(?:ly)?)?\s+(?:repay|of)|pro[- ]?rat/i,
      "leave within 12 months": /leav[^.!?]{0,100}12 months/i,
      repayment: /repay|pay back/i
    },
    [[handbook("21.2")], [handbook("21.3")]]
  ),

  27: rule(
    {
      "200 USD": /200\s*(?:USD|US dollars?)|(?:USD|\$)\s*200\b/i,
      "meal voucher": /meal voucher/i,
      monthly: /monthly|per month|each month/i
    },
    [[handbook("22.3")]]
  ),

  28: rule(
    {
      "2 paid days": /(?:2|two) paid (?:volunteering )?days/i,
      "250 USD": /250\s*(?:USD|US dollars?)|(?:USD|\$)\s*250\b/i,
      "donation match": /match[^.!?]{0,80}donation|donation[^.!?]{0,80}match/i,
      "annual employee cap":
        /(?:up to|maximum|cap)[^.!?]{0,60}250[^.!?]{0,80}per employee[^.!?]{0,40}per year/i,
      "annual volunteering":
        /(?:2|two) paid (?:volunteering )?days[^.!?]{0,40}(?:per|each|a) year/i
    },
    [[handbook("23.5")]]
  ),

  29: rule(
    {
      "60 days": /60 days/i
    },
    [[handbook("24.2")]]
  ),

  30: rule(
    {
      "2 weeks": /(?:2|two) weeks/i,
      "base salary": /base salary/i,
      "each full year of service":
        /(?:every|each|per) full year (?:of service)?/i,
      eligibility: /(?:where|if|when) eligible|eligible employees/i
    },
    [[handbook("18.8")]]
  ),

  31: rule(
    {
      "5 working days": /(?:5|five) working days/i
    },
    [[handbook("19.8"), source(I, /^Post-Incident Review$/i)]]
  ),

  32: rule(
    {
      "90 days": /90 days/i
    },
    [[handbook("3.6")]]
  ),

  33: rule(
    {
      "lost device within 1 hour":
        /(?:lost|stolen)[^.!?;\n]{0,110}\b(?:1|one|an) hour/i,
      "accident within 24 hours":
        /(?:accident|near miss)[^.!?;\n]{0,110}24 hours/i
    },
    [[handbook("11.3")], [handbook("10.6")]],
    {
      "swapped laptop deadline": /(?:lost|stolen)[^.!?;\n]{0,110}24 hours/i,
      "swapped accident deadline":
        /(?:accident|near miss)[^.!?;\n]{0,110}\b(?:1|one|an) hour/i
    }
  ),

  34: rule(
    {
      "6 months": /(?:6|six) months/i
    },
    [[handbook("3.5")]]
  ),

  35: rule(
    {
      "10 minute escalation": /(?:10|ten) minutes/i,
      "engineering manager": /engineering manager/i
    },
    [[handbook("19.3")]],
    {
      "5 minute escalation":
        /(?:not\s+acknowledged|unacknowledged|no acknowledgement)[^.!?]{0,60}(?:5|five) minutes[^.!?]{0,100}escalat|escalat[^.!?]{0,50}(?:after|within|at) (?:5|five) minutes/i
    }
  ),

  R: rule(
    {
      "fair investigation": /fair investigation/i,
      "accompanied at hearing": /accompanied[^.!?]{0,40}hearing/i,
      "right of appeal": /appeal/i
    },
    [[handbook("17.7")]]
  )
};

const CITATION_PATTERN =
  /\[Source: ([^\r\n]+?), Section: ([^\r\n]+?), Lines: (\d+)-(\d+)\]/g;

function score(c, row) {
  const answer = typeof row.answer === "string" ? row.answer : "";
  const retrieved = row.retrieved || [];

  const matches = Array.from(answer.matchAll(CITATION_PATTERN), (m) => ({
    title: m[1],
    heading: m[2],
    start: Number(m[3]),
    end: Number(m[4])
  }));

  const answerText = answer
    .replace(CITATION_PATTERN, "")
    .replace(/\*\*/g, "")
    .replace(/(\d),(?=\d{3}\b)/g, "$1")
    .replace(/[–—]/g, "-")
    .trim();

  const missingFacts = [];
  const contradictions = [];
  const missingCitations = [];

  let citationPass = null;
  let hitAt5 = null;

  if (c.refuse) {
    if (answer.trim() !== REFUSAL) {
      missingFacts.push("exact refusal");
    }
  } else {
    const r = RULES[c.id];

    for (const [fact, re] of Object.entries(r.facts)) {
      if (!re.test(answerText)) {
        missingFacts.push(fact);
      }
    }

    for (const [fact, re] of Object.entries(r.reject)) {
      if (re.test(answerText)) {
        contradictions.push(fact);
      }
    }

    const matchesSource = (actual, expected) =>
      actual.title === expected.title && expected.heading.test(actual.heading);

    for (const group of r.citations) {
      if (
        !group.some((expected) =>
          matches.some(
            (actual) =>
              matchesSource(actual, expected) &&
              actual.start > 0 &&
              actual.end >= actual.start
          )
        )
      ) {
        missingCitations.push(
          group.map((s) => `${s.title}: ${s.heading.source}`).join(" OR ")
        );
      }
    }

    citationPass = missingCitations.length === 0;

    // Fresh runs record document titles; historical reports only have headings.
    hitAt5 = r.citations.every((group) =>
      group.some((expected) =>
        row.retrievedSources
          ? row.retrievedSources.some((actual) =>
              matchesSource(actual, expected)
            )
          : retrieved.some((heading) => expected.heading.test(heading))
      )
    );
  }

  const answerPass =
    !row.error && missingFacts.length === 0 && contradictions.length === 0;

  return {
    ...row,
    answerPass,
    citationPass,
    hitAt5,
    cited: matches.map((m) => m.heading).join(" | ") || null,
    missingFacts,
    contradictions,
    missingCitations,
    pass: answerPass && (c.refuse || citationPass)
  };
}

function selectCases(ids) {
  const wanted = new Set(ids);

  const cases = wanted.size
    ? CASES.filter((c) => wanted.delete(String(c.id)))
    : CASES;

  if (wanted.size) {
    throw new Error("Unknown case IDs: " + [...wanted].join(", "));
  }

  return cases;
}

function printRow(row) {
  console.log(
    `Q${row.id} ${row.pass ? "PASS" : "FAIL"} (${row.seconds ?? "?"}s) hit@5=${row.hitAt5 ?? "-"}`
  );

  if (row.error) {
    console.log("  Error:", row.error);
  }

  if (row.missingFacts.length) {
    console.log("  Missing facts:", row.missingFacts.join("; "));
  }

  if (row.contradictions.length) {
    console.log("  Contradictions:", row.contradictions.join("; "));
  }

  if (row.missingCitations.length) {
    console.log("  Missing citations:", row.missingCitations.join("; "));
  }
}

async function main() {
  const args = process.argv.slice(2);
  const rescore = args[0] === "--rescore";
  const input = rescore ? args[1] : null;
  const label = rescore ? args[2] : args[0] || "run";

  if (!label || !/^[a-zA-Z0-9_-]+$/.test(label)) {
    throw new Error("Provide a simple report label.");
  }

  const cases = selectCases(args.slice(rescore ? 3 : 1));
  const outDir = path.join(__dirname, "results");
  const outFile = path.join(outDir, `${label}.json`);
  const rows = [];

  if (rescore) {
    if (path.resolve(input) === outFile) {
      throw new Error(
        "Use a different output label to preserve the original report."
      );
    }

    const saved = JSON.parse(fs.readFileSync(input, "utf8"));

    for (const c of cases) {
      const old = saved.rows.find((r) => r.id === c.id);

      if (!old) {
        throw new Error(
          `Saved report is missing Q${c.id}. Specify only available case IDs.`
        );
      }

      if (old.question !== c.question || old.team !== TEAM[c.team]) {
        throw new Error(`Saved report question or team mismatch: Q${c.id}`);
      }

      const row = score(c, old);

      rows.push(row);
      printRow(row);
    }
  } else {
    // Load the agent only for live evaluation, so rescoring needs no Ollama.
    const { createAgentGraph } = require(path.join(root, "src/agent/graph"));

    const { retrieveNode } = require(
      path.join(root, "src/agent/nodes/retrieve")
    );

    const { assessNode } = require(path.join(root, "src/agent/nodes/assess"));

    const { answerNode } = require(path.join(root, "src/agent/nodes/answer"));

    const graph = createAgentGraph({
      retrieve: retrieveNode,
      assess: assessNode,
      answer: answerNode
    });

    for (const c of cases) {
      const team = TEAM[c.team];
      const started = Date.now();

      let raw = {
        id: c.id,
        team,
        question: c.question
      };

      try {
        const state = await graph.invoke({
          question: c.question,
          authenticatedTeam: team,
          searchQuery: c.question,
          retryCount: 0
        });

        const results = (state.results || []).slice(0, 5);

        raw = {
          ...raw,
          answer: state.answer,
          retrieved: results.map((r) => r.heading),
          retrievedSources: results.map((r) => ({
            title: r.title,
            heading: r.heading,
            version: r.version,
            status: r.status
          }))
        };
      } catch (error) {
        raw.error = error.message;
      }

      const row = score(c, {
        ...raw,
        seconds: Number(((Date.now() - started) / 1000).toFixed(1))
      });

      rows.push(row);
      printRow(row);
    }
  }

  const scored = rows.filter((r) => typeof r.id === "number" && r.id <= 35);

  const refusals = rows.filter((r) => typeof r.id === "number" && r.id >= 36);

  const rights = rows.find((r) => r.id === "R");

  const ratio = (group, field) =>
    group.length
      ? `${group.filter((r) => r[field]).length}/${group.length}`
      : null;

  const summary = {
    label,
    date: new Date().toISOString(),
    scoringVersion: "strict-v2",
    mode: rescore ? "rescore" : "live",

    retrievalMetric: rows.some((r) => !r.retrievedSources)
      ? "section-heading-only for historical rows"
      : "document-title-and-section",

    partsAD: {
      answerAndCitationCorrect: ratio(scored, "pass"),
      answerCorrect: ratio(scored, "answerPass"),
      citationCorrect: ratio(scored, "citationPass"),
      hitAt5: ratio(scored, "hitAt5")
    },

    refusals: ratio(refusals, "pass"),

    handbookRightsCase: rights ? (rights.pass ? "PASS" : "FAIL") : null,

    failures: rows.filter((r) => !r.pass).map((r) => r.id)
  };

  fs.mkdirSync(outDir, { recursive: true });

  fs.writeFileSync(outFile, JSON.stringify({ summary, rows }, null, 2));

  console.log("\nSUMMARY", JSON.stringify(summary, null, 2));
  console.log("Saved:", outFile);

  if (summary.failures.length) {
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error("Evaluation failed:", error);
  process.exitCode = 1;
});

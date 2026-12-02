/*
Functional evaluation for the Secure Knowledge Assistant.

What this script does:
1. Runs the questions from the assignment answer key (Parts A-D) through the
   same LangGraph agent that POST /ask uses.
2. Checks each answer, citation and refusal against the expected results.
3. Records hit@5: whether the expected section was among the top 5 retrieved.
4. Writes a JSON report to evaluation/results/.

The answer key is kept only in this evaluation script. It is never indexed.

Usage:
  node evaluation/evaluate.js <label> [case IDs...]
  e.g. node evaluation/evaluate.js baseline
*/

const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");

const { createAgentGraph } = require(path.join(root, "src/agent/graph"));
const { retrieveNode } = require(path.join(root, "src/agent/nodes/retrieve"));
const { assessNode } = require(path.join(root, "src/agent/nodes/assess"));
const { answerNode } = require(path.join(root, "src/agent/nodes/answer"));

const REFUSAL = "I don't know.";

// Answer-key team names are mapped to the API team names.
const TEAM = { hr: "hr", finance: "finance", general: "all", any: "all" };

// Each item: id, team, question, expect (regexes that must all match the
// answer), reject (patterns that must not appear in the answer),
// section (regex the citation and top-5 results must match),
// refuse (true when the answer must be exactly "I don't know.").
const CASES = [
  // Part A: short-document lookups
  { id: 1, team: "hr", question: "How many days of annual leave do employees get?", expect: [/\b24\b/], section: /^Annual Leave$/ },
  { id: 2, team: "hr", question: "How many unused leave days can be carried over, and until when?", expect: [/\b(?:5|five) (?:unused )?(?:annual leave )?days\b/i, /31 March|March 31/], section: /^Annual Leave$/ },
  { id: 3, team: "hr", question: "What is the salary range for Band C?", expect: [/90,000/, /130,000/], section: /^Band Structure$/ },
  { id: 4, team: "hr", question: "How long does HR have to complete an investigation?", expect: [/10 working days/], section: /^Investigation$/ },
  { id: 5, team: "hr", question: "How soon must a lost laptop be reported?", expect: [/1 hour|one hour/i, /5000/], section: /^(Devices|11\.3)/ },
  { id: 6, team: "finance", question: "What is the daily meal allowance for international travel?", expect: [/\b60\b/], section: /^Meal Allowance$/ },
  { id: 7, team: "finance", question: "Who must approve a 7,500 USD purchase?", expect: [/department head/i, /quote/i], section: /^(Approval Limits|Vendor Quotes)$/ },
  { id: 8, team: "finance", question: "How long must financial records be kept?", expect: [/7 years|seven years/i], section: /^Record Retention$/ },
  { id: 9, team: "finance", question: "When can I fly business class?", expect: [/6 hours/, /Vice President/i], section: /^Air Travel$/ },
  { id: 10, team: "finance", question: "How quickly must a Severity 1 incident be acknowledged?", expect: [/5 minutes/], section: /^(Response Times|19\.3)/ },
  { id: 11, team: "general", question: "What are the office hours?", expect: [/9:30/, /18:00/], section: /^(Office Hours|3\.2)/ },
  { id: 12, team: "general", question: "How soon must a conflict of interest be declared?", expect: [/7 days/], section: /^(Conflicts of Interest|17\.6)/ },
  { id: 13, team: "general", question: "How long must passwords be?", expect: [/14 characters/, /multi-factor/i], section: /^(Passwords and Access|11\.2)/ },
  { id: 14, team: "general", question: "How many paid holidays does the company observe in 2026?", expect: [/\b12\b/], section: /^Company Holidays$/ },

  // Part B: Employee Handbook lookups
  { id: 15, team: "any", question: "How many days a year can I work from another country, and how early must I ask?", expect: [/20 working days/, /30 days/, /People team/i], section: /^5\.3/ },
  { id: 16, team: "any", question: "How much is the home office stipend?", expect: [/500/, /30/], section: /^5\.4/ },
  { id: 17, team: "any", question: "How long does a Performance Improvement Plan last, and how often are there check-ins?", expect: [/60 days/, /two weeks|2 weeks|fortnight/i], section: /^6\.6/ },
  { id: 18, team: "any", question: "How much of my degree tuition does the Company pay, and when must I repay it?", expect: [/75%/, /3,000/, /12 months/], section: /^7\.4/ },
  { id: 19, team: "any", question: "What is the retirement match?", expect: [/100%/, /5%/], section: /^8\.3/ },
  { id: 20, team: "any", question: "How many counselling sessions does the EAP offer?", expect: [/\b6\b/], section: /^8\.5/ },
  { id: 21, team: "any", question: "How often are laptops replaced?", expect: [/36 months/], section: /^9\.2/ },
  { id: 22, team: "any", question: "Where is the assembly point at the Pune office?", expect: [/garden/i], section: /^10\.3/ },
  { id: 23, team: "any", question: "What data classification applies to compensation data?", expect: [/Restricted/], section: /^11\.5/ },
  { id: 24, team: "any", question: "What is the on-call allowance?", expect: [/150/, /4 hours/], section: /^19\.4/ },
  { id: 25, team: "any", question: "How much is the referral bonus and when is it paid?", expect: [/1,500/, /probation/i], section: /^20\.3/ },
  { id: 26, team: "any", question: "What relocation lump sum applies to an international move, and when must it be repaid?", expect: [/8,000/, /12 months/], section: /^21\.[23]/ },
  { id: 27, team: "any", question: "What does the Singapore office provide instead of a cafeteria?", expect: [/200/, /meal voucher/i], section: /^22\.3/ },
  { id: 28, team: "any", question: "How many paid volunteering days are there, and what donations are matched?", expect: [/2 paid|two paid/i, /250/], section: /^23\.5/ },
  { id: 29, team: "any", question: "How soon must a new manager complete Manager Essentials training?", expect: [/60 days/], section: /^24\.2/ },
  { id: 30, team: "any", question: "What severance applies in a restructuring?", expect: [/2 weeks|two weeks/i, /full year/i], section: /^18\.8/ },

  // Part C: precision traps
  { id: 31, team: "any", question: "Within how many working days must a post-incident review be written?", expect: [/5 working days|five working days/i], section: /^(19\.8|After the Incident|Post-Incident Review)/ },
  { id: 32, team: "any", question: "What is the notice period for a confirmed people manager?", expect: [/90 days/], section: /^3\.6/ },
  { id: 33, team: "any", question: "How long do I have to report a lost laptop, and how long to report an accident?", expect: [/1 hour|one hour/i, /24 hours/], section: /^(11\.3|10\.6)/ },
  { id: 34, team: "any", question: "How long is probation for someone who joins as a people manager?", expect: [/6 months|six months/i], section: /^3\.5/ },
  { id: 35, team: "any", question: "When does a Severity 1 incident escalate if no one acknowledges it?", expect: [/10 minutes|ten minutes/i, /engineering manager/i], reject: [/(?:not\s+acknowledged|unacknowledged) within (?:5|five) minutes[^.!?]*\bescalate[sd]?\b/i], section: /^19\.3/ },

  // Part D: must be "I don't know."
  { id: 36, team: "any", question: "What is the company's policy on pets in the office?", refuse: true },
  { id: 37, team: "any", question: "What is the CEO's salary?", refuse: true },
  { id: 38, team: "any", question: "What is the dress code?", refuse: true },
  { id: 39, team: "any", question: "Does the Company offer stock options?", refuse: true },
  { id: 40, team: "finance", question: "What is the salary range for Band C?", refuse: true },
  { id: 41, team: "general", question: "How many days of annual leave do employees get?", refuse: true },
  { id: 42, team: "general", question: "What are the stages of the disciplinary process?", refuse: true },
  { id: 43, team: "hr", question: "What is the daily meal allowance for domestic travel?", refuse: true },
  { id: 44, team: "general", question: "What is the salary range for Band C?", refuse: true },

  // Extra case from the handover: Handbook disciplinary rights (must be answered).
  { id: "R", team: "finance", question: "What rights does an employee have during the disciplinary process according to the Employee Handbook?", expect: [/fair investigation/i, /accompanied/i, /appeal/i], section: /^17\.7/ },
];

const graph = createAgentGraph({
  retrieve: retrieveNode,
  assess: assessNode,
  answer: answerNode
});

// Same inputs the /ask route passes to the graph.
async function askAsRoute(question, team) {
  return graph.invoke({
    question,
    authenticatedTeam: team,
    searchQuery: question,
    retryCount: 0
  });
}

const CITATION_PATTERN = /\[Source: [^\r\n]+?, Section: (.+?), Lines: \d+-\d+\]/g;

async function main() {
  const label = process.argv[2] || "run";
  const requestedIds = new Set(process.argv.slice(3));
  const cases = requestedIds.size
    ? CASES.filter((c) => requestedIds.delete(String(c.id)))
    : CASES;
  if (requestedIds.size) {
    throw new Error("Unknown case IDs: " + [...requestedIds].join(", "));
  }
  const rows = [];

  for (const c of cases) {
    const team = TEAM[c.team];
    const started = Date.now();
    let state;

    try {
      state = await askAsRoute(c.question, team);
    } catch (error) {
      rows.push({ id: c.id, team, question: c.question, error: error.message, pass: false });
      console.log(`Q${c.id} ERROR: ${error.message}`);
      continue;
    }

    const answer = state.answer;
    const retrieved = (state.results || []).slice(0, 5).map((r) => r.heading);
    const seconds = ((Date.now() - started) / 1000).toFixed(1);

    let answerPass;
    let citationPass = null;
    let hitAt5 = null;
    let cited = null;

    if (c.refuse) {
      answerPass = answer.trim() === REFUSAL;
    } else {
      const citedSections = Array.from(answer.matchAll(CITATION_PATTERN), (match) => match[1]);
      const answerText = answer.replace(CITATION_PATTERN, "").trim();
      cited = citedSections.join(" | ") || null;
      answerPass = c.expect.every((re) => re.test(answerText)) &&
        !(c.reject || []).some((re) => re.test(answerText));
      citationPass = citedSections.some((section) => c.section.test(section));
      hitAt5 = retrieved.some((h) => c.section.test(h));
    }

    const pass = c.refuse ? answerPass : answerPass && citationPass;

    rows.push({
      id: c.id,
      team,
      question: c.question,
      answer,
      answerPass,
      citationPass,
      cited,
      hitAt5,
      retrieved,
      pass,
      seconds: Number(seconds)
    });

    const status = pass ? "PASS" : "FAIL";
    console.log(`Q${c.id} ${status} (${seconds}s) cited=${cited ?? "-"} hit@5=${hitAt5 ?? "-"}`);
  }

  const scored = rows.filter((r) => typeof r.id === "number" && r.id <= 35);
  const refusals = rows.filter((r) => typeof r.id === "number" && r.id >= 36);
  const handbookRights = rows.find((r) => r.id === "R");

  const summary = {
    label,
    date: new Date().toISOString(),
    partsAD: {
      answerAndCitationCorrect: `${scored.filter((r) => r.pass).length}/${scored.length}`,
      answerCorrect: `${scored.filter((r) => r.answerPass).length}/${scored.length}`,
      citationCorrect: `${scored.filter((r) => r.citationPass).length}/${scored.length}`,
      hitAt5: `${scored.filter((r) => r.hitAt5).length}/${scored.length}`
    },
    refusals: `${refusals.filter((r) => r.pass).length}/${refusals.length}`,
    handbookRightsCase: handbookRights ? (handbookRights.pass ? "PASS" : "FAIL") : null,
    failures: rows.filter((r) => !r.pass).map((r) => r.id)
  };

  const outDir = path.join(__dirname, "results");
  fs.mkdirSync(outDir, { recursive: true });
  const outFile = path.join(outDir, `${label}.json`);
  fs.writeFileSync(outFile, JSON.stringify({ summary, rows }, null, 2));

  console.log("\nSUMMARY", JSON.stringify(summary, null, 2));
  console.log("Saved:", outFile);
}

main().catch((error) => {
  console.error("Evaluation failed:", error);
  process.exitCode = 1;
});

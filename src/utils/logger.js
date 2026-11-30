
const fs = require("fs");
const path = require("path");

const LOG_DIR = path.join(__dirname, "../../logs");
const LOG_FILE = path.join(LOG_DIR, "audit.log");

function logAudit({ team, tool, query, outcome }) {
  const entry = {
    timestamp: new Date().toISOString(),
    team,
    tool,
    query,
    outcome
  };

  fs.mkdirSync(LOG_DIR, { recursive: true });

  fs.appendFileSync(
    LOG_FILE,
    JSON.stringify(entry) + "\n",
    "utf8"
  );
}

module.exports = { logAudit };

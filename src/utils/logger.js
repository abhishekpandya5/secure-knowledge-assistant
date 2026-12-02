const fs = require("fs");
const path = require("path");

const LOG_DIR = path.join(__dirname, "../../logs");
const LOG_FILE = path.join(LOG_DIR, "audit.log");

// Remove sensitive credentials before writing a query to logs.
function redactSensitiveData(query) {
  if (typeof query !== "string") {
    return "";
  }

  let sanitized = query;

  // Remove configured API keys wherever they appear.
  const apiKeys = [
    process.env.HR_API_KEY,
    process.env.FINANCE_API_KEY,
    process.env.ALL_API_KEY,
    process.env.MCP_API_KEY
  ]
    .filter(Boolean)
    .sort((a, b) => b.length - a.length);

  for (const key of apiKeys) {
    sanitized = sanitized.split(key).join("[REDACTED]");
  }

  // Remove other Bearer credentials.
  sanitized = sanitized.replace(/\bBearer\s+\S+/gi, "Bearer [REDACTED]");

  // Prevent excessively large audit entries.
  return sanitized.slice(0, 2000);
}

function logAudit({ team, tool, query, outcome }) {
  const entry = {
    timestamp: new Date().toISOString(),
    team: team || "unknown",
    tool,
    query: redactSensitiveData(query),
    outcome
  };

  fs.mkdirSync(LOG_DIR, {
    recursive: true,
    mode: 0o700
  });

  fs.appendFileSync(LOG_FILE, JSON.stringify(entry) + "\n", {
    encoding: "utf8",
    mode: 0o600
  });
}

module.exports = { logAudit };

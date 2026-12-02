const crypto = require("crypto");

// Validate an API key and return its associated team.
// This function can be used by both Express and MCP.
function getTeamForApiKey(providedKey) {
  if (typeof providedKey !== "string" || !providedKey) {
    return null;
  }

  const apiKeys = [
    {
      key: process.env.HR_API_KEY,
      team: "hr"
    },
    {
      key: process.env.FINANCE_API_KEY,
      team: "finance"
    },
    {
      key: process.env.ALL_API_KEY,
      team: "all"
    }
  ];

  const providedBuffer = Buffer.from(providedKey);

  const matchedKey = apiKeys.find(({ key }) => {
    if (!key) {
      return false;
    }

    const configuredBuffer = Buffer.from(key);

    if (configuredBuffer.length !== providedBuffer.length) {
      return false;
    }

    return crypto.timingSafeEqual(configuredBuffer, providedBuffer);
  });

  return matchedKey ? matchedKey.team : null;
}

// Express middleware for HTTP API authentication.
function authenticateApiKey(req, res, next) {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({
      error: "Unauthorized. API key is missing."
    });
  }

  const providedKey = authHeader.slice(7);

  const authenticatedTeam = getTeamForApiKey(providedKey);

  if (!authenticatedTeam) {
    return res.status(401).json({
      error: "Unauthorized. Invalid API key."
    });
  }

  // Team identity comes only from the verified API key.
  req.user = {
    team: authenticatedTeam
  };

  next();
}

module.exports = {
  authenticateApiKey,
  getTeamForApiKey
};

/*
What this code does
1. Reads the API key from the request's Authorization header.
2. Checks it against the three configured API keys.
3. Identifies the authenticated team.
4. Attaches that team to req.user.
5. Rejects requests with missing or invalid keys.

The timingSafeEqual comparison helps prevent timing-based attacks when comparing API keys.
*/

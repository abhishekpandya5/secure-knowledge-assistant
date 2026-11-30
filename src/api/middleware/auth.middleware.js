const crypto = require("crypto");

function authenticateApiKey(req, res, next) {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({
      error: "Unauthorized. API key is missing."
    });
  }

  const providedKey = authHeader.slice(7);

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

  const matchedKey = apiKeys.find(({ key }) => {
    if (!key || key.length !== providedKey.length) {
      return false;
    }

    return crypto.timingSafeEqual(Buffer.from(key), Buffer.from(providedKey));
  });

  if (!matchedKey) {
    return res.status(401).json({
      error: "Unauthorized. Invalid API key."
    });
  }

  // Team identity comes from the verified API key,
  // never from the user's question or request body.
  req.user = {
    team: matchedKey.team
  };

  next();
}

module.exports = { authenticateApiKey };

/*
What this code does
1. Reads the API key from the request's Authorization header.
2. Checks it against the three configured API keys.
3. Identifies the authenticated team.
4. Attaches that team to req.user.
5. Rejects requests with missing or invalid keys.

The timingSafeEqual comparison helps prevent timing-based attacks when comparing API keys.
*/

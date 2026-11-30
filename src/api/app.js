
require("dotenv").config();

const express = require("express");
const { authenticateApiKey } = require("./middleware/auth.middleware");

const app = express();

app.use(express.json());

// Simple health check (does not require authentication)
app.get("/health", (req, res) => {
  res.json({
    status: "healthy",
    service: "Secure Knowledge Assistant API"
  });
});

// Temporary protected route to verify authentication
app.get("/test-auth", authenticateApiKey, (req, res) => {
  res.json({
    message: "Authentication successful.",
    team: req.user.team
  });
});

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(`Secure Knowledge Assistant API running on port ${PORT}`);
});

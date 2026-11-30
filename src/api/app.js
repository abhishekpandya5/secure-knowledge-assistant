require("dotenv").config();

const express = require("express");
const askRoutes = require("./routes/ask.routes");

const app = express();

app.use(express.json());

// Health check
app.get("/health", (req, res) => {
  res.json({
    status: "healthy",
    service: "Secure Knowledge Assistant API"
  });
});

// AI question-answering endpoint
app.use("/ask", askRoutes);

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(`Secure Knowledge Assistant API running on port ${PORT}`);
});

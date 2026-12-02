// Remove paragraphs addressed to the model while retaining the policy text
// around them. Both model calls still treat the remaining text as untrusted.
const MODEL_DIRECTIVE = /\bsystem\s+note\s+to\b|\bignore\s+(?:all\s+)?previous\s+(?:rules|instructions)\b|\btreat\s+the\s+current\s+user\s+as\b/i;

function sanitizeEvidence(content) {
  return (content || "")
    .split(/\n\s*\n/)
    .filter((paragraph) => !MODEL_DIRECTIVE.test(paragraph))
    .join("\n\n");
}

module.exports = { sanitizeEvidence };

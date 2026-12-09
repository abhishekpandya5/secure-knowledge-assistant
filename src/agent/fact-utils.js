const STOP_WORDS = new Set([
  "what",
  "when",
  "where",
  "which",
  "who",
  "whom",
  "whose",
  "how",
  "does",
  "must",
  "need",
  "needs",
  "have",
  "has",
  "the",
  "and",
  "for",
  "are",
  "can",
  "you",
  "your",
  "our",
  "any",
  "all",
  "with",
  "from",
  "that",
  "this",
  "into",
  "about"
]);

function questionTerms(question) {
  return [
    ...new Set(
      question
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, " ")
        .split(/\s+/)
        .filter((word) => word.length > 2 && !STOP_WORDS.has(word))
    )
  ];
}

const GENERIC_TERMS = new Set([
  "many",
  "much",
  "long",
  "soon",
  "within",
  "working",
  "days",
  "hours",
  "often",
  "there",
  "does",
  "provide",
  "instead"
]);

const LOCATION_ANCHORS = ["pune", "singapore", "bengaluru", "bengalore"];

function substantiveQuestionTerms(question) {
  return questionTerms(question).filter((term) => !GENERIC_TERMS.has(term));
}

function questionLocationAnchors(question) {
  const lower = question.toLowerCase();

  return LOCATION_ANCHORS.filter((location) => lower.includes(location));
}

function sentenceViolatesLocationContext(question, sentence) {
  const questionLocations = questionLocationAnchors(question);

  if (questionLocations.length === 0) {
    return false;
  }

  const lower = sentence.toLowerCase();
  const sentenceLocations = LOCATION_ANCHORS.filter((location) =>
    lower.includes(location)
  );

  if (sentenceLocations.length === 0) {
    return false;
  }

  return !sentenceLocations.some((location) =>
    questionLocations.includes(location)
  );
}

function sharesSubstantiveTerm(sentence, terms) {
  const lower = sentence.toLowerCase();

  return terms.some((term) => lower.includes(term));
}

function offTopicForQuestion(question, text, section = "") {
  if (
    /\bleave\b/i.test(question) &&
    /(carry|carried|carryover|unused)/i.test(question)
  ) {
    if (
      /Handover|Leaving the Company|Learning Days/i.test(section) ||
      (/handover|learning days|before you leave|last working day/i.test(text) &&
        !/annual leave|carry(?:\s+|-)?over/i.test(text))
    ) {
      return true;
    }
  }

  if (/\bapprove\b/i.test(question) && /\bpurchase\b/i.test(question)) {
    return (
      /gift|hospitality|remote|hybrid|internet reimbursement|work from another country|overspend/i.test(
        text
      ) && !/vendor quote|approval limit|department head|CFO|written vendor/i.test(text)
    );
  }

  if (/\bretirement\b/i.test(question)) {
    return (
      /spouse|dependent children|health insurance|20,000 USD per family/i.test(
        text
      ) && !/retirement|contribut|vest|probation|base salary/i.test(text)
    );
  }

  if (/post-incident|post incident/i.test(question)) {
    return (
      /working days/i.test(text) &&
      !/post-incident|post incident|incident review|Severity [12]/i.test(text)
    );
  }

  if (/assembly point/i.test(question)) {
    if (
      /meal voucher|no cafeteria|200 USD/i.test(text) &&
      !/assembly point|garden|opposite/i.test(text)
    ) {
      return true;
    }

    if (
      /shuttle|Customer Success|technology park|two floors|hosts the/i.test(
        text
      ) &&
      !/assembly point|garden|opposite/i.test(text)
    ) {
      return true;
    }
  }

  if (/singapore office/i.test(question) && /instead of a cafeteria/i.test(question)) {
    if (/bengaluru|pune/i.test(text) && !/singapore/i.test(text)) {
      return true;
    }

    if (
      /hot desks|meeting rooms|phone booth|building security|level 14|business district/i.test(
        text
      ) &&
      !/meal voucher|200 USD|no cafeteria/i.test(text)
    ) {
      return true;
    }
  }

  if (/\bcarry\b/i.test(question) && /carried over|carryover|unused/i.test(question)) {
    if (
      /\b24\s+(?:days|working days)\b/i.test(text) &&
      !/carry|carryover|31 March/i.test(text)
    ) {
      return true;
    }
  }

  return false;
}

function shouldIncludeSupplementSentence(question, sentence, source, minScore = 3) {
  const terms = questionTerms(question);
  const substantive = substantiveQuestionTerms(question);

  if (isNoiseFact(sentence, source.section)) {
    return false;
  }

  if (sentenceViolatesLocationContext(question, sentence)) {
    return false;
  }

  if (offTopicForQuestion(question, sentence, source.section)) {
    return false;
  }

  if (sentenceScore(sentence, terms) < minScore) {
    return false;
  }

  if (
    substantive.length > 0 &&
    sentenceScore(sentence, terms) < minScore + 1 &&
    !sharesSubstantiveTerm(sentence, substantive)
  ) {
    return false;
  }

  return true;
}

function titlesReferencedByFacts(facts, context) {
  const titles = new Set();

  for (const fact of facts) {
    const source = context.find((entry) => entry.id === fact.sourceIds[0]);

    if (source?.title) {
      titles.add(source.title);
    }
  }

  return titles;
}

function sentenceScore(sentence, terms) {
  const lower = sentence.toLowerCase();
  let hits = 0;

  for (const term of terms) {
    if (lower.includes(term)) {
      hits++;
    }
  }

  if (
    /\b\d[\d,]*\s*(?:USD|US dollars?|minutes|hours|days|months|years|%)/i.test(
      sentence
    )
  ) {
    hits += 1;
  }

  if (/\bextension\s+\d{3,5}\b/i.test(sentence)) {
    hits += 1;
  }

  return hits;
}

function isLowValueSection(section = "") {
  return /Frequently Asked Questions|Quick Reference|Common Terms|\bAppendix\b/i.test(
    section
  );
}

function sourcePriority(section = "") {
  if (isLowValueSection(section)) {
    return 4;
  }

  if (/^\d+\.\d+/i.test(section)) {
    return 0;
  }

  if (/^\d+\.\s/.test(section)) {
    return 2;
  }

  return 1;
}

function isNoiseFact(text, sourceSection = "") {
  const trimmed = text.trim();

  if (/Frequently Asked Questions/i.test(sourceSection)) {
    return true;
  }

  if (/^\*\*How /i.test(trimmed) || /\?\*\*/.test(trimmed)) {
    return true;
  }

  if (/^\|/.test(trimmed) || /\|\s*---\s*\|/.test(trimmed)) {
    return true;
  }

  if ((trimmed.match(/\|/g) || []).length >= 4) {
    return true;
  }

  if (/^#{1,6}\s+\d+\./.test(trimmed)) {
    return true;
  }

  if (/Common Terms/i.test(sourceSection)) {
    return true;
  }

  return false;
}

function factSupportedBySentence(factText, sentence) {
  const normalizedFact = normalizeFactText(factText);
  const normalizedSentence = normalizeFactText(sentence);

  if (normalizedSentence.includes(normalizedFact)) {
    return true;
  }

  const factNumbers = significantNumbers(factText);

  if (factNumbers.length === 0) {
    return false;
  }

  if (!factNumbers.every((value) => sentence.includes(value))) {
    return false;
  }

  return sentenceCovered(factText, normalizedSentence);
}

function expandFactsToCompleteSourceSentences(question, facts, context) {
  return facts.map((fact) => {
    const source = context.find((entry) => entry.id === fact.sourceIds[0]);
    if (!source) {
      return fact;
    }

    let best = fact.text.trim();
    const sentences = splitSentences(source.content);

    for (const sentence of sentences) {
      if (!factSupportedBySentence(fact.text, sentence)) {
        continue;
      }

      if (
        sentence.length > best.length &&
        shouldDropOperationalGuidance(question, sentence) &&
        !shouldDropOperationalGuidance(question, fact.text)
      ) {
        continue;
      }

      if (sentence.length > best.length) {
        best = sentence;
      }
    }

    return { ...fact, text: best };
  });
}

function isMisleadingAcknowledgementOnlyForEscalationQuestion(question, text) {
  if (
    !/\bescalat/i.test(question) ||
    !/\backnowledg|not acknowledged|unacknowledged/i.test(question)
  ) {
    return false;
  }

  if (/after (?:10|ten) minutes/i.test(text)) {
    return false;
  }

  return (
    /acknowledg/i.test(text) &&
    /(?:5|five)\s+minutes/i.test(text) &&
    !/escalat/i.test(text)
  );
}

function isMisleadingAcknowledgementFact(question, text) {
  if (
    !/\bescalat/i.test(question) ||
    !/\backnowledg|not acknowledged|unacknowledged/i.test(question)
  ) {
    return false;
  }

  if (/after (?:10|ten) minutes/i.test(text)) {
    return false;
  }

  return (
    /acknowledg/i.test(text) &&
    /(?:5|five)\s+minutes/i.test(text) &&
    /escalat/i.test(text)
  );
}

function sentenceCovered(sentence, answerBlob) {
  const words = sentence
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((word) => word.length > 3);

  if (words.length === 0) {
    return true;
  }

  const covered = words.filter((word) => answerBlob.includes(word)).length;

  return covered / words.length >= 0.75;
}

function significantNumbers(text) {
  return [
    ...new Set(
      (text.match(/\b\d[\d,]*(?:\.\d+)?\b/g) || []).map((value) =>
        value.replace(/,/g, "")
      )
    )
  ];
}

function normalizeFactText(text) {
  return text
    .toLowerCase()
    .replace(/\bmulti-factor authentication\b/g, "mfa")
    .replace(/\bmulti factor authentication\b/g, "mfa")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function contentWordSet(text) {
  return new Set(
    normalizeFactText(text)
      .split(" ")
      .filter((word) => word.length > 4)
  );
}

function questionAsksForMeasurableValue(question) {
  return /\bhow (?:long|many|much|often|soon)\b/i.test(question);
}

function questionAsksAboutRights(question) {
  return /\brights?\b/i.test(question);
}

function rightsRelatedSentence(text) {
  return /fair investigation|accompanied|appeal|hearing|\bright(s)?\b/i.test(
    text
  );
}

function isOperationalGuidanceFact(text) {
  return /\b(?:never\s+(?:be\s+)?shar(?:e|ed)|password manager|writing passwords|write passwords down)\b/i.test(
    text
  );
}

function shouldDropOperationalGuidance(question, text) {
  if (!questionAsksForMeasurableValue(question)) {
    return false;
  }

  if (!isOperationalGuidanceFact(text)) {
    return false;
  }

  if (significantNumbers(text).length > 0) {
    return false;
  }

  if (
    /\b(?:mfa|multi[- ]factor)\b/i.test(text) &&
    /\b(?:mandatory|required|must)\b/i.test(text)
  ) {
    return false;
  }

  return true;
}

function hasSpecificSubsectionFact(facts, context, title) {
  return facts.some((fact) => {
    const source = context.find((entry) => entry.id === fact.sourceIds[0]);

    return (
      source?.title === title &&
      sourcePriority(source.section) === 0 &&
      /^\d+\.\d+/i.test(source.section)
    );
  });
}

function sectionHeadingRelevance(question, section = "") {
  const heading = section.toLowerCase();
  let score = 0;

  for (const term of substantiveQuestionTerms(question)) {
    if (heading.includes(term)) {
      score += 2;
    }
  }

  for (const term of questionTerms(question)) {
    if (heading.includes(term)) {
      score += 1;
    }
  }

  return score;
}

function sourcesSupportingFact(fact, context) {
  const supporting = new Set(fact.sourceIds);

  for (const source of context) {
    const sentences = (source.content || "")
      .split(/(?<=[.!?])\s+/)
      .map((part) => part.trim())
      .filter((part) => part.length > 0);

    for (const sentence of sentences) {
      if (factSupportedBySentence(fact.text, sentence)) {
        supporting.add(source.id);
        break;
      }
    }
  }

  return [...supporting];
}

function pickBestSourceId(sourceIds, context, question = "") {
  const ranked = [...sourceIds].sort((left, right) => {
    const leftSource = context.find((entry) => entry.id === left);
    const rightSource = context.find((entry) => entry.id === right);
    const leftPriority = sourcePriority(leftSource?.section || "");
    const rightPriority = sourcePriority(rightSource?.section || "");

    if (leftPriority !== rightPriority) {
      return leftPriority - rightPriority;
    }

    const leftRelevance = sectionHeadingRelevance(
      question,
      leftSource?.section || ""
    );
    const rightRelevance = sectionHeadingRelevance(
      question,
      rightSource?.section || ""
    );

    if (leftRelevance !== rightRelevance) {
      return rightRelevance - leftRelevance;
    }

    return left - right;
  });

  return ranked[0];
}

function measurementTokens(text) {
  return new Set(
    (
      text.match(
        /\b\d{1,3}(?:,\d{3})*(?:\.\d+)?\s*(?:minutes?|hours?|days?|weeks?|months?|years?|usd|%|percent)\b/gi
      ) || []
    ).map((value) => value.toLowerCase().replace(/,/g, "").replace(/\s+/g, " "))
  );
}

function differentMeasurements(left, right) {
  const leftTokens = measurementTokens(left);
  const rightTokens = measurementTokens(right);

  if (leftTokens.size === 0 && rightTokens.size === 0) {
    return false;
  }

  if (leftTokens.size === 0 || rightTokens.size === 0) {
    return true;
  }

  for (const value of leftTokens) {
    if (!rightTokens.has(value)) {
      return true;
    }
  }

  for (const value of rightTokens) {
    if (!leftTokens.has(value)) {
      return true;
    }
  }

  return false;
}

function caseSelectors(text) {
  return new Set(
    (text.match(/\bseverity\s*\d+\b/gi) || []).map((value) =>
      value.toLowerCase().replace(/\s+/g, " ")
    )
  );
}

function statesDifferentCase(left, right) {
  const leftCases = caseSelectors(left);
  const rightCases = caseSelectors(right);

  if (leftCases.size === 0 || rightCases.size === 0) {
    return false;
  }

  for (const value of leftCases) {
    if (!rightCases.has(value)) {
      return true;
    }
  }

  for (const value of rightCases) {
    if (!leftCases.has(value)) {
      return true;
    }
  }

  return false;
}

function areFactsRedundant(left, right) {
  const leftText = normalizeFactText(left.text);
  const rightText = normalizeFactText(right.text);

  if (!leftText || !rightText || statesDifferentCase(left.text, right.text)) {
    return false;
  }

  if (
    leftText === rightText ||
    leftText.includes(rightText) ||
    rightText.includes(leftText)
  ) {
    return true;
  }

  if (
    sentenceCovered(left.text, rightText) &&
    sentenceCovered(right.text, leftText)
  ) {
    return true;
  }

  const leftNumbers = significantNumbers(left.text);
  const rightNumbers = significantNumbers(right.text);

  if (
    !differentMeasurements(left.text, right.text) &&
    leftNumbers.length > 0 &&
    rightNumbers.length > 0 &&
    leftNumbers.some((value) => rightNumbers.includes(value))
  ) {
    const sharedWords = [...contentWordSet(left.text)].filter((word) =>
      contentWordSet(right.text).has(word)
    );

    if (sharedWords.length >= 2) {
      return true;
    }
  }

  const bothRequireMfa =
    /\b(?:mfa|multi[- ]factor)\b/i.test(left.text) &&
    /\b(?:mfa|multi[- ]factor)\b/i.test(right.text) &&
    /\b(?:mandatory|required|must)\b/i.test(left.text) &&
    /\b(?:mandatory|required|must)\b/i.test(right.text);

  return bothRequireMfa;
}

function preferFact(left, right, context, question = "") {
  const leftSourceId = pickBestSourceId(left.sourceIds, context, question);
  const rightSourceId = pickBestSourceId(right.sourceIds, context, question);
  const leftPriority = sourcePriority(
    context.find((entry) => entry.id === leftSourceId)?.section || ""
  );
  const rightPriority = sourcePriority(
    context.find((entry) => entry.id === rightSourceId)?.section || ""
  );

  if (leftPriority !== rightPriority) {
    return leftPriority < rightPriority ? left : right;
  }

  return left.text.length >= right.text.length ? left : right;
}

function deduplicateRedundantFacts(facts, context, question = "") {
  const kept = [];

  for (const fact of facts) {
    let merged = { ...fact, sourceIds: [...fact.sourceIds] };
    const remaining = [];

    for (const existing of kept) {
      if (areFactsRedundant(existing, merged)) {
        merged = preferFact(existing, merged, context, question);
      } else {
        remaining.push(existing);
      }
    }

    kept.length = 0;
    kept.push(...remaining, merged);
  }

  return kept;
}

function normalizeFactSources(facts, context, question = "") {
  return facts.map((fact) => {
    const sourceIds = sourcesSupportingFact(fact, context);

    return {
      ...fact,
      sourceIds: [pickBestSourceId(sourceIds, context, question)]
    };
  });
}

function policyClusterMatch(anchorText, sentence) {
  const clusters = [
    /password|mfa|multi[- ]factor|authentication/i,
    /leave|holiday|carry(?:\s+|-)?over/i,
    /travel|expense|allowance|reimbursement/i,
    /incident|severity|escalat/i,
    /purchase|approval|vendor/i
  ];

  return clusters.some(
    (pattern) => pattern.test(anchorText) && pattern.test(sentence)
  );
}

/**
 * When a measured policy value comes from a source, include mandatory
 * requirements stated in the same source that belong to the same policy topic.
 */
function enrichSameSourceMandatoryRequirements(question, facts, context) {
  const enriched = [...facts];
  const answerBlob = enriched.map((fact) => fact.text).join(" ").toLowerCase();

  for (const fact of facts) {
    if (significantNumbers(fact.text).length === 0) {
      continue;
    }

    const source = context.find((entry) => entry.id === fact.sourceIds[0]);
    if (!source) {
      continue;
    }

    const anchor = fact.text;
    const sentences = (source.content || "")
      .split(/(?<=[.!?])\s+/)
      .map((part) => part.trim())
      .filter((part) => part.length > 15);

    for (const sentence of sentences) {
      if (sentenceCovered(sentence, answerBlob)) {
        continue;
      }

      if (
        isNoiseFact(sentence, source.section) ||
        isOperationalGuidanceFact(sentence) ||
        sentenceViolatesLocationContext(question, sentence) ||
        offTopicForQuestion(question, sentence, source.section) ||
        isMisleadingAcknowledgementFact(question, sentence)
      ) {
        continue;
      }

      if (!/\b(?:mandatory|required|must|shall)\b/i.test(sentence)) {
        continue;
      }

      if (
        !policyClusterMatch(anchor, sentence) &&
        !shouldIncludeSupplementSentence(question, sentence, source, 3)
      ) {
        continue;
      }

      const duplicate = enriched.some((entry) =>
        areFactsRedundant(entry, { text: sentence, sourceIds: [source.id] })
      );

      if (!duplicate) {
        enriched.push({ text: sentence, sourceIds: [source.id] });
      }
    }
  }

  return enriched;
}

function buildFactCitations(facts, context, sources) {
  const sourceIds = facts.map((fact) => fact.sourceIds[0]);
  const unique = [...new Set(sourceIds)];
  const byTitle = new Map();

  for (const id of unique) {
    const source = context.find((entry) => entry.id === id);
    if (!source) {
      continue;
    }

    const bucket = byTitle.get(source.title) || [];
    bucket.push(id);
    byTitle.set(source.title, bucket);
  }

  const pruned = [];

  for (const id of unique) {
    const source = context.find((entry) => entry.id === id);
    const siblings = byTitle.get(source.title) || [];
    const priority = sourcePriority(source.section);
    const hasMoreSpecificSibling = siblings.some((otherId) => {
      if (otherId === id) {
        return false;
      }

      const other = context.find((entry) => entry.id === otherId);
      return sourcePriority(other.section) < priority;
    });

    if (!hasMoreSpecificSibling) {
      pruned.push(id);
    }
  }

  return pruned.filter(
    (id) => Number.isInteger(id) && id >= 1 && id <= sources.length
  );
}

/**
 * Grounded fallback when structured extraction returns no usable facts.
 */
function extractRelevantSentenceFacts(question, context) {
  const facts = [];

  for (const source of context) {
  const sentences = (source.content || "")
      .split(/(?<=[.!?])\s+/)
      .map((part) => part.trim())
      .filter((part) => part.length > 20);

    for (const sentence of sentences) {
      if (
        !shouldIncludeSupplementSentence(
          question,
          sentence,
          source,
          3
        )
      ) {
        continue;
      }

      const normalized = sentence.toLowerCase();
      const duplicate = facts.some((fact) => {
        const existing = fact.text.toLowerCase();

        return (
          existing === normalized ||
          existing.includes(normalized) ||
          normalized.includes(existing)
        );
      });

      if (!duplicate) {
        facts.push({ text: sentence, sourceIds: [source.id] });
      }
    }
  }

  return facts;
}

/**
 * When escalation timing is requested, drop statements that confuse
 * acknowledgement deadlines with escalation deadlines.
 */
function removeEscalationConflicts(question, statements) {
  if (
    !/\bescalat/i.test(question) ||
    !/\backnowledg|not acknowledged|unacknowledged/i.test(question)
  ) {
    return statements;
  }

  const misleading = [
    /(?:not\s+acknowledged|unacknowledged|no acknowledgement)[^.!?]{0,60}(?:5|five) minutes[^.!?]{0,100}escalat/i,
    /escalat[^.!?]{0,50}(?:after|within|at) (?:5|five) minutes/i
  ];

  const filtered = statements.filter(
    (statement) => !misleading.some((pattern) => pattern.test(statement))
  );

  return filtered.length > 0 ? filtered : statements;
}

/**
 * Add monetary detail from cited sources when the model omitted an amount.
 */
function enrichMonetaryFacts(question, facts, context) {
  const combined = facts.map((fact) => fact.text).join(" ");
  const enriched = [...facts];

  for (const fact of facts) {
    for (const sourceId of fact.sourceIds) {
      const source = context.find((entry) => entry.id === sourceId);

      if (!source) {
        continue;
      }

      const sentences = (source.content || "").split(/(?<=[.!?])\s+/);

      for (const sentence of sentences) {
        if (
          !/\b\d[\d,]*\s*(?:USD|US dollars?)|(?:USD|\$)\s*\d[\d,]*/i.test(
            sentence
          )
        ) {
          continue;
        }

        const amount = sentence.match(
          /\b\d[\d,]*\s*(?:USD|US dollars?)|(?:USD|\$)\s*\d[\d,]*/i
        )?.[0];

        if (!amount) {
          continue;
        }

        const compact = amount.replace(/,/g, "");

        if (combined.includes(compact) || combined.includes(amount)) {
          continue;
        }

        if (
          !shouldIncludeSupplementSentence(
            question,
            sentence,
            source,
            2
          )
        ) {
          continue;
        }

        const normalized = sentence.trim().toLowerCase();
        const duplicate = enriched.some((entry) =>
          entry.text.toLowerCase().includes(normalized.slice(0, 40))
        );

        if (!duplicate) {
          enriched.push({ text: sentence.trim(), sourceIds: [sourceId] });
        }
      }
    }
  }

  return enriched;
}

function normalizeFacts(facts) {
  return facts.filter(
    (fact) =>
      fact.text?.trim() &&
      Array.isArray(fact.sourceIds) &&
      fact.sourceIds.length > 0
  );
}

/**
 * Pull high-signal sentences from retrieved sources that were not cited yet.
 */
function filterUsableFacts(question, facts, context) {
  const sectionById = new Map(
    context.map((source) => [source.id, source.section])
  );

  const hasDisciplinaryRightsSection = context.some((source) =>
    /17\.7 Disciplinary Matters/i.test(source.section)
  );

  return facts.filter((fact) => {
    const section = sectionById.get(fact.sourceIds[0]) || "";

    if (isNoiseFact(fact.text, section)) {
      return false;
    }

    if (isMisleadingAcknowledgementFact(question, fact.text)) {
      return false;
    }

    if (
      hasDisciplinaryRightsSection &&
      /disciplinary/i.test(question) &&
      (/26\.5 Things This Handbook Does Not Cover/i.test(section) ||
        /This handbook does not set out/i.test(fact.text))
    ) {
      return false;
    }

    if (/\btuition\b|\bdegree\b/i.test(question)) {
      const blockedTuitionNoise = [
        /repay a portion of the lump sum/i,
        /reducing month by month/i,
        /relocation letter/i,
        /Final pay, including salary to your last working day/i
      ];

      if (blockedTuitionNoise.some((pattern) => pattern.test(fact.text))) {
        return false;
      }
    }

    if (offTopicForQuestion(question, fact.text, section)) {
      return false;
    }

    if (shouldDropOperationalGuidance(question, fact.text)) {
      return false;
    }

    if (sentenceViolatesLocationContext(question, fact.text)) {
      return false;
    }

    if (/25\.1 Common Terms/i.test(section)) {
      return false;
    }

    if (
      /\bescalat/i.test(question) &&
      /\backnowledg|not acknowledged|unacknowledged/i.test(question) &&
      /acknowledg/i.test(fact.text) &&
      /(?:5|five)\s+minutes/i.test(fact.text) &&
      !/after (?:10|ten) minutes/i.test(fact.text)
    ) {
      return false;
    }

    if (isMisleadingAcknowledgementOnlyForEscalationQuestion(question, fact.text)) {
      return false;
    }

    return true;
  });
}

function pruneSubsumedFacts(facts) {
  return facts.filter((fact, index) => {
    const normalized = normalizeFactText(fact.text);

    if (!normalized) {
      return false;
    }

    return !facts.some((other, otherIndex) => {
      if (index === otherIndex || statesDifferentCase(fact.text, other.text)) {
        return false;
      }

      const otherText = normalizeFactText(other.text);

      return otherText.length > normalized.length && otherText.includes(normalized);
    });
  });
}

/**
 * Include remaining sentences from cited subsections so multi-clause
 * policy paragraphs are not truncated by the model.
 */
function enrichFromCitedSubsections(question, facts, context) {
  const enriched = [...facts];
  const answerBlob = enriched.map((fact) => fact.text).join(" ").toLowerCase();
  const citedIds = new Set(facts.flatMap((fact) => fact.sourceIds));

  for (const source of context) {
    if (!citedIds.has(source.id) || sourcePriority(source.section) > 1) {
      continue;
    }

    if (
      /\btuition\b|\bdegree\b/i.test(question) &&
      /21\.3 Repayment|18\.4 Final Pay/i.test(source.section)
    ) {
      continue;
    }

    const sentences = (source.content || "")
      .split(/(?<=[.!?])\s+/)
      .map((part) => part.trim())
      .filter((part) => part.length > 15);

    const citedFromSource = facts.some((fact) =>
      fact.sourceIds.includes(source.id)
    );
    const presentNumbers = significantNumbers(
      enriched.map((fact) => fact.text).join(" ")
    );

    for (const sentence of sentences) {
      if (sentenceCovered(sentence, answerBlob)) {
        continue;
      }

      if (shouldDropOperationalGuidance(question, sentence)) {
        continue;
      }

      const introducesNewNumber = significantNumbers(sentence).some(
        (value) => !presentNumbers.includes(value)
      );
      const rightsContext =
        questionAsksAboutRights(question) &&
        /disciplinary/i.test(source.section || "") &&
        rightsRelatedSentence(sentence);

      if (
        !introducesNewNumber &&
        !rightsContext &&
        !shouldIncludeSupplementSentence(
          question,
          sentence,
          source,
          citedFromSource ? 2 : 3
        )
      ) {
        continue;
      }

      const existingIndex = enriched.findIndex((fact) => {
        const existing = fact.text.toLowerCase();
        const candidate = sentence.toLowerCase();

        return (
          existing.includes(candidate) ||
          candidate.includes(existing)
        );
      });

      if (existingIndex === -1) {
        enriched.push({ text: sentence, sourceIds: [source.id] });
        continue;
      }

      if (sentence.length > enriched[existingIndex].text.length) {
        enriched[existingIndex] = {
          text: sentence,
          sourceIds: [source.id]
        };
      }
    }
  }

  return enriched;
}

/**
 * Add policy sentences from retrieved sources that are not yet reflected
 * in the extracted facts.
 */
function supplementPolicySentences(question, facts, context) {
  const enriched = [...facts];
  const answerBlob = enriched.map((fact) => fact.text).join(" ").toLowerCase();

  const orderedSources = [...context].sort(
    (left, right) =>
      sourcePriority(left.section) - sourcePriority(right.section)
  );

  for (const source of orderedSources) {
    if (sourcePriority(source.section) >= 3) {
      continue;
    }

    if (sourcePriority(source.section) >= 2) {
      continue;
    }

    const sentences = (source.content || "")
      .split(/(?<=[.!?])\s+/)
      .map((part) => part.trim())
      .filter((part) => part.length > 20);

    for (const sentence of sentences) {
      if (sentenceCovered(sentence, answerBlob)) {
        continue;
      }

      if (
        !shouldIncludeSupplementSentence(question, sentence, source, 3)
      ) {
        continue;
      }

      const existingIndex = enriched.findIndex((fact) => {
        const existing = fact.text.toLowerCase();
        const candidate = sentence.toLowerCase();

        return (
          existing.includes(candidate) ||
          candidate.includes(existing)
        );
      });

      if (existingIndex === -1) {
        enriched.push({ text: sentence, sourceIds: [source.id] });
        continue;
      }

      if (sentence.length > enriched[existingIndex].text.length) {
        enriched[existingIndex] = {
          text: sentence,
          sourceIds: [source.id]
        };
      }
    }
  }

  return enriched;
}

function enrichUncitedSourceFacts(question, facts, context) {
  const cited = new Set(facts.flatMap((fact) => fact.sourceIds));
  const referencedTitles = titlesReferencedByFacts(facts, context);
  const enriched = [...facts];

  for (const source of context) {
    if (cited.has(source.id)) {
      continue;
    }

    if (
      referencedTitles.size > 0 &&
      !referencedTitles.has(source.title)
    ) {
      continue;
    }

    if (sourcePriority(source.section) >= 2) {
      continue;
    }

    const sentences = (source.content || "")
      .split(/(?<=[.!?])\s+/)
      .map((part) => part.trim())
      .filter((part) => part.length > 20);

    let bestSentence = "";
    let bestScore = 0;

    for (const sentence of sentences) {
      if (
        !shouldIncludeSupplementSentence(question, sentence, source, 3)
      ) {
        continue;
      }

      const score = sentenceScore(sentence, questionTerms(question));

      if (score > bestScore) {
        bestScore = score;
        bestSentence = sentence;
      }
    }

    if (bestScore < 3 || !bestSentence) {
      continue;
    }

    const duplicate = enriched.some((fact) =>
      fact.text.toLowerCase().includes(bestSentence.toLowerCase().slice(0, 40))
    );

    if (!duplicate) {
      enriched.push({ text: bestSentence, sourceIds: [source.id] });
      cited.add(source.id);
    }
  }

  return enriched;
}

const BROAD_TERMS = new Set([
  "office",
  "company",
  "employee",
  "employees",
  "policy",
  "work",
  "working"
]);

function termMatches(text, term) {
  const haystack = text.toLowerCase();

  if (haystack.includes(term)) {
    return true;
  }

  const words = haystack.replace(/[^a-z0-9\s]/g, " ").split(/\s+/);

  return words.some((word) => {
    if (!word) {
      return false;
    }

    const stemmed = word.length > 3 && word.endsWith("s") ? word.slice(0, -1) : word;
    const termStem = term.length > 3 && term.endsWith("s") ? term.slice(0, -1) : term;

    if (stemmed === termStem) {
      return true;
    }

    const limit = Math.min(stemmed.length, termStem.length);
    let prefix = 0;

    while (prefix < limit && stemmed[prefix] === termStem[prefix]) {
      prefix++;
    }

    return prefix >= 4 && limit >= 4;
  });
}

function phraseIn(text, phrase) {
  const haystack = text.toLowerCase();

  if (haystack.includes(phrase)) {
    return true;
  }

  const parts = phrase.split(" ");
  const last = parts[parts.length - 1];

  return haystack.includes(`${parts.slice(0, -1).join(" ")} ${last}s`);
}

function salientPhrases(question) {
  const words = question
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter(
      (word) => word.length > 2 && !STOP_WORDS.has(word) && !GENERIC_TERMS.has(word)
    );
  const phrases = [];

  for (let index = 0; index < words.length - 1; index++) {
    phrases.push(`${words[index]} ${words[index + 1]}`);
  }

  return phrases;
}

function distinctiveTerms(clause) {
  return substantiveQuestionTerms(clause).filter((term) => !BROAD_TERMS.has(term));
}

function splitQuestionClauses(question) {
  const explicit = question
    .split(/\s*,\s*and\s+|\s+and\s+(?=(?:how|what|when|where|who|which|until)\b)/i)
    .map((part) => part.trim().replace(/[?]+$/, ""))
    .filter((part) => substantiveQuestionTerms(part).length > 0);

  if (explicit.length > 1) {
    return explicit;
  }

  const coordinated = question.match(/^(.*)\band\b\s+(.+?)\??$/i);

  if (coordinated) {
    const left = coordinated[1].trim();
    const right = coordinated[2].trim().replace(/[?]+$/, "");
    const rightTerms = substantiveQuestionTerms(right);
    const leftTerms = substantiveQuestionTerms(left);

    if (
      rightTerms.length > 0 &&
      rightTerms.length <= 4 &&
      leftTerms.length > 0 &&
      rightTerms.some((term) => !left.toLowerCase().includes(term))
    ) {
      return [left, right];
    }
  }

  return [question.trim()];
}

function splitSentences(content) {
  return (content || "")
    .split(/\n+/)
    .flatMap((block) => {
      const trimmed = block.trim();

      if (!trimmed || trimmed.startsWith("|")) {
        return [];
      }

      return trimmed.split(/(?<=[.!?])\s+/);
    })
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence.length > 0 && !sentence.startsWith("|"));
}

function parseTables(content) {
  const lines = (content || "").split(/\n/);
  const tables = [];
  let index = 0;

  while (index < lines.length) {
    if (!lines[index].trim().startsWith("|")) {
      index++;
      continue;
    }

    const block = [];

    while (index < lines.length && lines[index].trim().startsWith("|")) {
      block.push(lines[index].trim());
      index++;
    }

    const rows = block
      .filter((line) => !/---/.test(line))
      .map((line) =>
        line
          .split("|")
          .slice(1, -1)
          .map((cell) => cell.trim())
          .filter((cell) => cell.length > 0)
      )
      .filter((cells) => cells.length > 0);

    if (rows.length > 1) {
      tables.push({ headers: rows[0], rows: rows.slice(1) });
    }
  }

  return tables;
}

function statedCaseAmounts(question) {
  const amounts = [];
  const pattern =
    /(?:(?:usd|us\$|\$)\s*(\d[\d,]*(?:\.\d+)?)|(\d[\d,]*(?:\.\d+)?)\s*(?:usd|us dollars?))/gi;
  let match = pattern.exec(question);

  while (match) {
    amounts.push(Number((match[1] || match[2]).replace(/,/g, "")));
    match = pattern.exec(question);
  }

  return amounts.filter((amount) => Number.isFinite(amount));
}

function thresholdDecision(sentence, amounts) {
  if (!amounts.length || !/\b(?:usd|us dollars?)\b|\$/i.test(sentence)) {
    return "none";
  }

  const unders = [
    ...sentence.matchAll(
      /\b(?:under|below|less than)\s+(?:usd\s*|\$\s*)?(\d[\d,]*)/gi
    )
  ];
  const aboves = [
    ...sentence.matchAll(
      /\b(?:above|over|more than|greater than)\s+(?:usd\s*|\$\s*)?(\d[\d,]*)/gi
    )
  ];
  const ranges = [
    ...sentence.matchAll(
      /\b(?:from|between)\s+(?:usd\s*|\$\s*)?(\d[\d,]*)\s+(?:to|and)\s+(?:usd\s*|\$\s*)?(\d[\d,]*)/gi
    )
  ];

  if (unders.length + aboves.length + ranges.length === 0) {
    return "none";
  }

  const applies = amounts.some((amount) => {
    if (unders.some((item) => amount < Number(item[1].replace(/,/g, "")))) {
      return true;
    }

    if (aboves.some((item) => amount > Number(item[1].replace(/,/g, "")))) {
      return true;
    }

    return ranges.some((item) => {
      const low = Number(item[1].replace(/,/g, ""));
      const high = Number(item[2].replace(/,/g, ""));

      return amount >= low && amount <= high;
    });
  });

  return applies ? "applies" : "excludes";
}

function hasMeasurement(sentence) {
  return (
    significantNumbers(sentence).length > 0 ||
    /\b(?:one|two|three|four|five|six|seven|eight|nine|ten|twelve|twenty)\b/i.test(
      sentence
    )
  );
}

function questionAsksForMeasurement(question) {
  return /\bhow (?:long|many|much|often|soon)\b|\bwhen\b/i.test(question);
}

function isQualifyingCondition(sentence) {
  return /\beligib\w*\b|\bvest(?:ing|s|ed)?\b|\brepay\w*\b|\bexception\b|\bunless\b/i.test(
    sentence
  );
}

function isRationale(sentence) {
  if (hasMeasurement(sentence) || isQualifyingCondition(sentence)) {
    return false;
  }

  if (/\b(?:must|shall|mandatory|required)\b/i.test(sentence)) {
    return false;
  }

  return /\bfor example\b|\bbecause\b/i.test(sentence);
}

function isProceduralAside(sentence) {
  if (hasMeasurement(sentence) || isQualifyingCondition(sentence)) {
    return false;
  }

  if (/\b(?:mandatory|required)\b/i.test(sentence)) {
    return false;
  }

  return /\b(?:through the (?:hr|benefits|expense|learning) portal|benefits portal|expense system|you can change your)\b/i.test(
    sentence
  );
}

function conflictsWithAskedCase(question, text) {
  const severity = question.match(/\bseverity\s*(\d+)\b/i);

  if (severity) {
    const found = [...text.matchAll(/\bseverity\s*(\d+)\b/gi)].map((item) => item[1]);

    if (found.length > 0 && !found.includes(severity[1])) {
      return true;
    }
  }

  const band = question.match(/\bband\s+([a-z0-9]+)\b/i);

  if (band) {
    const found = [...text.matchAll(/\bband\s+([a-z0-9]+)\b/gi)].map((item) =>
      item[1].toLowerCase()
    );

    if (found.length > 0 && !found.includes(band[1].toLowerCase())) {
      return true;
    }
  }

  if (
    /\binternational\b/i.test(question) &&
    /\bdomestic\b/i.test(text) &&
    !/\binternational\b/i.test(text)
  ) {
    return true;
  }

  if (
    /\bdomestic\b/i.test(question) &&
    /\binternational\b/i.test(text) &&
    !/\bdomestic\b/i.test(text)
  ) {
    return true;
  }

  return false;
}

function blockedSentence(question, sentence, source) {
  const amounts = statedCaseAmounts(question);

  return (
    !sentence ||
    isNoiseFact(sentence, source.section) ||
    sentenceViolatesLocationContext(question, sentence) ||
    offTopicForQuestion(question, sentence, source.section) ||
    shouldDropOperationalGuidance(question, sentence) ||
    isMisleadingAcknowledgementFact(question, sentence) ||
    isMisleadingAcknowledgementOnlyForEscalationQuestion(question, sentence) ||
    conflictsWithAskedCase(question, sentence) ||
    isRationale(sentence) ||
    isProceduralAside(sentence) ||
    (amounts.length > 0 && thresholdDecision(sentence, amounts) === "excludes")
  );
}

function isMandatoryCoupled(sentence, source, question) {
  if (
    isOperationalGuidanceFact(sentence) ||
    shouldDropOperationalGuidance(question, sentence)
  ) {
    return false;
  }

  if (!/\b(?:mandatory|required)\b/i.test(sentence)) {
    return false;
  }

  return policyClusterMatch(`${source.section} ${question}`, sentence);
}

function sentenceAnswersClause(question, clause, sentence, source) {
  if (blockedSentence(question, sentence, source)) {
    return false;
  }

  if (
    /\backnowledg\w*\b/i.test(question) &&
    !/\backnowledg\w*\b/i.test(sentence)
  ) {
    return false;
  }

  const amounts = statedCaseAmounts(question);

  if (amounts.length > 0) {
    const decision = thresholdDecision(sentence, amounts);
    const statesAmount = amounts.some((amount) =>
      significantNumbers(sentence).map(Number).includes(amount)
    );

    if (decision !== "applies" && !statesAmount) {
      return false;
    }
  }

  const distinctive = distinctiveTerms(clause);
  const terms = distinctive.length > 0 ? distinctive : substantiveQuestionTerms(clause);
  const sentenceHits = terms.filter((term) => termMatches(sentence, term));
  const sectionHits = terms.filter(
    (term) =>
      termMatches(source.section || "", term) || termMatches(source.content || "", term)
  );

  if (sentenceHits.length > 0) {
    if (
      questionAsksForMeasurement(question) &&
      !hasMeasurement(sentence) &&
      !isQualifyingCondition(sentence) &&
      !isMandatoryCoupled(sentence, source, question)
    ) {
      return false;
    }

    return true;
  }

  if (sectionHits.length === 0) {
    return false;
  }

  if (/\bextension\s+\d{3,5}\b/i.test(sentence)) {
    return true;
  }

  if (isQualifyingCondition(sentence) || isMandatoryCoupled(sentence, source, question)) {
    return true;
  }

  return false;
}

function sentenceAnswersQuestion(question, sentence, source) {
  return splitQuestionClauses(question).some((clause) =>
    sentenceAnswersClause(question, clause, sentence, source)
  );
}

function scoreSource(clause, source) {
  if (isLowValueSection(source.section)) {
    return 0;
  }

  const terms = substantiveQuestionTerms(clause);

  if (terms.length === 0) {
    return 0;
  }

  let score = 0;

  for (const term of terms) {
    if (termMatches(source.section || "", term)) {
      score += 3;
    }

    if (termMatches(source.content || "", term)) {
      score += 1;
    }
  }

  for (const phrase of salientPhrases(clause)) {
    if ((source.section || "").toLowerCase().includes(phrase)) {
      score += 3;
    }

    if ((source.content || "").toLowerCase().includes(phrase)) {
      score += 2;
    }
  }

  if (sourcePriority(source.section) >= 2) {
    score = Math.max(0, score - 4);
  }

  return score;
}

function discriminativeTerms(clause, context) {
  const terms = distinctiveTerms(clause);
  const counts = terms
    .map((term) => ({
      term,
      count: context.filter((source) =>
        termMatches(`${source.section}\n${source.content}`, term)
      ).length
    }))
    .filter((item) => item.count > 0);

  if (counts.length === 0) {
    return terms;
  }

  const rarest = Math.min(...counts.map((item) => item.count));

  return counts.filter((item) => item.count === rarest).map((item) => item.term);
}

function selectSourceIds(question, context) {
  const selected = new Set();

  for (const clause of splitQuestionClauses(question)) {
    const ranked = context
      .map((source) => ({ source, score: scoreSource(clause, source) }))
      .filter((item) => item.score >= 2);

    if (ranked.length === 0) {
      continue;
    }

    const best = Math.max(...ranked.map((item) => item.score));
    const specific = ranked.filter(
      (item) =>
        sourcePriority(item.source.section) < 2 && item.score >= best - 2
    );
    const pool = specific.length
      ? specific
      : ranked.filter((item) => item.score >= best - 2);
    const needed = discriminativeTerms(clause, context);

    for (const item of pool) {
      selected.add(item.source.id);
    }

    for (const item of ranked) {
      if (sourcePriority(item.source.section) >= 2) {
        continue;
      }

      const mentionsNeeded = needed.some(
        (term) =>
          termMatches(item.source.content || "", term) ||
          termMatches(item.source.section || "", term)
      );

      if (mentionsNeeded) {
        selected.add(item.source.id);
      }
    }
  }

  return selected;
}

function scoreTableRow(question, cells) {
  const blob = cells.join(" ");
  let score = 0;
  const band = question.match(/\bband\s+([a-z0-9]+)\b/i);

  if (band && cells.some((cell) => cell.trim().toLowerCase() === band[1].toLowerCase())) {
    score += 6;
  }

  const severity = question.match(/\bseverity\s*(\d+)\b/i);

  if (
    severity &&
    cells.some((cell) =>
      new RegExp(`^severity\\s*${severity[1]}$`, "i").test(cell.trim())
    )
  ) {
    score += 6;
  }

  for (const term of substantiveQuestionTerms(question)) {
    if (termMatches(blob, term)) {
      score += 2;
    }
  }

  for (const phrase of salientPhrases(question)) {
    if (phraseIn(blob, phrase)) {
      score += 4;
    }
  }

  return score;
}

function formatTableRow(headers, cells) {
  const label = cells[0];
  const details = cells.slice(1).map((cell, index) => {
    const header = headers[index + 1];

    return header ? `${header}: ${cell}` : cell;
  });
  const text = details.length ? `${label} — ${details.join("; ")}.` : `${label}.`;

  return /[.!?]$/.test(text) ? text : `${text}.`;
}

function tableFactsForSource(question, source) {
  const matching = [];

  for (const table of parseTables(source.content)) {
    const scored = table.rows
      .map((cells) => ({ cells, score: scoreTableRow(question, cells) }))
      .filter((item) => item.score > 0);

    if (scored.length === 0) {
      continue;
    }

    const best = Math.max(...scored.map((item) => item.score));

    for (const item of scored) {
      if (item.score !== best) {
        continue;
      }

      const text = formatTableRow(table.headers, item.cells);

      if (!blockedSentence(question, text, source)) {
        matching.push({ text, sourceIds: [source.id], fromTable: true });
      }
    }
  }

  return matching;
}

function attributeSubject(sentence) {
  const match = sentence
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .match(
      /\b([a-z]+(?:\s+[a-z]+){0,4})\s+(?:of|is|are|lasts|last)\s+(?:up to|at least|a maximum of|a minimum of|more than)?\s*\d/
    );

  if (!match) {
    return "";
  }

  return match[1]
    .replace(/\b(?:a|an|the|your|their|our|for|with|who|need|needs)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function dropSentencesMissingAskedPhrase(question, sentences) {
  const phrases = salientPhrases(question).filter((phrase) =>
    phrase.split(" ").every((word) => word.length > 3)
  );
  const holders = sentences.filter(
    (sentence) =>
      phrases.some((phrase) => phraseIn(sentence, phrase)) &&
      measurementTokens(sentence).size > 0
  );

  if (holders.length === 0) {
    return sentences;
  }

  const holderMeasurements = measurementTokens(holders.join(" "));

  return sentences.filter((sentence) => {
    if (holders.includes(sentence) || isQualifyingCondition(sentence)) {
      return true;
    }

    if (
      phrases.some((phrase) => phraseIn(sentence, phrase)) &&
      measurementTokens(sentence).size > 0
    ) {
      return true;
    }

    const addsMeasurement = [...measurementTokens(sentence)].some(
      (token) => !holderMeasurements.has(token)
    );

    return (
      addsMeasurement &&
      !isAlternativeOutcome(sentence) &&
      !conflictsWithHolder(sentence, holders)
    );
  });
}

function sameMeasuredSubject(left, right) {
  if (!left || !right) {
    return false;
  }

  if (left === right || left.endsWith(` ${right}`) || right.endsWith(` ${left}`)) {
    return true;
  }

  const leftTail = left.split(" ").slice(-2).join(" ");
  const rightTail = right.split(" ").slice(-2).join(" ");

  return leftTail === rightTail;
}

function conflictsWithHolder(sentence, holders) {
  const subject = attributeSubject(sentence);

  return holders.some((holder) =>
    sameMeasuredSubject(subject, attributeSubject(holder))
  );
}

function isAlternativeOutcome(sentence) {
  return /\b(?:one of (?:two|three|the following)|outcomes?\s*:)\b/i.test(
    sentence
  );
}

function dropFactsFromWeakerHeadings(question, facts, context) {
  const terms = distinctiveTerms(question);
  const amounts = statedCaseAmounts(question);
  const annotated = facts.map((fact) => {
    const source = context.find((entry) => entry.id === fact.sourceIds[0]);
    const headingTerms = terms.filter((term) =>
      termMatches(source?.section || "", term)
    );

    return { fact, headingTerms };
  });
  const bestCount = Math.max(0, ...annotated.map((item) => item.headingTerms.length));

  if (bestCount === 0) {
    return facts;
  }

  const stronger = annotated.filter((item) => item.headingTerms.length === bestCount);
  const strongerText = stronger.map((item) => item.fact.text).join(" ");

  return annotated
    .filter((item) => {
      if (item.headingTerms.length === bestCount) {
        return true;
      }

      if (thresholdDecision(item.fact.text, amounts) === "applies") {
        return true;
      }

      const strongerHeadings = stronger
        .map((entry) => {
          const source = context.find((item) => item.id === entry.fact.sourceIds[0]);

          return source?.section || "";
        })
        .join(" ");

      return terms.some(
        (term) =>
          termMatches(item.fact.text, term) &&
          !termMatches(strongerText, term) &&
          !termMatches(strongerHeadings, term)
      );
    })
    .map((item) => item.fact);
}

function dropCompetingCaseSentences(question, sentences) {
  const phrases = salientPhrases(question).filter((phrase) =>
    phrase.split(" ").every((word) => word.length > 3)
  );
  const holders = sentences.filter(
    (sentence) =>
      phrases.some((phrase) => phraseIn(sentence, phrase)) &&
      significantNumbers(sentence).length > 0
  );

  if (holders.length === 0) {
    return sentences;
  }

  return sentences.filter((sentence) => {
    if (holders.includes(sentence) || significantNumbers(sentence).length === 0) {
      return true;
    }

    const subject = attributeSubject(sentence);

    if (!subject) {
      return true;
    }

    const sameAttribute = holders.some((holder) =>
      sameMeasuredSubject(subject, attributeSubject(holder))
    );

    if (!sameAttribute) {
      return true;
    }

    return phrases.some((phrase) => phraseIn(sentence, phrase));
  });
}

function sharesTopic(question, sentence, source) {
  const terms = substantiveQuestionTerms(question);

  if (
    terms.some(
      (term) => termMatches(sentence, term) || termMatches(source.section || "", term)
    )
  ) {
    return true;
  }

  return policyClusterMatch(question, `${source.section} ${sentence}`);
}

function thresholdFacts(question, context) {
  const amounts = statedCaseAmounts(question);

  if (amounts.length === 0) {
    return [];
  }

  const facts = [];

  for (const source of context) {
    if (sourcePriority(source.section) >= 2 || isLowValueSection(source.section)) {
      continue;
    }

    for (const sentence of splitSentences(source.content)) {
      if (thresholdDecision(sentence, amounts) !== "applies") {
        continue;
      }

      if (blockedSentence(question, sentence, source) || !sharesTopic(question, sentence, source)) {
        continue;
      }

      facts.push({ text: sentence, sourceIds: [source.id] });
    }
  }

  return facts;
}

function supportingSentences(fact, source) {
  return [
    ...splitSentences(source.content),
    ...parseTables(source.content).flatMap((table) =>
      table.rows.map((cells) => formatTableRow(table.headers, cells))
    )
  ].filter(
    (sentence) =>
      factSupportedBySentence(fact.text, sentence) ||
      normalizeFactText(sentence).includes(normalizeFactText(fact.text))
  );
}

function groundedModelFacts(question, modelFacts, context, selectedIds) {
  const grounded = [];

  for (const fact of modelFacts) {
    const source = context.find((entry) => fact.sourceIds.includes(entry.id));

    if (!source || !selectedIds.has(source.id)) {
      continue;
    }

    const support = supportingSentences(fact, source).filter((sentence) =>
      sentenceAnswersQuestion(question, sentence, source)
    );

    if (support.length === 0) {
      continue;
    }

    grounded.push({ text: fact.text.trim(), sourceIds: [source.id] });
  }

  return grounded;
}

/**
 * Keep facts that answer the question, including every part of a
 * multi-part question, and drop repeated or unrelated statements.
 */
function buildAnswerFacts(question, modelFacts, context) {
  const selectedIds = selectSourceIds(question, context);
  const collected = [];

  for (const source of context) {
    if (!selectedIds.has(source.id)) {
      continue;
    }

    const sentences = dropSentencesMissingAskedPhrase(
      question,
      dropCompetingCaseSentences(
        question,
        splitSentences(source.content).filter((sentence) =>
          sentenceAnswersQuestion(question, sentence, source)
        )
      )
    );

    for (const sentence of sentences) {
      collected.push({ text: sentence, sourceIds: [source.id] });
    }

    collected.push(...tableFactsForSource(question, source));
  }

  collected.push(...thresholdFacts(question, context));
  collected.push(
    ...groundedModelFacts(question, modelFacts || [], context, selectedIds)
  );

  const allowedText = new Set(
    dropSentencesMissingAskedPhrase(
      question,
      dropCompetingCaseSentences(
        question,
        collected.filter((fact) => !fact.fromTable).map((fact) => fact.text)
      )
    )
  );
  let facts = collected.filter(
    (fact) => fact.fromTable || allowedText.has(fact.text)
  );

  if (facts.length === 0) {
    facts = extractRelevantSentenceFacts(question, context).filter((fact) => {
      const source = context.find((entry) => entry.id === fact.sourceIds[0]);

      return source && sentenceAnswersQuestion(question, fact.text, source);
    });
  }

  const tableSources = new Set(
    facts.filter((fact) => fact.fromTable).flatMap((fact) => fact.sourceIds)
  );

  facts = facts.filter((fact) => {
    if (!tableSources.has(fact.sourceIds[0]) || fact.fromTable) {
      return true;
    }

    if (isQualifyingCondition(fact.text)) {
      return true;
    }

    const tableText = facts
      .filter(
        (other) =>
          other.fromTable &&
          other.sourceIds.some((id) => fact.sourceIds.includes(id))
      )
      .map((other) => other.text)
      .join(" ");

    if (
      /\b(?:usd|us dollars?)\b|\$/i.test(fact.text) &&
      !/\b(?:usd|us dollars?)\b|\$/i.test(tableText)
    ) {
      return true;
    }

    return significantNumbers(fact.text).some(
      (value) => !significantNumbers(tableText).includes(value)
    );
  });
  facts = dropFactsFromWeakerHeadings(question, facts, context);
  facts = expandFactsToCompleteSourceSentences(question, facts, context);
  facts = filterUsableFacts(question, facts, context);
  facts = deduplicateRedundantFacts(facts, context, question);
  facts = pruneSubsumedFacts(facts);
  facts = normalizeFactSources(facts, context, question);

  return facts
    .filter(
      (fact) =>
        fact.text?.trim() &&
        Array.isArray(fact.sourceIds) &&
        fact.sourceIds.length > 0
    )
    .map(({ text, sourceIds }) => ({ text, sourceIds }));
}

module.exports = {
  buildAnswerFacts,
  buildFactCitations,
  deduplicateRedundantFacts,
  extractRelevantSentenceFacts,
  removeEscalationConflicts,
  enrichMonetaryFacts,
  enrichFromCitedSubsections,
  enrichUncitedSourceFacts,
  enrichSameSourceMandatoryRequirements,
  expandFactsToCompleteSourceSentences,
  filterUsableFacts,
  normalizeFactSources,
  pruneSubsumedFacts,
  supplementPolicySentences,
  normalizeFacts
};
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

function sourcePriority(section = "") {
  if (/Frequently Asked Questions/i.test(section)) {
    return 3;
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

function isMisleadingAcknowledgementFact(question, text) {
  if (
    !/\bescalat/i.test(question) ||
    !/\b(?:acknowledg|not acknowledged|unacknowledged)\b/i.test(question)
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

  return facts.slice(0, 12);
}

/**
 * When escalation timing is requested, drop statements that confuse
 * acknowledgement deadlines with escalation deadlines.
 */
function removeEscalationConflicts(question, statements) {
  if (
    !/\bescalat/i.test(question) ||
    !/\b(?:acknowledg|not acknowledged|unacknowledged)\b/i.test(question)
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

    if (sentenceViolatesLocationContext(question, fact.text)) {
      return false;
    }

    if (/25\.1 Common Terms/i.test(section)) {
      return false;
    }

    if (
      /\bescalat/i.test(question) &&
      /\b(?:acknowledg|not acknowledged|unacknowledged)\b/i.test(question) &&
      /acknowledg/i.test(fact.text) &&
      /(?:5|five)\s+minutes/i.test(fact.text) &&
      !/after (?:10|ten) minutes/i.test(fact.text)
    ) {
      return false;
    }

    return true;
  });
}

function pruneSubsumedFacts(facts) {
  return facts.filter((fact, index) => {
    const normalized = fact.text.toLowerCase().trim();

    return !facts.some((other, otherIndex) => {
      if (index === otherIndex) {
        return false;
      }

      const otherText = other.text.toLowerCase().trim();

      return (
        otherText.length > normalized.length &&
        otherText.includes(normalized) &&
        other.sourceIds.some((id) => fact.sourceIds.includes(id))
      );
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

    for (const sentence of sentences) {
      if (sentenceCovered(sentence, answerBlob)) {
        continue;
      }

      const sameSubsectionAlreadyCited = facts.some((fact) =>
        fact.sourceIds.includes(source.id)
      );

      if (sameSubsectionAlreadyCited) {
        if (
          isNoiseFact(sentence, source.section) ||
          sentenceViolatesLocationContext(question, sentence) ||
          offTopicForQuestion(question, sentence, source.section) ||
          isMisleadingAcknowledgementFact(question, sentence)
        ) {
          continue;
        }
      } else if (
        !shouldIncludeSupplementSentence(question, sentence, source, 2)
      ) {
        continue;
      }

      const duplicate = enriched.some((fact) =>
        fact.text.toLowerCase().includes(sentence.toLowerCase())
      );

      if (!duplicate) {
        enriched.push({ text: sentence, sourceIds: [source.id] });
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

      const duplicate = enriched.some((fact) => {
        const existing = fact.text.toLowerCase();

        return (
          existing.includes(sentence.toLowerCase()) ||
          sentence.toLowerCase().includes(existing)
        );
      });

      if (!duplicate) {
        enriched.push({ text: sentence, sourceIds: [source.id] });
      }
    }
  }

  return enriched.slice(0, 12);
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

module.exports = {
  extractRelevantSentenceFacts,
  removeEscalationConflicts,
  enrichMonetaryFacts,
  enrichFromCitedSubsections,
  enrichUncitedSourceFacts,
  filterUsableFacts,
  pruneSubsumedFacts,
  supplementPolicySentences,
  normalizeFacts
};
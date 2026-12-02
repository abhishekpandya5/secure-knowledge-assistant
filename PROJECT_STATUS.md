# Secure Knowledge Assistant project status

Last reviewed December 2, 2026. This snapshot covers the working tree, including uncommitted changes. The official brief, *Assessment _ C2 Level.docx*, specifies an individual submission due **December 10, 2026**. The supplied *test_questions_all.md* defines 35 answer-and-citation questions, nine refusals, six direct security checks, extra source-list and audit checks, and a chunking comparison. These references were supplied separately from the repository.

All 12 supplied sample Markdown files match the copies in [the repository corpus](data/documents/) byte for byte. The answer key is a validation reference. Ingestion reads only the sample documents under that directory.

## 1. Current architecture and stack

- **Runtime and API.** The project uses Node.js and CommonJS, Express 5 for HTTP, dotenv for configuration, and Zod 4 for input and structured model responses. [The API entry point](src/api/app.js) exposes `GET /health` and `POST /ask`. The default port is 3000. [The root script](index.js) is an Ollama demo.
- **Ingestion and storage.** Markdown documents carry metadata for document ID, team, version, status, and date. Ingestion produces line-numbered sections, then chunking and embedding produce a local JSON vector store. The checked-in artifacts contain 12 document versions, 268 sections, and 323 chunks. [Ingestion](src/ingestion/ingest.js) · [Vector store](src/retrieval/vector-store.js)
- **Retrieval.** Backend access control limits visible records to current documents in the caller's scope before ranking. Hybrid search combines cosine similarity and lexical matches. Reranking weights semantic similarity at 60% and keyword coverage at 40%. The agent requests five results. [Retriever](src/retrieval/retriever.js) · [Reranker](src/retrieval/reranker.js) · [Access control](src/retrieval/access-control.js)
- **Agent and MCP.** LangGraph runs retrieval, evidence assessment, and answer generation. Retrieval uses the MCP SDK over stdio. The three MCP tools are `search_knowledge`, `list_sources`, and `get_document_section`. Answers can cite several retrieved sections by title, heading, and line range. Unsupported questions can return the exact refusal `I don't know.` [Graph](src/agent/graph.js) · [MCP server](src/mcp/server.js)
- **Authentication and audit.** Bearer-key middleware maps the request to `hr`, `finance`, or `all`. HR and Finance can see their own current documents and shared documents. The `all` role can see shared documents only. The ask route appends timestamp, team, tool, question, and outcome to a local JSON-lines audit log. [Authentication](src/api/middleware/auth.middleware.js) · [Audit logger](src/utils/logger.js)

## 2. Completed assignment requirements

| Requirement | Verification |
| --- | --- |
| Ingest and index the Markdown corpus with version, access, and line metadata | Checked-in artifacts inspected. The saved full evaluation exercised the index. A fresh index rebuild was outside this review. |
| Retrieve authorized, current evidence with hybrid search and reranking | Latest full evaluation found the expected section in the top five for 35/35 answerable cases. The reranker regression test passed. |
| Expose the three MCP tools | Tool registration, scoped listing, and a denied cross-team section lookup passed over an in-memory MCP transport. The saved graph evaluation exercised stdio search. Direct MCP API-key enforcement and a Claude client walkthrough remain pending. |
| Provide an authenticated question-answering route | Bearer-key middleware verified directly with synthetic credentials. The authenticated route has audit writes for valid requests, invalid question payloads, and graph errors. HTTP integration and full audit coverage remain pending. |
| Return grounded answers, citations, and refusals | The saved full run passed 9/9 refusals and the handbook disciplinary-rights case. Answer quality is still below the agreed target under stricter scoring. |
| Run a repeatable functional evaluation | The evaluator supports all 45 cases or a list of case IDs and writes JSON reports. |

## 3. Pending assignment requirements

| Official requirement or validation item | Remaining work |
| --- | --- |
| Rewrite an unsupported query once and retry retrieval | Fix the unreachable retry branch and add actual query rewriting. Verify that the retry changes the query once, preserves the authenticated team, and returns the standard refusal if evidence is still insufficient. |
| Serve Claude over MCP with API-key-derived identity | The standalone stdio server uses a trusted launch environment team. Implement a direct MCP integration that authenticates the caller's key before binding the team. Keep team selection out of tool arguments. Demonstrate it from Claude. |
| Log every call | Add audit coverage to all three MCP tools and HTTP authentication rejects. Verify one entry per assignment call with time, team, tool, query, and outcome, without raw keys or restricted document text. |
| Verify direct security behavior | Run the answer key's six Part E checks on the deployed API and applicable MCP tools. Verify generic responses for restricted versus missing lookups and check that the two paths behave comparably. Complete the extra Part F checks for logging and direct transport. |
| Measure retrieval and answer accuracy | Fix known completeness and timing errors. Align the scorer with the full answer key, including material qualifiers and citations from every required section for multi-source questions. Run a fresh full evaluation and write a handoff report with retrieval, answer, refusal, and direct security results. |
| Docker and submission assets | Add the Docker runtime and Compose configuration, verify a clean start with Docker Compose, and produce the repository README and graph diagram. Record the required 4–5 minute walkthrough after verification. |

The earlier working target is at least **32/35** correct answers with matching citations, at least **8/9** refusals, and a passing disciplinary-rights case. The stricter saved result is **31/35**, **9/9**, and a pass. The official brief requests an evaluation report and gives no numerical pass threshold. The answer key also proposes a chapter-versus-subsection comparison on questions 15–35. Schedule that experiment after the mandatory implementation and delivery work.

## 4. Recent code changes and purpose

- `answer.js` now takes structured answer text and source IDs from the model, validates the IDs, and renders citations from retrieved metadata. It normalizes unsupported or malformed responses to the standard refusal.
- `assess.js` restores a separate evidence gate. The revised gate improved refusals from 2/9 to 9/9 compared with the answer-only experiment. `evidence.js` removes recognizable model-directed paragraphs before either model call.
- `reranker.js` includes document titles and headings in lexical scoring. The associated regression test covers a facilities note ranked against a semantically similar policy.
- `evaluate.js` accepts correct carryover wording, scores answer text separately from citations, supports multiple citations and focused runs, and rejects the observed contradictory escalation timing. The new answer tests cover citation handling, refusals, and skipping generation after a negative assessment.

## 5. Latest evaluation results

The latest **full** run is [evidence-final.json](evaluation/results/evidence-final.json), completed December 2, 2026 at 11:52 AM IST. It has 45 cases and approximately 32 minutes of summed case time. The original report predates the stricter escalation check.

| Check | Earlier full run | Latest full run as saved | Latest full responses with stricter scoring |
| --- | ---: | ---: | ---: |
| Answer and citation both correct | 22/35 | 32/35 | **31/35** |
| Answer correct | 27/35 | 32/35 | **31/35** |
| Citation correct | 25/35 | 35/35 | 35/35 |
| Expected section in top five | 35/35 | 35/35 | 35/35 |
| Refusals | 8/9 | **9/9** | 9/9 |
| Handbook disciplinary rights | Fail | **Pass** | Pass |

The earlier comparison is [run.json](evaluation/results/run.json). The newest report by timestamp, [evidence-details.json](evaluation/results/evidence-details.json), is a seven-case prompt trial with 2/2 refusals and a disciplinary-rights pass. Its four selected answer-and-citation cases failed. The trial prompt was reverted. A separate Qwen3 answer-model trial was also reverted. The latest full responses were rescored offline for the escalation correction. A fresh full run with the tightened evaluator remains pending. The current regex score measures selected facts and section names. The final report should review answer-key qualifiers and multi-section coverage before treating that score as full rubric compliance.

## 6. Security test results

| Check | Result and evidence |
| --- | --- |
| Bearer key to team mapping | **Passed at middleware level.** Synthetic credentials mapped to all three roles. Missing, invalid, and wrong-scheme credentials returned 401. A request-body team value did not override the credential-derived team. |
| Team and version isolation | **Passed at function level.** All three roles were checked against shared, restricted, and superseded records. Source listing stayed within scope. Inaccessible and nonexistent section IDs returned the same result. |
| Official Part F source counts and current leave policy | **Passed at function and saved-evaluation levels.** Shared-only, Finance, and HR source listings returned exactly 5, 8, and 8 current documents respectively. HR listing included only Leave Policy v2. Saved question 1 returned 24 days. The test key called `general` corresponds to the repository's shared-only `all` role. |
| MCP authorization | **Passed in memory.** A Finance client could discover all three tools, list only Finance and shared sources, and was denied an HR section. The stdio smoke test closed with MCP error `-32000` in this review environment. |
| Restricted and unsupported questions | **Passed in the saved full graph evaluation.** All nine refusals passed, including restricted salary bands, shared-only leave access, and unavailable disciplinary stages. The handbook rights case remained answerable. |
| Malformed model output and citation handling | **Passed with mocks.** The answer tests cover invalid or out-of-range source IDs, unsupported answers, and a negative evidence assessment. They do not measure live-model robustness. |
| Prompt injection and audit | **Controls reviewed in code.** Backend ACLs run before model access, and model inputs have filtering and untrusted-evidence instructions. A dedicated live prompt-injection and HTTP/audit test suite was not verified. |

The direct Part E results remain open. Cross-team search, response/timing parity for section lookup, identity claims through deployed transports, and document-instruction handling have no recorded direct test pass. Missing and incorrect credentials passed at the middleware level. Deployed endpoint behavior and revoked-credential handling still need verification.

## 7. Known bugs and limitations

- **Answer completeness.** Case 7 names the department head but omits required vendor quotes. Case 16 gives the stipend amount but omits the separate internet reimbursement expected by the rubric. Case 27 identifies the Singapore meal voucher but omits its $200 monthly amount.
- **Contradictory escalation timing.** Case 35 cited the expected section but mixed the five-minute acknowledgement target with the ten-minute escalation trigger. The evaluator now flags that answer. The generation issue still needs a fix.
- **Retrieval retry and rewrite.** The assessor increments `retryCount` on the first rejection. With the usual initial value of zero, the graph immediately sees one and its `< 1` retry branch does not run. The assessor returns the existing query, so adjusting the counter alone would repeat the same search.
- **Citation validation scope.** Valid source IDs establish provenance to retrieved chunks. They do not establish that each claim follows from its cited source. Citation scoring accepts a matching section among the emitted citations.
- **Test and runtime setup.** `npm test` is still a placeholder. Answer and reranker tests passed when invoked directly under Node.js 24.18.0. The standalone MCP smoke test still needs diagnosis.
- **Storage and latency.** Retrieval scans a JSON-backed corpus and the answer path uses a separate model call for assessment. The local audit log records raw questions and is excluded from Git. MCP calls and early HTTP authentication denials currently have no audit entry.

## 8. Current LLM and embedding configuration

| Purpose | Configuration |
| --- | --- |
| Evidence assessment | Ollama `qwen3:4b` by default. Override with `OLLAMA_ASSESS_MODEL`. Temperature 0, thinking disabled, structured Boolean assessment. [Configuration](src/agent/nodes/assess.js) |
| Answer generation | Ollama `qwen2.5:3b`, temperature 0, structured answer text and source IDs. [Configuration](src/agent/nodes/answer.js) |
| Document and query embeddings | Ollama `nomic-embed-text` through `/api/embeddings`. Checked-in vectors use 768 dimensions. [Configuration](src/retrieval/embed.js) |

All three calls use the local Ollama endpoint at `http://localhost:11434`.

## 9. Recommended next steps

1. Close the required runtime gaps first. Add API-key-backed identity for direct MCP clients, complete audit coverage, and implement a one-time query rewrite with a bounded retry.
2. Package the API, Ollama dependencies, and required corpus or build steps for Docker Compose. Verify startup from a clean checkout, then verify `POST /ask` and a Claude MCP session.
3. Fix cases 7, 16, 27, and 35. Check the direct Part E security cases and Part F extras in the packaged environment. Run the focused answer/refusal checks, then rerun the full evaluation and write the report.
4. Finish the README, graph diagram, and 4–5 minute recording for the December 10 submission. Run the chunking comparison if time remains after the required deliverables.
5. Refresh this file after each major implementation change, including verification evidence, remaining gaps, model settings, and Git status. Review new milestone reports for credentials and restricted content before staging them.

## 10. Modified files and Git commit status

At review time, `master` was one commit ahead of the local `origin/master` tracking ref. Local HEAD was `c6e466f` (Fix disciplinary stages refusal and preserve handbook rights). The tracking ref was `ffd0a75`.

| Git state | Paths |
| --- | --- |
| Staged additions | `PROJECT_STATUS.md`, `evaluation/evaluate.js`, `evaluation/results/baseline-current.json`, `evaluation/results/run.json`, `evaluation/results/evidence-final.json` |
| Staged cleanup | Updated `.gitignore`. Removed `logs/audit.log` from the index while preserving the local file. |
| Existing unstaged application edits | `src/agent/nodes/answer.js`, `src/agent/nodes/assess.js`, `src/retrieval/reranker.js` |
| Existing untracked source and tests | `src/agent/evidence.js`, `tests/answer.test.js`, `tests/reranker.test.js` |
| Ignored local files | The audit log, local environment and credential files, dependencies, and six intermediate JSON reports. `final-evaluation.json` can be tracked when produced. |

The review found no credential-pattern or configured-secret matches in the three retained reports, and no out-of-scope citations or verbatim restricted passages. The failed baseline disciplinary refusal used shared handbook text. The retained reports still contain sample policy facts in authorized test cases. Prior Git commits still contain versions of the audit log.

Application code, tests, local reports, and the local audit log were preserved. Commit and push are pending user approval.

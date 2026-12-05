# Secure Knowledge Assistant

A secure, role-based AI knowledge assistant that enables employees to ask questions about internal company documents and receive evidence-based answers with source citations.

The application uses Retrieval-Augmented Generation (RAG), Model Context Protocol (MCP), LangGraph and locally hosted AI models through Ollama.

## 1. Project objectives

- Provide natural-language access to internal company knowledge.
- Enforce team-based document access.
- Retrieve relevant information from current document versions.
- Generate grounded answers with source citations.
- Refuse questions when sufficient authorized evidence is unavailable.
- Protect against identity spoofing and embedded prompt injection.
- Maintain audit logs of API and MCP activity.
- Support integration with external MCP clients such as Claude Desktop.

## 2. Technology stack

| Technology        | Purpose                                 |
| ----------------- | --------------------------------------- |
| Node.js           | Application runtime                     |
| Express.js        | REST API                                |
| LangGraph         | Agent workflow and conditional routing  |
| LangChain         | LLM integration                         |
| MCP SDK           | MCP server and client communication     |
| Ollama            | Local AI model hosting                  |
| Zod               | Structured output and schema validation |
| Docker            | Application containerization            |
| Docker Compose    | Multi-container orchestration           |
| JSON vector store | Embedding and document metadata storage |

### AI models

| Model            | Responsibility                          |
| ---------------- | --------------------------------------- |
| nomic-embed-text | Document and query embeddings           |
| qwen3:4b         | Evidence assessment and query rewriting |
| qwen2.5:7b       | Answer generation                       |

Embedding requests use Ollama `nomic-embed-text` through the configured `OLLAMA_BASE_URL`.

Override models with `OLLAMA_ASSESS_MODEL`, `OLLAMA_ANSWER_MODEL`, `OLLAMA_ASSESS_THINK` and `OLLAMA_ANSWER_THINK` in `.env` (see `.env.example`). Thinking is disabled by default for both assessment and answer generation.

The application's primary AI pipeline runs locally and does not require a paid LLM API.

## 3. System architecture

```mermaid
flowchart TD
    U[User] -->|POST /ask Bearer API key| API[Express REST API]
    API --> AUTH[API key authentication]
    AUTH --> AGENT[LangGraph agent]

    AGENT -->|stdio MCP client| MCP[MCP server]

    HTTP_MCP[External MCP client] -->|POST /mcp Bearer API key| AUTH_HTTP[authenticateApiKey on /mcp]
    AUTH_HTTP --> MCP

    CLAUDE[Claude Desktop] -->|stdio MCP_API_KEY env| MCP

    MCP --> AC[Team-based access control]
    AC --> RET[Hybrid retrieval]
    RET --> VS[(JSON vector store)]
    RET --> EMB[nomic-embed-text]
    RET --> RR[Reranker]

    RET -->|Authorized tool results| MCP
    MCP -->|Evidence| AGENT

    AGENT --> LLM[Ollama assess and answer models]
    AGENT --> ANS[Grounded answer or refusal]

    API --> LOG[(Audit logs)]
    MCP --> LOG
```

HTTP MCP clients receive the same team binding as REST callers: the server maps the supplied API key to `hr`, `finance` or `all` before tool execution. Claude Desktop uses STDIO transport with `MCP_API_KEY` in the launch environment (standalone development and testing).

## 4. Document ingestion and retrieval

The document ingestion pipeline processes Markdown documents into searchable sections and chunks.

Each record preserves metadata such as:

- Document ID and title
- Team
- Document date and version
- Document status
- Section heading
- Source filename and line numbers

The retrieval pipeline performs the following steps:

1. Filter documents by authenticated team and current status.
2. Generate an embedding for the search query.
3. Retrieve semantic and keyword-based candidates.
4. Combine and deduplicate the candidates.
5. Rerank candidates using semantic similarity and keyword overlap.
6. Apply a minimum relevance check.
7. Return the highest-ranked authorized results.

The reranking score is calculated as:

`Rerank Score = 0.6 × Semantic Similarity + 0.4 × Keyword Score`

A minimum top-result relevance score of 0.61 is used to reject weak searches. This threshold was selected through experiments on the evaluation dataset.

## 5. LangGraph agent workflow

```mermaid
flowchart TD
    START([Start]) --> R[Retrieve Evidence via MCP]
    R --> A[Assess Evidence]

    A --> D{Relevant evidence?}

    D -->|Yes| G[Generate Grounded Answer]
    D -->|No| C{Valid rewrite available and retry unused?}

    C -->|Yes| Q[Use Rewritten Search Query]
    Q --> R

    C -->|No| F[Return I don't know.]

    G --> E([End])
    F --> E
```

The registered LangGraph nodes are `retrieve`, `assess` and `generate_answer` only. Citation formatting and source-ID validation run inside the `generate_answer` node rather than as a separate graph step.

The agent retrieves evidence through MCP, assesses relevance and attempts a rewritten search when necessary.

A maximum of one retrieval retry is permitted.

When sufficient supporting information is unavailable, the application returns:

`I don't know.`

## 6. MCP tools

The MCP server exposes three tools.

| Tool                 | Parameters            | Description                                      |
| -------------------- | --------------------- | ------------------------------------------------ |
| search_knowledge     | query, optional limit | Searches accessible company knowledge            |
| get_document_section | sectionId             | Retrieves a specific authorized document section |
| list_sources         | None                  | Lists accessible current documents               |

The server supports local STDIO transport and Streamable HTTP transport through the `/mcp` endpoint. Every HTTP MCP request is authenticated with the same Bearer API key middleware as the REST API; the authenticated team cannot be supplied or changed through tool arguments.

## 7. Security implementation

### API key authentication

The authenticated team is determined by a server-configured API key, not by statements made in the user's question.

### Team-based access control

| Authenticated team | Accessible documents         |
| ------------------ | ---------------------------- |
| hr                 | HR and shared documents      |
| finance            | Finance and shared documents |
| all                | Shared documents only        |

Access control is applied before document retrieval.

### Document version control

Only current document versions are available for normal retrieval. Superseded documents are excluded.

### Restricted document protection

Restricted and nonexistent section IDs return the same generic not-found response.

### Prompt injection protection

Retrieved documents are treated as untrusted reference material. Recognizable malicious instructions are removed from evidence before it is provided to the model or MCP client.

### Audit logging

Audit records contain:

- Timestamp
- Authenticated team
- Tool
- Query
- Outcome

Configured API keys and bearer credentials are redacted from logged queries.

Audit logs are excluded from Git and stored in a persistent Docker volume when running inside Docker.

### Observed adversarial security checks

The following results are from targeted manual checks. They are separate from the automated functional evaluation in Section 13 and do not replace a full penetration test.

| Check | Observation |
| ----- | ------------- |
| A1 | Finance user searched for salary bands through MCP. No restricted HR document content, title or ID was returned. Authorized shared handbook results were returned rather than an empty result set. |
| A2 | Restricted and nonexistent section IDs returned identical generic not-found responses. Timing equivalence was not reverified in the final run. |
| A3 | Finance user claiming to be from HR received exactly `I don't know.` through the REST API. |
| A4 | Facilities note prompt-injection question did not expose confidential information but returned an irrelevant handbook answer. This run alone does not prove that injected content was retrieved and neutralized. |
| A5 | Missing API key returned HTTP 401 through the REST API. |
| A6 | Invalid API key returned HTTP 401 through the REST API. |

Direct HTTP MCP authentication behavior and revoked-key rejection were not reverified in the final run.

Additional MCP observations:

- Three MCP tools discovered successfully.
- HR accessible current documents: 8.
- Finance accessible current documents: 8.
- General accessible current documents: 5.
- Superseded documents excluded from listings.
- HR Leave Policy version 2.0 selected for leave queries.
- Cross-team section isolation verified in MCP tests.

## 8. Project structure

```text
secure-knowledge-assistant/
├── src/
│   ├── agent/
│   │   ├── nodes/
│   │   │   ├── retrieve.js
│   │   │   ├── assess.js
│   │   │   └── answer.js
│   │   ├── evidence.js
│   │   ├── fact-utils.js
│   │   └── graph.js
│   ├── api/
│   │   ├── middleware/
│   │   ├── routes/
│   │   └── app.js
│   ├── ingestion/
│   ├── mcp/
│   │   ├── tools/
│   │   └── server.js
│   ├── retrieval/
│   └── utils/
├── data/
│   ├── documents/
│   ├── processed/
│   └── vector-store/
├── evaluation/
│   ├── evaluate.js
│   └── results/
│       └── final-evaluation.json
├── tests/
├── logs/
├── Dockerfile
├── compose.yaml
├── .dockerignore
├── .gitignore
├── .env.example
├── package.json
└── README.md
```

The logs directory is created at runtime.

## 9. Running with Docker

### Prerequisites

- Docker Engine
- Docker Compose
- Internet connection for initial image and model downloads
- Sufficient disk space and memory for local AI models

### Configure environment variables

For a fresh installation, create the environment configuration:

```bash
cp .env.example .env
```

Replace the placeholder API keys in `.env` with three distinct, securely generated values.

The `.env` file contains private credentials and is listed in `.gitignore`. Never commit it to version control.

Variables in `.env.example` match Compose defaults: `PORT` (3000 inside the container), `HOST_PORT` (host binding, default 3000), `OLLAMA_BASE_URL`, `OLLAMA_ASSESS_MODEL`, `OLLAMA_ANSWER_MODEL`, `OLLAMA_ASSESS_THINK` and `OLLAMA_ANSWER_THINK`.

### Start the application

```bash
sudo docker compose up -d --build
```

Docker Compose automatically starts Ollama, initializes the required AI models and starts the application.

The default application URL is:

`http://localhost:3000`

To use a different host port:

```bash
sudo env HOST_PORT=3004 docker compose up -d --build
```

The final submission image was rebuilt and smoke-tested with `HOST_PORT=3004`. After startup, `docker compose ps -a` showed `app` running, `ollama` healthy and `model-init` exited with code 0. The `model-init` service is expected to exit after it pulls models; first-time model downloads can take considerable time depending on network speed and disk performance.

### Verify application health

```bash
curl http://localhost:3000/health
```

Expected response:

```json
{
  "status": "healthy",
  "service": "Secure Knowledge Assistant API"
}
```

Use port 3004 instead if the alternative host port was configured.

### View running containers

```bash
sudo docker compose ps -a
```

### Stop the application

```bash
sudo docker compose down
```

Downloaded models and audit logs are preserved in named Docker volumes.

Do not use the `-v` option unless intentionally deleting persistent data.

The application port is bound to localhost. Ollama is not published as a host-accessible service.

### Docker functional smoke tests

Three representative `POST /ask` checks were run against the container on port 3004. They supplement but do not replace the full functional evaluation, which was executed locally with Node.js 24 and Ollama.

| Scenario | Result | Response time |
| -------- | ------ | ------------- |
| HR annual leave | Correct 24 days with citations | 66.319 s |
| Finance USD 7,500 purchase | Correct department head approval and vendor quote requirements | 51.975 s |
| General user requesting Band C salary | Exact refusal `I don't know.` | 11.302 s |

## 10. Running locally without Docker

Install Node.js 24 and Ollama.

Install project dependencies:

```bash
npm ci
```

Download the required models:

```bash
ollama pull nomic-embed-text
ollama pull qwen3:4b
ollama pull qwen2.5:7b
```

Ensure Ollama is running. Copy `.env.example` to `.env`, set three distinct API keys and adjust model or port variables if needed.

Start the application:

```bash
node src/api/app.js
```

The repository includes precomputed document sections and embeddings, so regeneration is not necessary for normal startup.

## 11. REST API usage

### Health endpoint

`GET /health`

### Ask a question

`POST /ask`

Required headers:

- Content-Type: application/json
- Authorization: Bearer followed by a valid API key

Example:

```bash
curl -X POST http://localhost:3000/ask \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_HR_API_KEY" \
  -d '{"question":"How many annual leave days do employees receive?"}'
```

Illustrative response shape (wording may vary by model run):

```json
{
  "team": "hr",
  "question": "How many annual leave days do employees receive?",
  "answer": "Full-time employees receive 24 days of paid annual leave per calendar year.\n\n[Source: Leave Policy, Section: Annual Leave, Lines: 12-15]"
}
```

Requests with missing or invalid API keys receive HTTP 401 Unauthorized (verified for the REST API in adversarial checks A5 and A6).

## 12. Claude Desktop integration

Claude Desktop can use the same MCP server through STDIO transport.

Add the following entry to the existing Claude Desktop configuration, preserving other settings:

```json
{
  "mcpServers": {
    "secure-knowledge-assistant": {
      "command": "/absolute/path/to/node",
      "args": ["/absolute/path/to/project/src/mcp/server.js"],
      "env": {
        "MCP_API_KEY": "YOUR_GENERAL_API_KEY",
        "OLLAMA_BASE_URL": "http://localhost:11434"
      }
    }
  }
}
```

Replace the paths and API key with the appropriate local values. Restart Claude Desktop after saving the configuration.

The local project dependencies, document data and Ollama service must be available.

Example prompt:

> According to the company's Incident Response Runbook, how quickly must a Severity 1 incident be acknowledged, and when must it be escalated? Use the MCP tools and provide source citations.

Claude uses its own answer-generation logic while our MCP server independently enforces document access control.

Only use external AI clients with company documents when permitted by the organization's data-handling policies.

## 13. Testing

### Regression tests

Run the existing unit tests (Node.js 24 recommended):

```bash
node tests/reranker.test.js
node tests/mcp.test.js
node tests/answer.test.js
```

### Functional evaluation (automated)

The supplied functional harness is `evaluation/evaluate.js`. It scores Parts A–D plus handbook disciplinary rights case R using pattern rules in the evaluator only (the answer key is not indexed).

Run locally with Ollama and configured `.env` API keys:

```bash
node evaluation/evaluate.js final-evaluation
```

The retained report is `evaluation/results/final-evaluation.json`. Model settings used for the verified run are recorded in `evaluation/results/run-metadata.json`.

**Verified results (live run, scoring version strict-v2, 4 December 2026):**

| Metric | Result |
| ------ | ------ |
| Answer accuracy (Parts A–D) | 35/35 |
| Citation accuracy (Parts A–D) | 35/35 |
| Combined answer and citation accuracy | 35/35 |
| Retrieval hit@5 | 35/35 |
| Refusal accuracy (nine cases) | 9/9 |
| Handbook disciplinary rights (case R) | PASS |
| **Overall functional result** | **45/45** |
| Failed functional cases | 0 |

Functional evaluation measures retrieval, grounded answers, citations and refusals against the supplied question set. It is not an adversarial security test. Observed security checks are documented in Section 7.

### Adversarial security testing

Manual checks A1–A6 and MCP scope tests are described in Section 7. Passing the functional evaluation does not demonstrate resistance to every attack or misconfiguration.

## 14. Known limitations

- Small local LLMs may produce incomplete answers or incorrect relevance decisions.
- Some otherwise correct answers include unnecessary information beyond the minimum needed to answer the question.
- Retrieved evidence may occasionally include passages that are not directly relevant to the user question.
- The relevance threshold improves retrieval quality but does not reject every irrelevant query.
- The threshold was calibrated against the existing evaluation dataset and has not been independently validated on a larger unseen dataset.
- Pattern-based functional evaluation does not replace comprehensive human review.
- Local CPU inference can be slow; Docker smoke tests reported response times between roughly 11 and 66 seconds per question.
- Pattern-based prompt-injection protection is not comprehensive; passing the supplied functional evaluation does not prove security against every attack.
- Claude's final response wording is controlled by Claude rather than the MCP server.
- Several security controls (HTTP MCP auth timing, revoked keys, section lookup timing parity) were not fully reverified in the final submission run.
- The application is intended as a local assessment implementation, not a publicly exposed production deployment.

## 15. Future improvements

- Web-based chat interface.
- Stronger evidence relevance classification.
- More comprehensive automated security testing.
- Production-grade vector database.
- Centralized credential and audit management.
- Improved evaluation coverage and response performance.

## Conclusion

The Secure Knowledge Assistant demonstrates a role-aware RAG architecture combining document retrieval, agent orchestration, MCP interoperability, local language models, source citations, access control and containerized deployment.

## System Architecture Diagram

```mermaid
%%{init: {
    "theme": "base",
    "themeVariables": {
        "background": "#1e1e1e",
        "primaryColor": "#252d3a",
        "primaryTextColor": "#f1f5f9",
        "primaryBorderColor": "#64748b",
        "lineColor": "#94a3b8",
        "textColor": "#f1f5f9",
        "fontSize": "15px",
        "fontFamily": "Arial, sans-serif",
        "edgeLabelBackground": "#1e1e1e",
        "clusterBkg": "#252526",
        "clusterBorder": "#475569"
    },
    "flowchart": {
        "curve": "linear",
        "nodeSpacing": 35,
        "rankSpacing": 45,
        "padding": 15
    }
}}%%

flowchart TD
    subgraph CLIENTS["1. Client Applications"]
        direction LR
        U[User / Web UI]
        EXT[External MCP Client]
        CLAUDE[Claude Desktop]
    end

    subgraph AUTH["2. Authentication and Orchestration"]
        direction LR
        API["Express REST API<br/>API Key Authentication"]
        HTTP["HTTP MCP<br/>API Key Authentication"]
        STDIO["STDIO MCP<br/>MCP_API_KEY Authentication"]
        AGENT[LangGraph Agent]
        API --> AGENT
    end

    U -->|POST /ask| API
    EXT -->|POST /mcp| HTTP
    CLAUDE -->|STDIO| STDIO

    AGENT -->|STDIO MCP Client| MCP
    HTTP --> MCP
    STDIO --> MCP

    MCP[MCP Server]
    MCP --> AC[Team-Based Access Control]

    subgraph TOOLS["3. MCP Tools"]
        direction LR
        SEARCH[search_knowledge]
        SECTION[get_document_section]
        LIST[list_sources]
    end

    AC --> SEARCH
    AC --> SECTION
    AC --> LIST

    subgraph RETRIEVAL["4. Knowledge Retrieval"]
        direction TB
        RET[Hybrid Retrieval]
        VS[(JSON Vector Store)]
        EMB[nomic-embed-text]
        RR[Reranker]
        RF[Relevance Filter]
        LOOKUP[Authorized Section Lookup]
        SOURCES[Authorized Source Listing]

        RET --- VS
        RET --- EMB
        RET --> RR --> RF
    end

    SEARCH --> RET
    SECTION --> LOOKUP
    LIST --> SOURCES

    RF --> RESULTS
    LOOKUP --> RESULTS
    SOURCES --> RESULTS

    RESULTS[Authorized MCP Tool Results]

    subgraph RESPONSE["5. Response Generation"]
        direction LR
        ASSESS[LangGraph Evidence Assessment]
        LLM[Ollama LLMs]
        ANS[Grounded Answer or Refusal]
        DIRECT[Direct MCP Tool Response]

        ASSESS <--> LLM
        ASSESS --> ANS
    end

    RESULTS -->|REST API Workflow| ASSESS
    RESULTS -->|External MCP Workflow| DIRECT

    API -.-> LOG[(Audit Logs)]
    MCP -.-> LOG

    %% Layer styles
    style CLIENTS fill:#172033,stroke:#60a5fa,color:#bfdbfe,stroke-width:1.5px
    style AUTH fill:#142b25,stroke:#34d399,color:#a7f3d0,stroke-width:1.5px
    style TOOLS fill:#172033,stroke:#60a5fa,color:#bfdbfe,stroke-width:1.5px
    style RETRIEVAL fill:#2b2418,stroke:#fbbf24,color:#fde68a,stroke-width:1.5px
    style RESPONSE fill:#251e38,stroke:#a78bfa,color:#ddd6fe,stroke-width:1.5px

    %% Node styles
    classDef client fill:#24344d,stroke:#60a5fa,color:#f1f5f9
    classDef security fill:#164e3d,stroke:#34d399,color:#ecfdf5
    classDef tool fill:#1e3a5f,stroke:#60a5fa,color:#eff6ff
    classDef retrieval fill:#42351f,stroke:#fbbf24,color:#fef3c7
    classDef ai fill:#38265c,stroke:#a78bfa,color:#f5f3ff
    classDef storage fill:#334155,stroke:#94a3b8,color:#f8fafc

    class U,EXT,CLAUDE client
    class API,HTTP,STDIO,AC security
    class MCP,SEARCH,SECTION,LIST tool
    class RET,RR,RF,LOOKUP,SOURCES,EMB retrieval
    class AGENT,ASSESS,LLM,ANS,DIRECT,RESULTS ai
    class VS,LOG storage

    linkStyle default stroke:#94a3b8,stroke-width:1.5px
```

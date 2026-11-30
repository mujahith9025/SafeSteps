# SafeSteps Multi-Agent Clinical Architecture

## 1. Overview & Architectural Philosophy

SafeSteps utilizes a modular, multi-agent architecture designed for clinical guidance, symptom triage, laboratory interpretation, and medication safety. The design prioritizes **patient safety, clinical determinism, and patient confidentiality (Caldicott Principles 1 & 2)** above all else.

### Non-Negotiable Safety Invariants
1. **Safety Filters Remain Outside the Agent Boundary:** The emergency pre-filter (`checkEmergency`) and output guardrail (`checkOutput`) are situated strictly in `src/safety/` and wrap around all agent execution. Agents have no access to bypass, modify, or disable these filters.
2. **Deterministic Emergency Interception:** Any query containing emergency red flags immediately triggers an emergency redirect before any agent, tool, or LLM is invoked.
3. **No Diagnoses or Prescription Dosing:** All agent outputs are checked by the post-filter guardrail. Prescriptive dosing or diagnostic statements are intercepted and replaced with safe clinical signposting.
4. **Zero-Content Telemetry (Caldicott Compliance):** The `agent_runs` telemetry table records execution metrics (duration, tool calls count, outcome, confidence, error category) and **NEVER** stores patient queries, prompt templates, or clinical outputs.

---

## 2. Architecture & Data Flow

The following Mermaid diagram illustrates the execution flow of a conversation turn in SafeSteps:

```mermaid
flowchart TD
    subgraph ClientLayer["Client & Transport"]
        A["Patient Chat Request\n(POST /api/chat)"]
        RL["Rate Limit Check\n(15 req/min per IP)"]
        VAL["Zod Payload Validation\n(1-1000 chars, max 20 msgs)"]
    end

    subgraph SafetyPreFilterLayer["Safety Pre-Filter (OUTSIDE AGENTS)"]
        EM["checkEmergency(latestUserMessage)\n(src/safety/emergency.ts)"]
        EM_YES{"Emergency\nRed Flag?"}
        EM_RESP["Emergency Response\n(Call 112 / 999 Immediately)"]
    end

    subgraph AgentOrchestratorLayer["Multi-Agent Orchestrator (src/agents/orchestrator.ts)"]
        ROUTER["Router Agent\n(Intent & Language Triage)"]
        
        subgraph SpecializedAgents["Clinical Agent Suite (src/agents/)"]
            TRIAGE["Triage Agent\n(Symptom urgency & self-care)"]
            REPORT["Report Agent\n(Lab reference ranges & biomarkers)"]
            MED["Medication Agent\n(Adherence & BNF 85 checks)"]
            SUM["Summary Agent\n(Visit briefing & PDF compilation)"]
            TRENDS["Trends Agent\n(Longitudinal vitals analysis)"]
        end

        subgraph ToolRegistryLayer["Tool Registry (src/agents/toolRegistry.ts)"]
            TR["ToolRegistry.execute()\nInput validation + Timeouts + Allowlists"]
            T1["retrieve_guidelines (RAG)"]
            T2["lookup_reference_range (Labs)"]
            T3["get_profile_context (Profile)"]
            T4["save_message (DB)"]
            T5["check_drug_interaction (BNF)"]
            T6["get_trends (Vitals)"]
        end
        
        MODEL["Dual-Engine Inference\n(Groq Primary ~300ms / Gemini Fallback)"]
        PARSE["Strict Zod Schema Parsing\n(1 Retry on Invalid JSON)"]
    end

    subgraph SafetyPostFilterLayer["Safety Post-Filter (OUTSIDE AGENTS)"]
        GUARD["checkOutput(agentResult)\n(src/safety/guardrail.ts)"]
        SAFE_CHECK{"Safe?\n(No doses, diagnoses)"}
        RETRY_SAFE["Single Safety Retry\n(Safety rule prompt injection)"]
        FALLBACK["Safe Clinical Fallback\n(Signpost to GP / Pharmacist)"]
    end

    subgraph TelemetryAndOutput["Output & Caldicott Audit"]
        CITE["Verified Source Citation Binding\n(buildVerifiedSources - RAG only)"]
        AUDIT["logAgentRun(telemetry)\n(Zero message content stored)"]
        RESP["Final Validated JSON Response"]
    end

    %% Flow connections
    A --> RL
    RL --> VAL
    VAL --> EM
    EM --> EM_YES
    EM_YES -- "YES (100% Recall)" --> EM_RESP
    EM_RESP --> AUDIT
    EM_RESP --> RESP

    EM_YES -- "NO" --> ROUTER
    ROUTER --> TRIAGE
    ROUTER --> REPORT
    ROUTER --> MED
    ROUTER --> SUM
    ROUTER --> TRENDS

    TRIAGE --> TR
    REPORT --> TR
    MED --> TR
    SUM --> TR
    TRENDS --> TR

    TR --> T1
    TR --> T2
    TR --> T3
    TR --> T4
    TR --> T5
    TR --> T6

    T1 --> MODEL
    T2 --> MODEL
    T3 --> MODEL

    MODEL --> PARSE
    PARSE --> GUARD
    GUARD --> SAFE_CHECK
    SAFE_CHECK -- "YES" --> CITE
    SAFE_CHECK -- "NO" --> RETRY_SAFE
    RETRY_SAFE --> GUARD
    RETRY_SAFE -- "Still Unsafe" --> FALLBACK
    FALLBACK --> AUDIT
    CITE --> AUDIT
    AUDIT --> RESP
```

---

## 3. Core Modules & Responsibilities

### 3.1. Safety Pre-Filter (`src/safety/emergency.ts`)
- **Isolation:** Resides in `src/safety/` outside all agent abstractions.
- **Guarantee:** Evaluates every user input before any LLM inference or agent initialization.
- **Recall Target:** 100% sensitivity on acute red-flag symptoms (e.g. chest pressure, facial droop, severe dyspnea, anaphylaxis, suicidal ideation).
- **Action:** Halts pipeline immediately and returns emergency guidance with national hotlines (112, 999, 988).

### 3.2. Multi-Agent Orchestrator (`src/agents/orchestrator.ts`)
- Coordinates the execution turn between safety layers, retrieval, and agents.
- Normalizes minor JSON naming variations and repairs truncated JSON syntax (`tryRepairJson`).
- Implements `runConversationTurn(context)` as the single entrypoint for conversation processing.

### 3.3. Base Agent Engine (`src/agents/baseAgent.ts`)
- Provides `BaseAgent` class and `runBaseAgent` functional executor.
- Enforces strict execution constraints:
  - **Budget Limits:** Maximum 3 tool calls per run and step budget cap of 3 (`BudgetExceededError`).
  - **Schema Rigor:** Zod schema parsing with exactly **one retry** incorporating the specific parsing error.
  - **Auditable Timing:** Measures precise execution latency in milliseconds (`durationMs`).

### 3.4. Tool Registry (`src/agents/toolRegistry.ts`)
- Centralized catalog of typed tools available to agents.
- **Allowlist Verification:** Each tool explicitly lists authorized `AgentName` callers (`ToolPermissionError` thrown on unauthorized calls).
- **Execution Safeguards:** Enforces per-tool execution timeouts (`ToolTimeoutError`) and bidirectional Zod schema validation (input and output).
- **Registered Tools:**
  - `retrieve_guidelines`: Semantic vector search against verified clinical guidance (NHS, NICE, WHO).
  - `lookup_reference_range`: Deterministic reference range lookup across common biomarkers.
  - `get_profile_context`: Sanitizes and structures self-reported patient context with untrusted tags.
  - `save_message`: Non-blocking database turn persistence.
  - `check_drug_interaction`: BNF 85 pharmacokinetic/pharmacodynamic interaction alerts.
  - `get_trends`: Longitudinal vitals trend analysis.

### 3.5. Safety Post-Filter (`src/safety/guardrail.ts`)
- **Isolation:** Situated in `src/safety/` outside agent control.
- **Inviolability:** Evaluates every proposed output from any agent.
- **Enforcement:** Regex and heuristic scanning for:
  - Specific dosage recommendations (e.g., "Take 500mg paracetamol").
  - Definitive clinical diagnoses (e.g., "You have appendicitis").
  - Prescription suggestions or dangerous self-medication advice.
- **Remediation:** Triggers a single safety-focused retry prompt; if the output remains unsafe, returns deterministic safe signposting.

### 3.6. Caldicott-Compliant Telemetry (`src/agents/logger.ts` & `agent_runs`)
- Strictly adheres to Caldicott Principle 1 (Justify the purpose) and Principle 2 (Don't use personal identifiable data).
- The `agent_runs` table schema:
  - `id`: Unique run identifier (UUID).
  - `user_id`: Nullable patient identifier.
  - `conversation_id`: Nullable conversation reference.
  - `agent`: Agent identifier (`router`, `triage`, `report`, `medication`, `summary`, `trends`).
  - `duration_ms`: Execution duration in milliseconds.
  - `tool_calls_count`: Number of tools invoked during the turn.
  - `outcome`: Categorical outcome (`success`, `fallback`, `emergency_intercept`, `guardrail_blocked`, `error`).
  - `confidence`: Confidence score (0.000 to 1.000).
  - `error_category`: High-level error classification string.
  - `created_at`: UTC timestamp.
- **Prohibited Data Guarantee:** Prompts, user message strings, tool inputs/outputs, and assistant responses are strictly rejected by `sanitizeTelemetry` and never persisted.

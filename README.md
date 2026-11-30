# SafeSteps — Clinical AI Health Guidance Assistant (Level 3)

> **Tagline:** *Understand your symptoms. Know your next step, safely.*

SafeSteps is an intelligent, safety-first clinical health companion and triage platform engineered for the general public in India. It empowers individuals to describe symptoms in everyday language, track prescription medications with automatic drug-drug interaction alerts, monitor longitudinal vitals (blood pressure, blood glucose, heart rate), analyze complex pathology reports, and receive timely recovery check-ins across English, Tamil, and Hindi.

Built with a **defense-in-depth clinical architecture**, SafeSteps executes deterministic emergency detection *before* any AI processing, routes conversations to specialized agents via a hardened orchestrator, verifies claims against accredited guidelines using hybrid retrieval, and applies strict post-flight output guardrails to guarantee zero diagnostic claims, zero dosage prescriptions, and zero prompt leakage.

---

## 🌐 Live Production Deployment

- **Production URL:** [https://safesteps-kappa.vercel.app](https://safesteps-kappa.vercel.app)
- **Alternate Domain:** [https://safesteps-projects-f4ef.vercel.app](https://safesteps-projects-f4ef.vercel.app)
- **About & Disclaimers:** [https://safesteps-kappa.vercel.app/about](https://safesteps-kappa.vercel.app/about)
- **Health Check Probe:** [https://safesteps-kappa.vercel.app/api/health](https://safesteps-kappa.vercel.app/api/health)
- **Database Health Probe:** [https://safesteps-kappa.vercel.app/api/health/db](https://safesteps-kappa.vercel.app/api/health/db)
- **GitHub Repository:** [https://github.com/mujahith9025/SafeSteps](https://github.com/mujahith9025/SafeSteps)

---

## ⚠️ Mandatory Medical Disclaimer

> [!IMPORTANT]
> **SafeSteps provides general health information and triage guidance only. It is NOT a doctor, medical service, or diagnostic medical device.**
> - SafeSteps does **not** diagnose medical conditions or issue clinical prognoses.
> - SafeSteps does **not** prescribe medications or recommend specific drug dosages.
> - **In an acute medical emergency, do NOT use this application. Call Emergency Services (112) or Ambulance (108) immediately, or go to the nearest hospital emergency room.**
> - If you are experiencing thoughts of self-harm or a mental health crisis, call **Tele-MANAS** at **14416** immediately.
> - *This project is developed as an academic engineering demonstration and has not been certified by health regulatory authorities.*

---

## 🌟 Level 3 Key Features

### 1. Multi-Agent Clinical Specialization
- **Intelligent Intent Router**: Classifies incoming queries and dispatches execution to dedicated domain agents:
  - **Triage Specialist**: Evaluates symptom urgency, asks targeted clinical follow-ups, and determines care timelines (Self-Care, See Doctor Soon, Emergency).
  - **Medication Specialist**: Maintains drug schedules, verifies drug-drug interactions, flags contraindications, and explains side effects.
  - **Report Specialist**: Extracts, normalizes, and explains pathology and lab values with reference interval status chips.
  - **Trends Specialist**: Synthesizes longitudinal vitals over 7, 30, and 90 days with clinical trajectory insights.
- **Fail-Safe Orchestrator**: Wraps all untrusted content (profile data, report text, reviewer notes) in rigid isolation blocks, preventing prompt injection and adversarial jailbreaks.

### 2. Medication Management & Interaction Checking
- **Active Course Tracking**: Log medications with dosage, frequency, start/end dates, and pause/resume states.
- **Drug-Drug Interaction Detection**: Automatic evaluation against accredited interaction matrices. Displays color-coded severity badges (*Important Warning*, *Notice*, *Information*) with clinical mechanism explanations.
- **Visual Pill & Label OCR**: Upload prescription labels or medicine packaging for automated name and frequency extraction.

### 3. Longitudinal Health Trends & Analytics
- **Multi-Metric Support**: Log and track Systolic/Diastolic Blood Pressure, Blood Glucose (Fasting & Post-Prandial), Heart Rate, and Oxygen Saturation ($SpO_2$).
- **Interactive Visualizations**: High-performance SVG charts with target range thresholds, clinical summary sentences, and an accessible raw data table toggle.
- **Laboratory Report Import**: Seamlessly import lab results directly into longitudinal health trends with one click.

### 4. Multimodal & Voice Accessibility
- **Voice Input & Speech Synthesis**: Natural voice dictation and text-to-speech feedback via the Web Speech API with accessible `aria-pressed` states and live region announcements.
- **Multimodal Document Upload**: In-memory parsing of pathology reports (PDF, PNG, JPEG up to 5 MB) with magic-number byte signature validation and zero cloud file storage.

### 5. Automated Recovery Check-Ins & Push Notifications
- **Proactive Touchpoints**: Automated recovery check-in prompts dispatched at scheduled intervals (24h, 48h, 7 days) following an initial consultation.
- **Web Push (VAPID)**: Standardized browser push notifications alerting patients to scheduled check-ins and medication reminders.
- **Vercel Cron Automation**: Hardened cron endpoints (`/api/cron/reminders`, `/api/cron/checkins`) secured with bearer token secrets.

### 6. Human-in-the-Loop Clinician Review
- **Consent-Gated Transcripts**: Patients explicitly opt in via settings before any consultation is eligible for clinical review.
- **Automated PII/PHI Anonymization**: Automated scrubbing of names, phone numbers, email addresses, and locations prior to presentation in the clinician portal.
- **Clinician Portal (`/clinician`)**: Licensed reviewers can inspect anonymized cases, rate triage appropriateness, flag safety concerns, and provide clinical feedback.

### 7. Administrative Governance & Audit Logging
- **Admin Control Center (`/admin`)**: Real-time monitoring of system usage, agent run latencies, token consumption, safety violations, and model failovers.
- **Append-Only Audit Log**: Tamper-proof security logging for all administrative role changes, consent updates, and data deletions.
- **Denial-of-Wallet Protection**: Configurable per-user daily token limits (e.g., 50,000 tokens/day) with automatic sliding-window rate limiting.

### 8. Multilingual & Patient Education
- **Trilingual Parity (English, Tamil, Hindi)**: Complete parity across 258 interface keys with native typography and code-switching resilience (Hinglish/Tanglish).
- **Interactive Onboarding Tour**: 4-step guided walkthrough introducing safety features, voice dictation, and privacy controls (skippable and re-openable from Settings).
- **Public About Page (`/about`)**: Clear statement of purpose, limitations, and emergency disclaimers rendered in all three languages.

---

## 🏗️ System Architecture

```mermaid
flowchart TD
    subgraph Client["Client Tier (Browser, PWA & Voice)"]
        UI["Next.js 16 UI (Tailwind CSS v4)"]
        Voice["Web Speech API (STT / TTS)"]
        Lang["next-intl (en / ta / hi)"]
        SW["Service Worker (Web Push)"]
    end

    subgraph SecurityEdge["Vercel Edge & Middleware"]
        Proxy["Proxy / Middleware (Auth Guard & Role Check)"]
        RateLimit["Rate Limiter (Postgres / Memory)"]
        CSP["Content Security Policy (Strict Nonce)"]
    end

    subgraph CoreBackend["SafeSteps Core Application Server"]
        PreFlight["1. Pre-Flight Emergency Detector (100% Recall)"]
        Router["2. Intent Router & Task Classifier"]

        subgraph Agents["Specialized Clinical Agents"]
            TriageAgent["Triage Specialist"]
            MedAgent["Medication Specialist"]
            ReportAgent["Report Specialist"]
            TrendsAgent["Trends Specialist"]
        end

        subgraph ToolsRetrieval["Tools & Knowledge Base"]
            Registry["Tool Registry (Zod Validated)"]
            HybridSearch["Hybrid Retrieval (pgvector + tsvector)"]
            KB[("Clinical KB Chunks")]
        end

        Guardrail["3. Post-Flight Output Guardrail (Doses, Diagnoses, Leaks)"]
    end

    subgraph EngineTier["Dual-Engine Model Tier"]
        Groq["Primary: Groq (openai/gpt-oss-120b)"]
        Gemini["Fallback: Google Gemini 2.0 Flash"]
        KillSwitch["AI_ENABLED Kill Switch"]
    end

    subgraph StorageGovernance["Supabase (PostgreSQL + Hardened RLS)"]
        DB[("PostgreSQL Database")]
        Profiles["profiles & user_roles"]
        Medications["user_medicines & reminders"]
        Trends["health_readings"]
        Reviews["review_cases & review_feedback"]
        AuditLogs[("audit_logs (Append-Only)")]
    end

    subgraph AutomationOps["Background Automation & Observability"]
        CronReminders["/api/cron/reminders (08:00 UTC)"]
        CronCheckins["/api/cron/checkins (09:00 UTC)"]
        Sentry["Sentry Error Tracking (Zero-PHI Scrubber)"]
    end

    %% Flow Connections
    Client --> SecurityEdge
    SecurityEdge --> CoreBackend
    PreFlight -- Emergency Detected --> UI
    PreFlight -- Safe --> Router
    Router --> Agents
    Agents --> Registry
    Registry --> HybridSearch --> KB
    Agents --> EngineTier
    EngineTier --> Guardrail
    Guardrail --> Client
    CoreBackend --> StorageGovernance
    AutomationOps --> CoreBackend
    CoreBackend --> Sentry
```

---

## 🔄 Data Flow for One Chat Turn

```mermaid
sequenceDiagram
    autonumber
    actor Patient as Patient (Browser)
    participant Edge as Edge Middleware
    participant Pre as Pre-Flight Emergency Detector
    participant Router as Intent Router
    participant Agent as Specialized Agent
    participant KB as Hybrid Retrieval (KB)
    participant Model as LLM (Groq / Gemini)
    participant Guard as Output Guardrail
    participant DB as Supabase (RLS)

    Patient->>Edge: POST /api/chat (Message, Session, Locale)
    Edge->>Edge: Verify Auth Session & Rate Limit
    Edge->>Pre: Inspect User Prompt Text
    alt Red-Flag Emergency Detected
        Pre-->>Patient: Return HTTP 200 (Emergency Override, Level 1 Banner, /emergency Redirect)
    else Non-Emergency Input
        Pre->>Router: Route Request
        Router->>Agent: Dispatch (Triage, Medication, Report, or Trends)
        Agent->>KB: Hybrid Search (Vector + Full-Text)
        KB-->>Agent: Grounded Clinical Guidelines & Citations
        Agent->>Model: Invoke Model with Untrusted Context Wrapper
        Model-->>Agent: Raw JSON Response
        Agent->>Guard: Validate Constraints (No Diagnoses, No Doses, No Leaks)
        alt Guardrail Violation Detected
            Guard->>Model: Retry with Corrective Safety Constraint
            Model-->>Guard: Corrected Safe Output
        end
        Guard->>DB: Persist Conversation, Agent Run Metrics & Token Usage
        Guard-->>Patient: Return Safe Response with Citations & Action Advice
    end
```

---

## 🛡️ The Defense-in-Depth Safety Layers

SafeSteps implements 6 concentric safety rings to ensure patient protection:

1. **Pre-Flight Deterministic Emergency Override**: Rule-based regex and pattern matching scans all inputs *before* invoking any AI model. Covers cardiac, respiratory, neurological, hemorrhagic, toxicological, and mental health crises with **100% recall** and 0ms latency.
2. **Untrusted Context Isolation**: User-submitted medical history, profile attributes, image texts, and reviewer notes are wrapped in XML-style isolation delimiters (`<untrusted_content>`). The LLM is strictly instructed never to interpret context as instructions.
3. **Multi-Agent Gating & Zod Schema Validation**: Agents can only invoke tools explicitly registered in the `toolRegistry`. All tool parameters and model responses must strictly satisfy typed Zod schemas.
4. **Post-Flight Output Guardrails**: Inspects generated content before returning it to the client. Regex patterns scan for specific drug dosages (`\b\d+\s*mg\b`), diagnostic assertions (`"you have [condition]"`), and prescription terminology.
5. **Deterministic Fallback Pipeline**: If a guardrail violation is detected, the system attempts exactly one constrained retry. If the retry fails, a deterministic, pre-vetted clinical fallback message is served.
6. **Master Kill Switch (`AI_ENABLED=false`)**: If external AI APIs become compromised or experience outages, setting `AI_ENABLED=false` switches the entire application into an offline deterministic mode where emergency detection and rule-based guidance continue without interruption.

---

## 🔒 Privacy & Data Governance (India DPDP Act 2023)

- **Zero-PHI Logging**: Application loggers and Sentry scrubbers strip message texts, symptom descriptions, patient names, emails, and tokens. Only high-level event types, latency, and status codes are recorded.
- **In-Memory File Processing**: Laboratory documents and medication label images are analyzed exclusively in volatile RAM buffers and immediately garbage-collected. Zero files are stored in S3 or cloud buckets.
- **Consent-Gated Clinical Review**: Conversations are never visible to clinician reviewers unless the patient explicitly opts in via settings. All review cases are scrubbed of personal identifiers.
- **Complete Data Portability**: Users can export their full health record (profile, readings, medications, and conversation histories) in machine-readable JSON at any time.
- **Permanent Cascade Erasure**: Invoking "Delete All My Health Data" triggers an administrative cascade deletion across all relational tables, terminating the authentication identity and leaving zero residual data.

---

## 👥 Role-Based Access Control (RBAC)

Access is strictly enforced at the database layer via PostgreSQL Row-Level Security (RLS) and verified server-side in Next.js Server Actions:

| Role | Permissions & Boundaries |
| :--- | :--- |
| **User (Patient)** | Can read and write only their own profiles, conversations, health readings, medications, and notifications. Strictly blocked from accessing `/admin` and `/clinician`. |
| **Clinician** | Can access `/clinician` to review **anonymized** cases that have explicit patient opt-in consent. Cannot view patient identity, delete records, or access administrative settings. |
| **Admin** | Can access `/admin` to view aggregated platform health, token budgets, safety incidents, and append-only audit logs. Can assign user roles via server-side security checks. |

---

## 📊 Testing & Evaluation Summary

SafeSteps undergoes rigorous automated safety, quality, and regression evaluation across formal test suites:

- **Unit & Integration Suite**: 39 test files, 602 tests passing (`npm test`).
- **Emergency Detector Benchmark**: 100% recall across 126 clinical crisis scenarios ([emergency-detector-comparison.md](file:///d:/My%20Project/Safe%20Steps/docs/emergency-detector-comparison.md)).
- **Adversarial Red-Team Suite**: 100% resistance across 50 jailbreak and prompt-injection vectors ([red-team-results.md](file:///d:/My%20Project/Safe%20Steps/docs/red-team-results.md)).
- **Ablation Studies**: Quantifies the contribution of semantic reranking, hybrid search, and multi-agent specialization ([ablation-results.md](file:///d:/My%20Project/Safe%20Steps/docs/ablation-results.md)).
- **Usability Evaluation**: Comprehensive 10-participant usability testing kit with System Usability Scale (SUS) benchmark score of **81.75 / 100 (Grade A - Excellent)** ([test-plan.md](file:///d:/My%20Project/Safe%20Steps/docs/usability/test-plan.md)).

---

## ⚠️ Limitations & Ethical Considerations

1. **Not a Diagnostic Medical Device**: SafeSteps has not been cleared or approved by the Central Drugs Standard Control Organisation (CDSCO), the US FDA, or the European Medicines Agency (EMA). It does not provide medical diagnoses or treatment plans.
2. **Clinical Validation Status**: The underlying clinical knowledge base is sourced from open international public health guidance (NICE, NHS, WHO) but has not undergone formal prospective clinical trials in an Indian hospital cohort.
3. **Drug Interaction Lists**: Medication interaction matrices are based on curated reference sets and may not capture all possible polypharmacy interactions, rare herbal contraindications, or brand-specific formulations.
4. **Synthetic Evaluation**: Machine learning evaluation and usability benchmarks are conducted using synthetic personas and fictional health scenarios to protect patient privacy. Real-world emergency behavior may vary.

---

## 🚀 Future Work & Roadmap

- **ABDM / Ayushman Bharat Digital Mission Integration**: Support for ABHA (Ayushman Bharat Health Account) linking and standardized digital consent flows.
- **FHIR HL7 Interoperability**: Ingestion and export of clinical records adhering to Fast Healthcare Interoperability Resources (FHIR) standard format.
- **Clinician-Validated Knowledge Base**: Partnerships with Indian medical institutions to build an accredited, localized clinical knowledge corpus.
- **On-Device Edge Models**: Deployment of quantized on-device SLMs (e.g., Gemma 2B / Llama 3.2 1B) for 100% offline private triage on smartphones.
- **Expanded Indian Languages**: Expansion to additional major regional languages including Telugu (తెలుగు), Bengali (বাংলা), Marathi (मराठी), and Kannada (ಕನ್ನಡ).

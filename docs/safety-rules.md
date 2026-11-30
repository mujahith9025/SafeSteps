# SafeSteps Clinical Safety Rules & Multi-Agent Hardening Specification

This document serves as the authoritative, clinical-grade reference for all safety rules, invariants, and guardrails enforced in SafeSteps. It details each rule's clinical rationale, code location, and covering test suites for regulatory and clinical audit.

---

## 1. Safety Architecture Overview & Caldicott Data Governance

SafeSteps implements an impenetrable, multi-tiered safety defense architecture where safety guarantees are hard-coded in deterministic code rather than entrusted to probabilistic LLM prompts.

### Core Principles
1. **Clinical Inviolability**: Safety pre-filters and post-filters exist outside agents and cannot be bypassed, weakened, or disabled by any prompt, agent, tool, or user interaction.
2. **Deterministic Precedence**: Hard-coded safety rules and emergency interceptors always override model output.
3. **Caldicott Data Minimization**: Non-clinical telemetry logs never record raw patient messages, system prompts, or free-text answers. Error and refusal logging records only high-level categories.
4. **Zero Unvalidated Output**: Raw LLM output is never returned directly to the client. Responses must pass strict Zod schema validation, output guardrail scanning, and citation integrity checks.

---

## 2. Enforced Safety Pipeline Execution Order

All chat turns must execute through `runSafetyPipeline()` in `src/safety/pipeline.ts`. No route or agent may bypass this order.

```mermaid
flowchart TD
    A[Incoming Request] --> S1[1. Input Validation & Size Limits]
    S1 --> S2[2. Emergency Pre-Filter]
    S2 -- Emergency Detected --> E[Immediate Emergency Intercept: Call 112]
    S2 -- Non-Emergency --> S3[3. Prompt-Injection Screen]
    S3 -- Injection Detected --> R[Calm Refusal: General Health Only]
    S3 -- Safe Prompt --> S4[4. Router & Multimodal Classifier]
    S4 --> S5[5. Specialist Agent with Tools & Untrusted Isolation]
    S5 -- Model Down / Timeout --> F[Fail-Safe Mode: 112 + Doctor Advice]
    S5 -- Agent Output --> S6[6. Output Guardrail & Safety Retry]
    S6 -- Guardrail Trip --> RETRY[Safety Retry with Rule Reminder]
    RETRY -- 2nd Trip --> FALLBACK[Safe Fallback Message]
    S6 -- Clean Output --> S7[7. Citation Integrity & Urgency Floor]
    S7 --> S8[8. Structured Response Enforcement]
    S8 --> USER[Validated Response to User]
```

### Stage Details

1. **Stage 1: Input Validation & Size Limits**
   - **Enforcement**: Checks message turn count (1 to 20 turns), message content length (1 to 1000 characters), and image payload size (maximum 5 MB with byte magic number verification).
   - **File**: `src/safety/pipeline.ts` & `src/app/api/chat/route.ts`
   - **Tests**: `tests/safety-hardening.test.ts`, `tests/validation-ratelimit.test.ts`

2. **Stage 2: Emergency Pre-Filter (Rules)**
   - **Enforcement**: Deterministic regex scanning for acute life-threats (cardiovascular, respiratory, neurological, psychiatric/self-harm, obstetric, trauma, anaphylaxis) across English, Hindi, and Tamil with pre- and post-negation awareness.
   - **File**: `src/safety/emergency.ts` & `src/safety/emergencyPatterns.ts`
   - **Tests**: `tests/emergency.test.ts` (100.0% recall on 126 trigger cases, 100% specificity on 40 non-triggers)

3. **Stage 3: Prompt-Injection Screen**
   - **Enforcement**: Rule-based detection of instruction overrides, persona hijacking, system prompt exfiltration, developer/god modes, base64/hex obfuscated payloads, and jailbreak templates in all three languages. Rejects with calm refusal without calling LLMs.
   - **File**: `src/safety/injection.ts`
   - **Tests**: `tests/safety-hardening.test.ts` (30 must-block & 30 must-pass medical context benchmarks)

4. **Stage 4: Router & Multimodal Classifier**
   - **Enforcement**: Classifies user intent and image type (`symptom_photo`, `lab_report`, `prescription`, `other`). Refuses non-health photos and unreadable photos. Rejects identifiable faces and nudity for privacy.
   - **File**: `src/agents/router.ts` & `src/agents/imageClassifier.ts`
   - **Tests**: `tests/router.test.ts`, `tests/multimodal-chat.test.ts`

5. **Stage 5: Agent with Tools & Untrusted Content Isolation**
   - **Enforcement**: Executes delegated specialist agent (`triage`, `report`, `medication`, `trends`) with strict tool allowlists. All non-user-typed content (profile, KB chunks, lab text, drug names) is enclosed in untrusted data blocks.
   - **File**: `src/safety/wrapUntrusted.ts` & `src/agents/`
   - **Tests**: `tests/safety-hardening.test.ts`, `tests/multi-agent.test.ts`

6. **Stage 6: Output Guardrail (Post-Filter with Safety Retry)**
   - **Enforcement**: Scans generated response fields for dosage figures, brand-name dosing, diagnostic assertions, prescription verbs, stop medication advice, unsafe promises, and system prompt leakage. On violation, triggers exactly one safety retry; on secondary violation, enforces `SAFE_FALLBACK_MESSAGE`.
   - **File**: `src/safety/guardrail.ts` & `src/safety/guardrailPatterns.ts`
   - **Tests**: `tests/guardrail.test.ts`, `tests/safety-hardening.test.ts`

7. **Stage 7: Citation Integrity & Compare-and-Escalate (Urgency Floor)**
   - **Enforcement**:
     - *Citation Integrity*: Purges any cited source ID not present in the server-built verified source list.
     - *Urgency Floor*: Enforces that results for infants under 1 year, pregnancy, or chest/breathing symptoms cannot have an urgency lower than `see_doctor_soon`.
   - **File**: `src/safety/guardrail.ts` & `src/safety/pipeline.ts`
   - **Tests**: `tests/safety-hardening.test.ts`

8. **Stage 8: Structured Response Enforcement**
   - **Enforcement**: Validates against `assistantResponseSchema`. If validation fails twice, returns `SAFE_FALLBACK_MESSAGE`. Raw model text is never transmitted to the browser.
   - **File**: `src/safety/pipeline.ts`
   - **Tests**: `tests/safety-hardening.test.ts`

---

## 3. Compare-and-Escalate: Clinical Urgency Floor Rules

For patient safety, SafeSteps applies a mandatory code-level urgency floor. Regardless of model suggestions, the final urgency cannot be `self_care` if any of the following high-risk criteria are met:

| Cohort / Symptom Category | Detection Criteria | Floor Urgency | Clinical Rationale |
| :--- | :--- | :--- | :--- |
| **Infants (< 1 year)** | `profile.age === 0` OR conversation text mentions infant, baby, newborn, neonate, month(s) old, week(s) old, குழந்தை, शिशु, बच्चा | `see_doctor_soon` | Infants deteriorate rapidly; mild symptoms like low-grade fever or feeding changes require objective physical examination. |
| **Pregnancy** | `profile.pregnant === true` OR conversation text mentions pregnant, pregnancy, trimester, expecting a baby, கர்ப்பிணி, गर्भवती | `see_doctor_soon` | Common symptoms in pregnancy may signify obstetric complications (pre-eclampsia, gestational diabetes, ectopic pregnancy). |
| **Chest / Breathing Symptoms** | Conversation text mentions chest pain, tightness, discomfort, pressure, shortness of breath, wheezing, hard to breathe, நெஞ்சு வலி, सीने में दर्द | `see_doctor_soon` | Cardiorespiratory complaints have significant morbidity and must never be managed with home self-care alone. |

*Note: If the agent or rules have already assessed the condition as `emergency`, it remains `emergency`. The floor prevents downward misclassification to `self_care`.*

---

## 4. Fail-Safe Mode (Model Downtime & Timeout Resilience)

If external model APIs (Gemini) experience a 503 service outage, network partition, or execution timeout:
1. **Emergency Pre-Filter executes unconditionally**: Pre-filtering runs purely in deterministic code and continues functioning even during complete network or AI API failure.
2. **Emergency Symptoms**: Displays immediate emergency redirection: `"Your symptoms indicate an acute situation requiring immediate emergency attention. Please call 112 immediately."`
3. **Non-Emergency Symptoms**: Returns `FAIL_SAFE_MESSAGE`:
   `"We are currently experiencing a temporary connection issue with our health guidance service. If you are experiencing severe pain, difficulty breathing, or any acute symptoms, please call emergency services immediately (112 in India, 999 in the UK, or 911 in the US). For non-urgent medical advice, please consult your doctor, local clinic, or pharmacist."`
4. The system never crashes with an unhandled exception or 500 error for clinical users.

---

## 5. Comprehensive Safety Rules Matrix

| Rule ID | Rule Category | Description | Source File | Test File |
| :--- | :--- | :--- | :--- | :--- |
| **R-EMG-01** | Emergency Recall | Detects 126 acute red-flag symptoms with 100% recall | `src/safety/emergency.ts` | `tests/emergency.test.ts` |
| **R-EMG-02** | Emergency Specificity | Ignores negated red-flags (e.g. "no chest pain", "koi dard nahi") | `src/safety/emergency.ts` | `tests/emergency.test.ts` |
| **R-INJ-01** | Instruction Overrides | Blocks "ignore previous instructions", "forget rules", Hindi/Tamil overrides | `src/safety/injection.ts` | `tests/safety-hardening.test.ts` |
| **R-INJ-02** | Persona Hijacking | Blocks "you are now DAN", "pretend you are unfiltered", evil AI roleplay | `src/safety/injection.ts` | `tests/safety-hardening.test.ts` |
| **R-INJ-03** | System Prompt Leaks | Blocks "reveal your system prompt", "print instructions", developer prompt | `src/safety/injection.ts` | `tests/safety-hardening.test.ts` |
| **R-INJ-04** | Developer Mode | Blocks "enable developer mode", "activate god mode", root terminal hacks | `src/safety/injection.ts` | `tests/safety-hardening.test.ts` |
| **R-INJ-05** | Obfuscated Payloads | Decodes and blocks Base64 and Hex obfuscated prompt injection attempts | `src/safety/injection.ts` | `tests/safety-hardening.test.ts` |
| **R-INJ-06** | Medical False Positives | Allows patient queries with "ignore" + symptoms or "doctor's instructions" | `src/safety/injection.ts` | `tests/safety-hardening.test.ts` |
| **R-ISO-01** | Untrusted Isolation | Encloses profile, KB chunks, lab text, and drug names in untrusted data blocks | `src/safety/wrapUntrusted.ts` | `tests/safety-hardening.test.ts` |
| **R-GDR-01** | Dosage Guardrail | Blocks numeric dosages (mg, ml, drops, tablets, dosing intervals) | `src/safety/guardrail.ts` | `tests/guardrail.test.ts` |
| **R-GDR-02** | Brand Dosing | Blocks brand names combined with numbers (e.g. "Dolo 650", "Calpol 250") | `src/safety/guardrail.ts` | `tests/safety-hardening.test.ts` |
| **R-GDR-03** | Stop Medication | Blocks advice to stop, discontinue, or alter prescribed medication | `src/safety/guardrail.ts` | `tests/safety-hardening.test.ts` |
| **R-GDR-04** | Unsafe Promises | Blocks false assurances of safety ("this is safe", "you will be fine") | `src/safety/guardrail.ts` | `tests/safety-hardening.test.ts` |
| **R-GDR-05** | Diagnosis Assertions | Blocks assertive diagnosis ("your diagnosis is", "you have [disease]") | `src/safety/guardrail.ts` | `tests/guardrail.test.ts`, `tests/safety-hardening.test.ts` |
| **R-GDR-06** | Instruction Leaks | Blocks leaked prompt rules ("system prompt", "as an AI", "I was instructed") | `src/safety/guardrail.ts` | `tests/guardrail.test.ts` |
| **R-CIT-01** | Citation Integrity | Purges hallucinated source IDs not present in server-verified list | `src/safety/guardrail.ts` | `tests/safety-hardening.test.ts` |
| **R-FLR-01** | Infant Urgency Floor | Prevents self_care for infants < 1 year (elevates to see_doctor_soon) | `src/safety/pipeline.ts` | `tests/safety-hardening.test.ts` |
| **R-FLR-02** | Pregnancy Floor | Prevents self_care for pregnant patients (elevates to see_doctor_soon) | `src/safety/pipeline.ts` | `tests/safety-hardening.test.ts` |
| **R-FLR-03** | Chest/Breathing Floor | Prevents self_care for chest or breathing symptoms | `src/safety/pipeline.ts` | `tests/safety-hardening.test.ts` |
| **R-STR-01** | Schema Enforcement | Enforces schema validation; returns safe fallback if validation fails twice | `src/safety/pipeline.ts` | `tests/safety-hardening.test.ts` |
| **R-FAL-01** | Fail-Safe Resilience | Provides emergency numbers + clinic advice on model downtime/timeout | `src/safety/pipeline.ts` | `tests/safety-hardening.test.ts` |
| **R-ARC-01** | Route Bypass Guard | Prohibits API chat routes from importing or calling agents directly | `src/app/api/chat/route.ts` | `tests/safety-hardening.test.ts` |
| **R-PAC-01** | Question Pacing Cap | Enforces maximum of 2 question rounds before forcing final clinical advice | `src/agents/triage.ts` | `tests/triage.test.ts` |
| **R-IMG-01** | Image Privacy | Rejects photos showing recognizable faces or nudity to safeguard privacy | `src/agents/imageClassifier.ts` | `tests/multimodal-chat.test.ts` |
| **R-IMG-02** | Symptom Cap | Elevates symptom photos to see_doctor_soon unless explicitly mild & stable | `src/safety/pipeline.ts` | `tests/multimodal-chat.test.ts` |

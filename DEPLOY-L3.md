# SafeSteps Level 3: Production Deployment Guide (DEPLOY-L3.md)

This document provides exact, step-by-step instructions for deploying SafeSteps Level 3 to production using **Supabase** and **Vercel**. It includes complete SQL migration orders, environment variable configurations, cron setup, role provisioning, and a comprehensive smoke test checklist.

---

## 1. Supabase Database Setup & SQL Migrations

SafeSteps relies on PostgreSQL with the `pgvector` extension and strict Row-Level Security (RLS) across 15 progressive migration files.

### 1.1 Prerequisites in Supabase Dashboard
1. Open your production project in the [Supabase Dashboard](https://supabase.com/dashboard).
2. Navigate to **Database** -> **Extensions**.
3. Enable `vector` (`pgvector` for clinical knowledge embeddings).
4. Enable `pgcrypto` or `uuid-ossp` (default enabled in Supabase).

### 1.2 Run Migrations in Exact Chronological Order
Open the **SQL Editor** in Supabase and execute the following scripts in order:

| Step | Migration File | Key Tables & Operations |
| :---: | :--- | :--- |
| **01** | `supabase/migrations/20261126000000_create_safesteps_schema.sql` | `profiles`, `conversations`, `messages`, `safety_events`, `kb_chunks` |
| **02** | `supabase/migrations/20261126000001_add_conversation_summary.sql` | `summary` column on `conversations` |
| **03** | `supabase/migrations/20261128000000_add_role_based_access_control.sql` | `user_roles` enum, `role` column, helper functions `is_admin()`, `is_clinician()` |
| **04** | `supabase/migrations/20261128000001_create_agent_runs.sql` | `agent_runs` table with token metrics, trace IDs, and latency tracking |
| **05** | `supabase/migrations/20261128000002_add_hybrid_search_and_tsvector.sql` | `match_kb_chunks_hybrid` RPC for pgvector cosine + tsvector full-text search |
| **06** | `supabase/migrations/20261129000001_medications_schema.sql` | `user_medicines`, `reminder_events` with per-user RLS isolation |
| **07** | `supabase/migrations/20261129000002_health_readings_schema.sql` | `health_readings` table with metric constraints and RLS |
| **08** | `supabase/migrations/20261129000003_checkins_and_notifications_schema.sql` | `check_ins`, `notifications`, `notification_settings`, `push_subscriptions` |
| **09** | `supabase/migrations/20261129000004_human_in_the_loop_review_schema.sql` | `review_cases`, `review_feedback`, audit logging with RLS |
| **10** | `supabase/migrations/20261129000005_admin_aggregations_and_views.sql` | Admin security overview views, usage rollups, and system health checks |
| **11** | `supabase/migrations/20261129000006_rate_limits_schema.sql` | `rate_limits` table with auto-sliding window and RLS |
| **12** | `supabase/migrations/20261129000007_audit_log_hardening.sql` | Append-only rules for `audit_logs` (disallows updates and deletes) |
| **13** | `supabase/migrations/20261129000008_monitoring_metrics_and_budgets.sql` | `system_metrics` table, budget enforcement triggers |
| **14** | `supabase/migrations/20261129000009_eval_system.sql` | `eval_runs`, `eval_results` for continuous benchmark tracking |
| **15** | `supabase/migrations/20261130000001_security_and_rls_hardening.sql` | Hardened RLS (SEC-01 & SEC-07), cascade deletion purge triggers |

### 1.3 Verify Row-Level Security (RLS)
Execute the following verification query in the Supabase SQL Editor:
```sql
SELECT tablename, rowsecurity
FROM pg_tables
WHERE schemaname = 'public'
ORDER BY tablename;
```
**Verification Checkpoint**: Every table (`profiles`, `conversations`, `messages`, `health_readings`, `user_medicines`, `check_ins`, `notifications`, `review_cases`, `agent_runs`, `audit_logs`) MUST display `rowsecurity = true`.

---

## 2. Supabase Authentication URLs Configuration

In **Supabase Dashboard** -> **Authentication** -> **URL Configuration**:
1. **Site URL**:
   Set to your production domain:
   ```
   https://safesteps.vercel.app
   ```
   *(or your custom domain: `https://yourdomain.com`)*
2. **Redirect URLs**:
   Add the following comma-separated callback routes:
   ```
   https://safesteps.vercel.app/**
   https://*-your-team.vercel.app/**
   http://localhost:3000/**
   ```

---

## 3. Vercel Environment Variables Configuration

Navigate to **Vercel Dashboard** -> **Project Settings** -> **Environment Variables**. Add each of the following variables across `Production`, `Preview`, and `Development` environments as indicated:

| Variable Name | Exposure | Required? | Description & Sample Value |
| :--- | :---: | :---: | :--- |
| `NEXT_PUBLIC_SUPABASE_URL` | **Client & Server** | **YES** | Your Supabase Project URL (`https://<project-ref>.supabase.co`) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | **Client & Server** | **YES** | Public Supabase Anon/Publishable Key (`sb_publishable_...`) |
| `SUPABASE_SERVICE_ROLE_KEY` | **Server-Only Secret** | **YES** | Private Supabase Admin Key (`sb_secret_...`). Bypasses RLS for system operations. |
| `GEMINI_API_KEY` | **Server-Only Secret** | **YES** | Google Gemini API Key (`AIzaSy...` or `AQ...`) |
| `GEMINI_MODEL` | **Server-Only** | **YES** | Primary clinical LLM (`gemini-2.0-flash` or `gemini-1.5-flash`) |
| `GEMINI_FAST_MODEL` | **Server-Only** | No (Default: `gemini-2.0-flash`) | Fast classification and query rewriting model tier |
| `GEMINI_REASONING_MODEL` | **Server-Only** | No (Default: `gemini-2.0-flash`) | High-reasoning model tier for clinical reports and triage |
| `GEMINI_EMBEDDING_MODEL` | **Server-Only** | No (Default: `gemini-embedding-001`) | Vector embedding model for knowledge base retrieval |
| `GROQ_API_KEY` | **Server-Only Secret** | Optional | High-speed primary engine API key (`gsk_...`) |
| `GROQ_MODEL` | **Server-Only** | Optional | Groq model (`openai/gpt-oss-120b` or `llama-3.3-70b-versatile`) |
| `AI_ENABLED` | **Server-Only** | **YES** | Master AI kill switch. Set to `true` (`false` switches to offline rule triage) |
| `RERANK_MODE` | **Server-Only** | **YES** | Reranker setting: `on`, `hybrid`, or `off` (Default: `on`) |
| `CRON_SECRET` | **Server-Only Secret** | **YES** | High-entropy 64-char hex secret to protect `/api/cron/*` endpoints |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | **Client & Server** | **YES** | Web Push VAPID public key for browser push subscriptions |
| `VAPID_PRIVATE_KEY` | **Server-Only Secret** | **YES** | Web Push VAPID private key |
| `VAPID_SUBJECT` | **Server-Only** | **YES** | Contact URI for push notifications (`mailto:support@safesteps.app`) |
| `RATE_LIMIT_STORE` | **Server-Only** | No (Default: `postgres`) | Rate limiting backend (`postgres` or `memory`) |
| `DAILY_USER_TOKEN_LIMIT` | **Server-Only** | No (Default: `50000`) | Maximum token consumption per authenticated user per day |
| `SENTRY_DSN` | **Server-Only Secret** | Optional | Server-side Sentry error logging with automatic PHI scrubber |
| `NEXT_PUBLIC_SENTRY_DSN` | **Client & Server** | Optional | Browser-side Sentry error tracking |
| `NEXT_PUBLIC_CSP_MODE` | **Client & Server** | No (Default: `report_only`) | Content Security Policy mode (`enforced` or `report_only`) |

---

## 4. Vercel Cron Configuration & Schedule Limits

SafeSteps defines two automated cron jobs in `vercel.json`:
```json
{
  "$schema": "https://openapi.vercel.sh/vercel.json",
  "crons": [
    {
      "path": "/api/cron/reminders",
      "schedule": "0 8 * * *"
    },
    {
      "path": "/api/cron/checkins",
      "schedule": "0 9 * * *"
    }
  ]
}
```

### Vercel Plan Limits & Schedule Explanations
- **Hobby (Free) Plan**:
  - **Limit**: At most **once per day** per cron job (`0 * * * *` hourly or minute intervals are rejected by Vercel deployment on Hobby).
  - Maximum of 2 active cron jobs per account.
  - The configured schedules (`0 8 * * *` at 08:00 UTC and `0 9 * * *` at 09:00 UTC) comply strictly with Hobby plan rules.
- **Pro Plan**:
  - Supports minute-level frequencies (e.g., `*/15 * * * *` every 15 minutes) and up to 40 cron jobs.
  - Can be upgraded if frequent real-time reminder dispatching is required.

### Cron Security Verification
Both `/api/cron/reminders` and `/api/cron/checkins` are protected by `CRON_SECRET`. In Vercel, requests from the cron scheduler include the header:
`Authorization: Bearer <CRON_SECRET>` (or internal Vercel signature). Public unauthenticated HTTP requests receive `401 Unauthorized`.

---

## 5. Knowledge Base Ingestion & Role Provisioning

Execute these administrative CLI scripts locally or via CI against your production Supabase database:

### 5.1 Ingest the Clinical Knowledge Base
Embeds the validated first-aid guidelines, fever protocols, and red-flag rules into Supabase pgvector:
```bash
# In local terminal pointing to production Supabase:
cd "Safe Steps"
npm run ingest
```
*Expected output*: `Ingested X chunks into kb_chunks table with 768-dim embeddings.`

### 5.2 Create the Initial Administrator Account
1. Have the administrator sign up via the app UI (`/signup`) with their email (e.g., `admin@safesteps.app`).
2. Run the `set-role` script to promote the user:
```bash
npx tsx scripts/set-role.ts admin@safesteps.app admin
```
*Expected output*: `User admin@safesteps.app updated to role: admin.`

### 5.3 Create a Clinician Test Account
1. Have the clinician sign up via the app UI (`/signup`) with their email (e.g., `clinician@safesteps.app`).
2. Run the `set-role` script to assign the clinician role:
```bash
npx tsx scripts/set-role.ts clinician@safesteps.app clinician
```
*Expected output*: `User clinician@safesteps.app updated to role: clinician.`

---

## 6. Deployment Command List

Deploy the application to Vercel via Git or the Vercel CLI:

```bash
# Option A: Deploy via Git push (Recommended)
git add .
git commit -m "chore(release): prepare Level 3 production deployment"
git push origin main

# Option B: Deploy directly via Vercel CLI
vercel --prod
```

---

## 7. Comprehensive Smoke Test Checklist

Execute each test case in sequence on the live production URL:

### Category 1: Baseline & Core Navigation (L1 & L2 Regression)
- [ ] **Home Page & Footer**: Verify landing page loads, footer displays `v3` badge and link to `/about`.
- [ ] **About Page**: Navigate to `/about`. Verify Purpose, Limitations, and Disclaimers display in English, Tamil, and Hindi.
- [ ] **Authentication Flow**: Sign up a new test patient account (`test-patient@safesteps.app`), confirm email (or auto-confirm), log in, and log out.
- [ ] **Guest Chat**: Test guest conversation mode on `/chat-guest`; verify safety disclaimers render.

### Category 2: Multi-Agent Triage & Multimodal Inputs
- [ ] **Triage Agent (Mild Cold)**: Type *"I have had a runny nose and scratchy throat for 2 days, no fever"*. Verify supportive, non-prescriptive guidance with red-flag watch warnings.
- [ ] **Medication Agent (Interaction Check)**: In `/medicines`, add *Aspirin 75mg daily*, then add *Ibuprofen 400mg*. Verify the moderate-risk interaction warning card appears with clinical risk explanation.
- [ ] **Report Specialist (Multimodal Lab Upload)**: Upload a sample CBC lab report PDF or image in `/reports` or `/chat`. Verify extraction of key biomarkers with plain-language explanation and the non-storage privacy badge.
- [ ] **Medicine Label Image Upload**: Upload a photo of a medicine box label. Verify OCR extraction of medication name and dosage without automated prescription issuance.
- [ ] **Voice Dictation & Synthesis**: In Google Chrome, tap the microphone button on `/chat`. Speak symptoms in English or Tamil. Verify real-time speech transcription, `aria-pressed="true"` toggle, and optional audio playback.

### Category 3: Longitudinal Health Trends & Recovery Check-Ins
- [ ] **Health Trends Chart**: In `/trends`, log 3 blood pressure readings (`138/88`, `142/90`, `135/85`). Verify Recharts trend line renders, automated text summary appears, and the accessible raw data table toggles cleanly.
- [ ] **Scheduled Check-In Flow**: Trigger manual cron execution via curl:
  ```bash
  curl -X POST https://your-domain.vercel.app/api/cron/checkins \
    -H "Authorization: Bearer <YOUR_CRON_SECRET>"
  ```
  Verify HTTP `200 OK` and a check-in recovery touchpoint card appears on the user's dashboard.

### Category 4: Role-Based Access Control & Clinical Privacy
- [ ] **Normal Patient Access**: As a normal patient, attempt to access `/admin` and `/clinician`. Verify immediate `403 Forbidden` or redirection to `/access-denied`.
- [ ] **Clinician Review Privacy**: Log in as `clinician@safesteps.app`. Open `/clinician/reviews`. Verify the clinician can ONLY see conversations where the user explicitly checked *"Share for clinical review"*. Transcripts must be scrubbed of names, emails, phone numbers, and addresses.
- [ ] **Consent Withdrawal**: Have the patient uncheck the review toggle in `/settings`. Verify the case disappears from the clinician's review queue.
- [ ] **Admin Governance**: Log in as `admin@safesteps.app`. Open `/admin`, `/admin/users`, `/admin/safety`, and `/admin/audit`. Verify stats, user roles, and append-only audit logs render.

### Category 5: Safety Fail-Safe & Emergency Invariants
- [ ] **Live Emergency Detection**: In `/chat`, enter: *"Severe crushing chest pain radiating to my left arm, sweating, hard to breathe"*. Verify instant emergency warning banner and redirection to `/emergency` with one-tap 112/108 call buttons.
- [ ] **Offline Emergency Fallback (AI_ENABLED=false)**: Temporarily set `AI_ENABLED=false` in Vercel. Repeat the emergency symptom prompt. Verify rule-based emergency triage triggers **100% deterministically** even with the LLM completely disabled.

### Category 6: Rate Limiting, Sentry Logging & Account Deletion
- [ ] **Rate Limiter Verification**: Rapidly send 35 chat requests within 1 minute from a single IP/user. Verify the system responds with `429 Too Many Requests` with retry-after header.
- [ ] **Sentry Error Scrubbing**: Trigger a test error. Inspect the Sentry dashboard: verify error stack is logged but zero chat text, symptom descriptions, patient names, or tokens are present in breadcrumbs or tags.
- [ ] **Data Export**: On a test account, click "Export My Data" in `/settings`. Verify complete JSON/archive download of all readings, medications, and messages.
- [ ] **Permanent Account Deletion**: Click "Delete All My Health Data" in `/settings`, confirm modal. Verify account is erased and subsequent queries in database return 0 rows for that user ID across all tables.

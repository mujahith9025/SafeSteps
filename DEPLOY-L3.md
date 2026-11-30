# SafeSteps Level 3 — Production CI/CD, Branch Protection & Deployment Guide

This guide provides exact, step-by-step instructions for establishing **Continuous Integration and Continuous Delivery (CI/CD)**, **Branch Protection**, **Automated Safety Gates**, and **Docker Containerization** for SafeSteps Level 3.

---

## 1. Architecture Overview

In SafeSteps Level 3, code delivery is guarded by automated multi-tier safety checks before any change can reach the `main` branch or production deployment:

```mermaid
flowchart TD
    PR["Developer opens Pull Request to main"] --> CI["GitHub Actions: ci job"]
    CI --> Lint["ESLint (0 errors)"]
    CI --> TypeCheck["tsc --noEmit (Type Safe)"]
    CI --> UnitTests["Vitest Suite (602+ tests)"]
    CI --> EmergTests["Emergency Safety Tests (100% recall)"]
    CI --> I18n["i18n Key Parity (218 keys identical)"]
    CI --> Secrets["Credential & Key Leak Scan"]
    CI --> Audit["npm audit with Allowlist"]
    CI --> Build["Next.js Standalone Production Build"]
    
    CI --> GateCheck{"Repository Secrets Available?"}
    GateCheck -- Yes --> EvalGate["eval:gate Smoke Regression Suite"]
    GateCheck -- No / Fork --> SkipGate["Skip with clear notice (safe)"]
    
    EvalGate --> BranchProtection{"Branch Protection Rules on main"}
    SkipGate --> BranchProtection
    BranchProtection --> CodeOwners{"CODEOWNERS Approval"}
    CodeOwners --> Merge["Merge to main"]
    Merge --> Production["Automatic Production Deployment on Vercel"]
```

---

## 2. GitHub Actions Secrets Configuration

To enable the automated evaluation smoke gate (`eval:gate`) in GitHub Actions, configure the required repository secrets in your GitHub repository.

### Exact Configuration Steps:
1. Open your repository on GitHub: `https://github.com/mujahith9025/SafeSteps`
2. Click **Settings** in the top navigation bar.
3. In the left sidebar, expand **Secrets and variables**, then select **Actions**.
4. Under **Repository secrets**, click the green button **New repository secret**.
5. Add each secret name and value as described below.

### Secrets Table:

| Secret Name | Purpose & Scope | Example / Source |
| :--- | :--- | :--- |
| `GEMINI_API_KEY` | Clinical LLM inference & RAG embeddings (`text-embedding-004`) | Google AI Studio (`AQ...`) |
| `NEXT_PUBLIC_SUPABASE_URL` | Test Supabase database project HTTPS URL | Supabase Dashboard (`https://<project-ref>.supabase.co`) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase client anon public key | Supabase Dashboard -> Project Settings -> API |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-side evaluation runner & migration execution | Supabase Dashboard -> Project Settings -> API (`service_role`) |
| `GROQ_API_KEY` *(Optional)* | Primary ultra-fast 300ms inference engine | Groq Console (`gsk_...`) |
| `SENTRY_DSN` *(Optional)* | Privacy-scrubbed error tracking | Sentry Project Settings |

> [!CAUTION]
> **Zero Exposure Policy**: Never commit raw API keys, passwords, or service role tokens to version control. GitHub Actions masks secrets automatically in logs. The evaluation smoke gate gracefully skips when running on third-party fork PRs where repository secrets are withheld.

---

## 3. Branch Protection Instructions (`main` Branch)

To ensure that unverified code or broken safety invariants can never enter production, enforce branch protection on the `main` branch.

### Exact Configuration Steps:

1. In your GitHub repository, navigate to **Settings** -> **Branches**.
2. Under **Branch protection rules**, click **Add branch ruleset** (or **Add rule**).
3. Set **Branch name pattern** to:
   ```
   main
   ```
4. Enable the following protections:
   - [x] **Require a pull request before merging**
     - Set **Required approvals**: `1` (or more).
     - Check **Dismiss stale pull request approvals when new commits are pushed**.
     - Check **Require review from Code Owners** (enforces `.github/CODEOWNERS` for `src/safety/`, `src/prompts/`, `supabase/migrations/`, and `knowledge/`).
   - [x] **Require status checks to pass before merging**
     - Check **Require branches to be up to date before merging**.
     - In the search field under *Status checks that are required*, type and select:
       ```
       Continuous Integration
       ```
       *(Matches the `ci` job name from `.github/workflows/ci.yml`)*
   - [x] **Require conversation resolution before merging** (ensures all reviewer comments and safety checklist queries are resolved).
   - [x] **Require signed commits** *(Optional recommended best practice)*.
   - [x] **Do not allow bypassing the above settings** (ensures administrators and repository owners cannot accidentally push directly to `main` without passing the CI safety pipeline).
5. Click **Create** (or **Save changes**).

---

## 4. CODEOWNERS Review Policy

The repository includes a designated code ownership file at [`.github/CODEOWNERS`](file:///d:/My%20Project/Safe%20Steps/.github/CODEOWNERS) requiring mandatory review from `@mujahith9025` whenever changes touch critical clinical safety files:

```
/src/safety/            @mujahith9025
/src/prompts/           @mujahith9025
/supabase/migrations/   @mujahith9025
/knowledge/             @mujahith9025
```

Any Pull Request that modifies emergency detection patterns, safety guardrails, agent prompts, database schemas, or accredited clinical knowledge chunks **will automatically request a review** and cannot be merged until explicitly approved.

---

## 5. Automated Dependency Management (Dependabot)

Automated weekly dependency maintenance is configured in [`.github/dependabot.yml`](file:///d:/My%20Project/Safe%20Steps/.github/dependabot.yml):
- **npm packages:** Scanned every Monday at 06:00 UTC with non-breaking dev-dependencies grouped.
- **GitHub Actions:** Scanned weekly for action version updates.
- All Dependabot PRs automatically trigger the `.github/workflows/ci.yml` pipeline, guaranteeing dependency upgrades never break safety tests or type integrity.

---

## 6. Dependency Security Auditing (`audit-allowlist.json`)

To prevent vulnerable packages from reaching production, CI runs:
```bash
npm run audit:check
```
* Fails immediately if any **High** or **Critical** severity vulnerability is detected.
* Supports an auditable allowlist at [`audit-allowlist.json`](file:///d:/My%20Project/Safe%20Steps/audit-allowlist.json) where accepted build-time or dev-only issues can be documented with clinical justifications and expiration dates.

---

## 7. Running with Docker (Local Parity & Portability)

While **Vercel remains the primary production host**, SafeSteps includes containerization for local developer parity, portable evaluations, and offline demonstrations.

### 7.1 Container Architecture
* **Multi-stage build:** Base $\rightarrow$ Dependencies $\rightarrow$ Builder $\rightarrow$ Runner.
* **Non-root execution:** Runs as system user `nextjs:nodejs` (UID/GID 1001).
* **Next.js Standalone:** Emits a lightweight standalone Node.js server without `node_modules`.
* **Zero Secret Leakage:** [`.dockerignore`](file:///d:/My%20Project/Safe%20Steps/.dockerignore) strictly excludes all `.env` and `.env.*` files.

### 7.2 Run with Docker Compose:
```bash
# Build and run containerized application locally
docker compose up --build

# Run in background
docker compose up -d

# Check health probe
curl http://localhost:3000/api/health

# Stop containers
docker compose down
```

### 7.3 Run with Docker CLI:
```bash
# Build production container image
docker build -t safesteps:latest .

# Run container with environment file passed at runtime
docker run -d -p 3000:3000 --env-file .env.local --name safesteps-app safesteps:latest

# Verify health status
docker inspect --format='{{json .State.Health.Status}}' safesteps-app
```

---

## 8. Pull Request Safety Verification Checklist

Every pull request template at [`.github/pull_request_template.md`](file:///d:/My%20Project/Safe%20Steps/.github/pull_request_template.md) enforces the 5 core safety questions:
1. Did you touch `src/safety`, prompts or retrieval?
2. Did emergency tests pass? (`npm run test:emergency`)
3. Any new data stored? (Caldicott data minimization, Supabase migrations)
4. Any new logs? (Zero-leakage scrubbing verified)
5. Any new permissions? (RBAC role verification)

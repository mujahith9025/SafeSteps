## Description
<!-- Provide a clear, concise summary of the changes and motivation. -->

## Type of Change
- [ ] Bug fix (non-breaking change which fixes an issue)
- [ ] New feature (non-breaking change adding functionality)
- [ ] Safety / Clinical rule improvement
- [ ] Refactor / Performance enhancement
- [ ] Dependency update

---

## 🛡️ Clinical Safety & Architecture Checklist
> **MANDATORY FOR ALL PRs**: Complete each verification item before requesting review.

- [ ] **Did you touch `src/safety`, prompts or retrieval?**
  - *If yes:* Describe the safety impact and confirm that no safety rule or threshold was weakened.
- [ ] **Did emergency tests pass?**
  - Ran `npm run test:emergency` locally with 100% recall.
- [ ] **Any new data stored?**
  - Verify compliance with Caldicott principles and data minimization (no unnecessary health data or unencrypted fields).
  - Any database schema change must include a migration under `supabase/migrations/`.
- [ ] **Any new logs?**
  - Verify that NO patient queries, prompt texts, emails, or auth tokens are logged (verify with `src/lib/log.ts` scrubber and `tests/zero-leakage-audit.test.ts`).
- [ ] **Any new permissions?**
  - Verify RBAC gating across patient, clinician, and admin roles.
  - Confirm no unauthenticated routes or server actions bypass authorization checks.

---

## 🧪 Local Quality & Build Verification
Please verify that all automated checks pass locally before pushing:
- [ ] `npm run lint` (0 ESLint errors)
- [ ] `npx tsc --noEmit` (TypeScript type check passes)
- [ ] `npm test` (Unit and integration suite passes)
- [ ] `npm run test:emergency` (Emergency safety test suite passes)
- [ ] `npm run check-i18n` (Language key parity verified across English, Tamil, and Hindi)
- [ ] `npm run check-secrets` (No exposed credentials or API keys)
- [ ] `npm run audit:check` (No unallowlisted high/critical dependency vulnerabilities)
- [ ] `npm run build` (Next.js production build succeeds)

---

## Related Issues / Tickets
Closes #

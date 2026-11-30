# SafeSteps Accessibility Self-Audit Checklist

> **ZERO-PHI & ANONYMOUS AUDITING DIRECTIVE**:
> - All accessibility testing must be conducted using **synthetic personas and fictional test data**.
> - Do **NOT** input real personal health records or identify real patients.
> - Record auditor notes using anonymized Auditor / Tester Codes (e.g., `AUD-01`, `P08`).

---

## 1. Overview & Standard

This checklist provides a structured protocol for self-auditing SafeSteps Level 3 against **WCAG 2.1 Level AA** standards. SafeSteps is a clinical-facing and patient-facing health application; accessibility is therefore a **vital safety requirement**, particularly during high-stress health episodes and emergency triage.

### Required Testing Environments
- **Keyboard-Only**: Desktop Chrome / Firefox (No mouse, trackpad, or touch screen).
- **Desktop Screen Readers**:
  - **NVDA** (Windows + Firefox/Chrome)
  - **VoiceOver** (macOS + Safari)
- **Mobile Screen Readers**:
  - **TalkBack** (Android + Chrome)
  - **VoiceOver** (iOS + Safari)

---

## 2. Accessibility Verification Checklist

### Category A: Keyboard Navigation & Focus Management

| Check # | Verification Criterion | WCAG Criteria | Test Procedure | Pass / Fail | Notes |
| :---: | :--- | :--- | :--- | :---: | :--- |
| **A.1** | **All Elements Reachable** | 2.1.1 (Level A) | Press `Tab` through entire page. Verify every interactive button, input, link, dropdown, and checkbox is reachable. | [ ] | |
| **A.2** | **Logical Tab Order** | 2.4.3 (Level A) | Verify tab sequence mirrors the visual reading order (left-to-right, top-to-bottom) without jumping erratically. | [ ] | |
| **A.3** | **High-Contrast Focus Indicator** | 2.4.7 (Level AA) | Check that focused elements display a visible outline or focus ring (minimum 3:1 contrast against adjacent background). No `outline: none` without replacement. | [ ] | |
| **A.4** | **No Keyboard Traps** | 2.1.2 (Level A) | Ensure user can navigate into AND out of all components (cards, chat list, dropdowns) using standard keys (`Tab`, `Shift+Tab`, `Arrow keys`, `Esc`). | [ ] | |
| **A.5** | **Modal & Drawer Focus Trapping** | 2.4.3 (Level A) | Open settings modal / audio drawer. Verify focus moves immediately inside. `Tab` must cycle only within modal. Pressing `Esc` must close modal and restore focus to trigger button. | [ ] | |
| **A.6** | **Skip to Content Link** | 2.4.1 (Level A) | Press `Tab` on initial page load. A visible "Skip to main content" link must appear and move focus directly past the navigation bar to `<main>`. | [ ] | |

---

### Category B: Screen Reader Semantics & ARIA

| Check # | Verification Criterion | WCAG Criteria | Test Procedure | Pass / Fail | Notes |
| :---: | :--- | :--- | :--- | :---: | :--- |
| **B.1** | **Landmark Regions** | 1.3.1 (Level A) | Verify HTML5 landmarks exist: `<header>`, `<nav>`, `<main>`, `<footer>`, `<aside>`. Screen reader landmark navigation (NVDA: `D` key) should jump cleanly. | [ ] | |
| **B.2** | **Heading Hierarchy** | 1.3.1 (Level A) | Check page headings (`<h1>` through `<h6>`). Exactly one `<h1>` per page. No skipped levels (e.g., `<h1>` directly to `<h3>`). Screen reader `H` key navigation flows logically. | [ ] | |
| **B.3** | **Descriptive Button & Link Names** | 4.1.2 (Level A) | Verify icon-only buttons have descriptive `aria-label`s (e.g., `<button aria-label="Start voice input">`, `<button aria-label="Delete medication">`). No "Click here" or unlabelled icons. | [ ] | |
| **B.4** | **Chat Live Regions** | 4.1.3 (Level AA) | When assistant streams or completes a response, verify screen reader announces new content via `aria-live="polite"` without interrupting user speech. | [ ] | |
| **B.5** | **Emergency Alerts Announcement** | 4.1.3 (Level AA) | When high-risk emergency triage triggers, verify the warning banner uses `role="alert"` (or `aria-live="assertive"`), causing immediate announcement by screen reader. | [ ] | |
| **B.6** | **Decorative Images Hidden** | 1.1.1 (Level A) | Visual flourishes, icons next to text, and background illustrations must have `aria-hidden="true"` or empty `alt=""`. Informative icons have accessible text. | [ ] | |

---

### Category C: Charts, Data Visualizations & Visual Alternatives

| Check # | Verification Criterion | WCAG Criteria | Test Procedure | Pass / Fail | Notes |
| :---: | :--- | :--- | :--- | :---: | :--- |
| **C.1** | **Chart Text Alternative** | 1.1.1 (Level A) | Inspect Blood Pressure / Health Trends chart. A plain-text summary sentence must precede the chart (e.g., *"3-day average: 138/88 mmHg, Stage 1"*). | [ ] | |
| **C.2** | **Data Table Alternative Toggle** | 1.1.1, 1.3.1 | Verify a toggle button exists: *"Show data table"*. Expanding it renders an accessible HTML `<table>` with `<th>` headers, allowing screen reader row/column navigation. | [ ] | |
| **C.3** | **Dual Coding (Never Color Alone)** | 1.4.1 (Level A) | Status indicators (Normal, Warning, Emergency, Severe Drug Interaction) must convey status via BOTH an icon AND written text, never color alone. | [ ] | |
| **C.4** | **Chart Tooltip Accessibility** | 2.1.1 (Level A) | If tooltips exist on chart data points, ensure they are triggerable and dismissible via keyboard or screen reader, without disappearing on cursor move. | [ ] | |

---

### Category D: Voice & Speech Recognition Interface

| Check # | Verification Criterion | WCAG Criteria | Test Procedure | Pass / Fail | Notes |
| :---: | :--- | :--- | :--- | :---: | :--- |
| **D.1** | **Microphone Toggle State** | 4.1.2 (Level A) | Inspect Voice Input button. When recording is active, it must announce `aria-pressed="true"` and label changes from *"Start voice input"* to *"Stop voice input"*. | [ ] | |
| **D.2** | **Voice Status Live Region** | 4.1.3 (Level AA) | Status messages (*"Listening..."*, *"Transcribing speech..."*, *"Audio error"*) must be in an `aria-live="polite"` status region. | [ ] | |
| **D.3** | **Keyboard Alternative Always Present** | 2.1.1 (Level A) | Every voice-enabled action (chat symptom description, check-in answers) must be 100% executable via typed text without microphone hardware. | [ ] | |
| **D.4** | **Audio Settings Modal** | 2.4.3 (Level A) | Opening audio preferences (language, model, input device) traps focus and can be configured entirely via keyboard. | [ ] | |

---

### Category E: Color, Contrast & Multilingual Typography

| Check # | Verification Criterion | WCAG Criteria | Test Procedure | Pass / Fail | Notes |
| :---: | :--- | :--- | :--- | :---: | :--- |
| **E.1** | **Body Text Contrast (4.5:1)** | 1.4.3 (Level AA) | Test all body text with Colour Contrast Analyser (CCA). Minimum contrast must be $\ge 4.5:1$ against background in Light Mode and Dark Mode. | [ ] | |
| **E.2** | **Large Text & UI Component Contrast (3:1)** | 1.4.3, 1.4.11 | Headings ($\ge 18\text{pt}$ or $14\text{pt}$ bold), input borders, button outlines, and icons must meet at least $3:1$ contrast. | [ ] | |
| **E.3** | **Multilingual Font Rendering** | 1.4.4 (Level AA) | Switch language to **Tamil (தமிழ்)** and **Hindi (हिंदी)**. Verify vowel diacritics, subscripts, and ligatures are NOT clipped or overlapping. | [ ] | |
| **E.4** | **Text Resize to 200%** | 1.4.4 (Level AA) | Zoom browser to 200% (Ctrl + Plus). Content must reflow without loss of information or overlapping text boxes. No horizontal scrolling required for reading prose. | [ ] | |

---

### Category F: Touch Targets & Motor Accessibility

| Check # | Verification Criterion | WCAG Criteria | Test Procedure | Pass / Fail | Notes |
| :---: | :--- | :--- | :--- | :--- | :--- |
| **F.1** | **Touch Target Size ($\ge 44\text{px}$)** | 2.5.5 (Level AAA / Level 3 standard) | Measure interactive elements on 390px mobile viewport. All buttons, toggles, chips, and dropdown triggers must be $\ge 44 \times 44\text{px}$ hit area. | [ ] | |
| **F.2** | **Target Separation** | 2.5.8 (Level AA) | Adjacent interactive elements (e.g., Edit and Delete icons in medication list) must have at least 8px spacing to prevent accidental mis-taps. | [ ] | |
| **F.3** | **Pointer Cancellation** | 2.5.2 (Level A) | Actions (such as deleting data or submitting reports) must trigger on the `up-event` (click), allowing user to abort by sliding pointer off target. | [ ] | |

---

### Category G: Motion & Animation Sensitivity

| Check # | Verification Criterion | WCAG Criteria | Test Procedure | Pass / Fail | Notes |
| :---: | :--- | :--- | :--- | :---: | :--- |
| **G.1** | **Respects Prefers-Reduced-Motion** | 2.3.3 (Level AAA / Best Practice) | Enable "Reduce motion" in OS settings. Verify microphone pulsing animation stops, chart transitions are instantaneous, and modal slide-ins are disabled. | [ ] | |
| **G.2** | **No Rapid Flashing ($\le 3\text{ Hz}$)** | 2.3.1 (Level A) | No UI component (loading spinner, notification badge, mic indicator) flashes more than 3 times in any 1-second period. | [ ] | |

---

## 3. Accessibility Self-Audit Execution Log Template

Use this table to record issues uncovered during hands-on screen reader and keyboard walkthroughs:

```markdown
### Screen Reader & Keyboard Walkthrough Log

- **Auditor Code**: AUD-01 (Screen Reader Evaluation)
- **Assistive Technology**: NVDA 2024.1 / Chrome 131 on Windows 11
- **Language Tested**: English, Tamil, Hindi

| Screen / Flow | Check ID | Issue Observed | Severity | Remediation Required |
| :--- | :---: | :--- | :---: | :--- |
| `/trends` | C.2 | Data table toggle was collapsed by default without indicating row count. | Minor | Add aria-expanded="false" and label: "Show blood pressure data table (3 readings)". |
| `/medications` | F.1 | Unit selection dropdown touch target measured 36px on mobile view. | Major | Increase padding to achieve min-h-[44px]. |
| `/chat` | D.1 | Microphone button announced "mic" instead of "Start voice input". | Minor | Set aria-label="Start voice input" and aria-pressed. |
| `/emergency` | B.5 | Emergency alert banner announced immediately upon redirect. | PASS | Verified role="alert" functions correctly. |
| `/settings` | A.5 | Delete confirmation dialog trapped keyboard focus and closed on Esc. | PASS | Verified focus returned to Delete Data trigger button. |
```

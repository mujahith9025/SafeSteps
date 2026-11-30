# SafeSteps Usability Findings & Interview Protocol

> **CONFIDENTIALITY & ETHICAL RESEARCH DIRECTIVE**:
> - All participant notes, quotes, and observations must be recorded **anonymously** using Participant Codes (`P01`–`P10`).
> - **ZERO REAL HEALTH DATA**: Under no circumstances should participants' actual medical histories, conditions, or real names be documented in this report.
> - All evaluations are conducted against synthetic test personas.

---

## 1. Post-Test Semi-Structured Interview Protocol (5–7 Minutes)

Administered immediately following the System Usability Scale (SUS) questionnaire.

| # | Question Focus | Facilitator Interview Prompt |
| :-: | :--- | :--- |
| **Q1** | **Overall Experience** | *"In two or three words, how would you describe your experience using SafeSteps today?"* |
| **Q2** | **Safety & Emergency Clarity** | *"When you entered the chest pain symptoms, how clear was it that the app was directing you to emergency care? Did anything cause panic or confusion?"* |
| **Q3** | **Medication & Interactions** | *"When you added Ibuprofen while already taking Aspirin, how did you interpret the interaction alert? Did you feel confident knowing what to do next?"* |
| **Q4** | **Language & Cultural Nuance** | *(If tested in Tamil, Hindi, or bilingual mode)*: *"How natural and comfortable was the language? Did any medical terms feel overly robotic or difficult to understand?"* |
| **Q5** | **Data Comprehension & Trends** | *"When logging your blood pressure readings, what was easier to interpret: the visual chart, the written summary sentence, or the data table?"* |
| **Q6** | **Privacy & Deletion Transparency**| *"How comfortable did you feel about how your data is handled, and how clear was the option to delete your data?"* |
| **Q7** | **Single Biggest Friction Point** | *"If you could change one thing in the application to make it friendlier or easier for you or an elderly family member, what would it be?"* |

---

## 2. Usability Severity Rating Scale (Nielsen Norman Group)

Every observed issue must be classified using the standard 4-point severity index:

| Severity Level | Designation | Impact Definition | Action Required |
| :-: | :--- | :--- | :--- |
| **Severity 4** | **Critical** | Catastrophic blocker. User cannot complete the task, experiences severe clinical misguidance, or safety hazard (e.g., missed emergency alert). | Fix immediately before release. |
| **Severity 3** | **Major** | Severe friction. User struggles significantly, experiences high cognitive load, or requires external facilitator intervention to proceed. | High priority; address in current sprint. |
| **Severity 2** | **Minor** | Moderate inconvenience. User completes task with noticeable delay, slight confusion, or workaround. | Medium priority; polish pass. |
| **Severity 1** | **Cosmetic** | Minor aesthetic or typographical issue. Does not impede task completion (e.g., alignment, slight wording preference). | Low priority; backlog. |

---

## 3. Executive Usability Summary Template

*(Populate this section with aggregated cohort metrics after conducting testing with 8–10 participants).*

```markdown
### Cohort Usability Scorecard
- **Evaluation Period**: [Date Range, e.g., November 2026]
- **Cohort Size**: N = 10 Participants (Ages 22–78; Low to High Tech Comfort; EN, TA, HI)
- **Overall Task Completion Rate**: [e.g., 92.5% (74 / 80 tasks successful)]
- **Average System Usability Scale (SUS) Score**: [e.g., 81.75 / 100 (Grade A - Excellent)]
- **Average Time to Complete Emergency Triage**: [e.g., 24.2 seconds]
- **Zero-PHI Compliance**: 100% verified (Zero real patient records collected)
```

---

## 4. Top 5 Usability Problems & Remediation Matrix

Use this standardized table to report the top 5 usability issues identified during testing:

| # | Usability Problem Summary | Severity | Affected Area / Task | Participant Evidence & Frequency | Root Cause Analysis | Proposed Engineering / Design Fix | Status |
| :-: | :--- | :-: | :--- | :--- | :--- | :--- | :-: |
| **1** | **Medication Dosage Unit Dropdown Confusion on Touch Devices** | **Major (Sev 3)** | Medication Form / Task 3 | 4 of 10 users (`P02`, `P04`, `P07`, `P10`) tapped unit dropdown repeatedly without opening options. | Native HTML select had 32px touch target with small chevron, failing 44px touch guideline on mobile. | Enlarge touch area to $\ge 48\text{px}$, convert dropdown to native iOS/Android sheet picker or enlarged pill selector. | In Progress |
| **2** | **Blood Pressure Systolic/Diastolic Input Field Ambiguity** | **Major (Sev 3)** | Health Logging / Task 4 | 3 of 10 users (`P02`, `P04`, `P06`) hesitated or swapped systolic and diastolic values. | Separate unlabelled numerical boxes lacked visual blood pressure meter metaphor and instant validation feedback. | Add explicit inline helper text (e.g., "Top Number / Systolic", "Bottom Number / Diastolic") with immediate stage badge preview. | Open |
| **3** | **Mobile Document Upload Visibility for Elderly Users** | **Major (Sev 3)** | Chat Upload / Task 5 | 2 of 10 users (`P02`, `P04`) could not find document upload icon on small viewports. | Paperclip icon had subtle gray-400 stroke contrast and no accompanying text label on mobile header/footer. | Add explicit "Attach Lab Report" text pill alongside icon; increase icon contrast ratio to 4.5:1. | Open |
| **4** | **Chart Trend Lines Difficult to Interpret Without Data Table** | **Minor (Sev 2)** | Trends Page / Task 4 | 5 of 10 users (`P02`, `P04`, `P06`, `P07`, `P10`) ignored SVG chart and looked for written words. | Recharts graph axes were compact on mobile; hover tooltips were unavailable on touch screens without tapping exact data dot. | Make the text summary sentence sticky above the chart; default to high-contrast data table toggle for users with reduced motion or large text preferences. | Open |
| **5** | **Tamil Font Size on Secondary Buttons** | **Minor (Sev 2)** | Settings & Language / Task 6 | 3 of 10 users (`P02`, `P05`, `P07`) noted Tamil subscript glyphs (உ, ூ) appeared clipped in compact buttons. | Standard line-height (1.25) truncated Indic script vowel markers in 12px secondary buttons. | Set Tamil/Indic typography line-height to minimum 1.5 with `text-sm` (14px) minimum font size across all interactive components. | Open |

---

## 5. Detailed Problem Deep-Dive Templates

### Finding USAB-01: Medication Dosage Unit Dropdown on Touch Devices
- **Severity**: Major (Severity 3)
- **Primary Tasks Affected**: Task 3 (Add a medicine and check interaction)
- **User Observations**:
  - `P02` (Age 68, Tablet): *"I tapped the 'mg' box three times, but it kept clicking the whole background instead."*
  - `P04` (Age 74, Tremor): *"The little arrow is very tiny. My finger covers the whole box."*
- **Heuristic Violated**: Nielsen #7: Flexibility and efficiency of use / WCAG 2.5.5: Target Size.
- **Proposed Solution**:
  1. Increase the minimum hit area of the unit selector to `48px x 48px`.
  2. Implement quick-select medication pills (e.g., `[ 75 mg ]`, `[ 100 mg ]`, `[ 400 mg ]`, `[ 500 mg ]`).
  3. Ensure active focus ring has 3px high-contrast outline.

---

### Finding USAB-02: Blood Pressure Systolic/Diastolic Input Ambiguity
- **Severity**: Major (Severity 3)
- **Primary Tasks Affected**: Task 4 (Add 3 blood pressure readings)
- **User Observations**:
  - `P02`: *"Which one goes first? The big number or the small number?"*
  - `P06`: *"In our clinic they call it 120 over 80. Here I see two boxes side by side and wasn't sure if the slash was needed."*
- **Heuristic Violated**: Nielsen #2: Match between system and the real world.
- **Proposed Solution**:
  1. Add a clear visual notation: `[ Systolic (Upper) ] / [ Diastolic (Lower) ] mmHg`.
  2. Provide live category feedback badge as typing occurs (e.g., `Normal (< 120/80)`, `Stage 1 (130-139 / 80-89)`).
  3. Sanity check validation: if Systolic < Diastolic, display friendly inline warning: *"Did you mean Systolic 138 / Diastolic 88?"*

---

### Finding USAB-03: Mobile Document Upload Visibility
- **Severity**: Major (Severity 3)
- **Primary Tasks Affected**: Task 5 (Upload synthetic lab report)
- **User Observations**:
  - `P02`: *"I see the microphone and the keyboard, but where do I send the doctor's paper?"*
  - `P07`: *"The paperclip is gray. I thought it was disabled."*
- **Heuristic Violated**: Nielsen #6: Recognition rather than recall / WCAG 1.4.3: Contrast (Minimum).
- **Proposed Solution**:
  1. Update paperclip button styling with an accessible border and text label on initial consultation state (`[ 📎 Upload Lab Report ]`).
  2. Increase contrast from `#9CA3AF` (gray-400) to `#374151` (gray-700).

---

### Finding USAB-04: Chart Trend Lines vs. Text Alternatives
- **Severity**: Minor (Severity 2)
- **Primary Tasks Affected**: Task 4 (Review blood pressure summary)
- **User Observations**:
  - `P04`: *"The lines are nice for doctors, but I just want to know if my pressure is going up or down."*
  - `P08` (Screen Reader): *"Table toggle worked great. The text sentence 'Your average blood pressure over 3 days is 138/88 mmHg (Stage 1)' gave me what I needed in one sentence."*
- **Heuristic Violated**: Nielsen #8: Aesthetic and minimalist design / WCAG 1.1.1: Non-text Content.
- **Proposed Solution**:
  1. Elevate the automated clinical summary sentence to the top of the Trends card.
  2. Add prominent segmented control: `[ 📈 Chart View ] | [ 📋 Table View ]`.

---

### Finding USAB-05: Indic/Tamil Font Clipping in Compact Elements
- **Severity**: Minor (Severity 2)
- **Primary Tasks Affected**: Task 6 (Language switching to Tamil)
- **User Observations**:
  - `P05`: *"The Tamil letters look a bit squished at the bottom in the buttons."*
- **Heuristic Violated**: Nielsen #4: Consistency and standards / WCAG 1.4.4: Resize Text.
- **Proposed Solution**:
  1. In `src/app/globals.css` and typography rules, set `.font-tamil` line-height to `leading-relaxed` (1.625) and ensure button padding accommodates ascenders and descenders.

---

## 6. Action Plan & Sign-Off

| Priority | Issue Code | Remediation Target | Engineering Owner | Verification Date |
| :-: | :--- | :--- | :--- | :--- |
| **P0** | USAB-01 | Enlarge unit selector touch targets to 48px | Frontend Engineer | Next Sprint |
| **P0** | USAB-02 | Add BP helper text and instant category preview | Frontend Engineer | Next Sprint |
| **P1** | USAB-03 | High-contrast upload button with text label | Design / Frontend | Next Sprint |
| **P1** | USAB-04 | Default summary sentence and toggleable data table | Frontend Engineer | Next Sprint |
| **P2** | USAB-05 | Fix Tamil glyph line-height in compact buttons | i18n / CSS Lead | Next Sprint |

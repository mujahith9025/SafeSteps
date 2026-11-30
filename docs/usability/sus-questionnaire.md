# System Usability Scale (SUS) Questionnaire

> **INSTRUCTION FOR RESEARCHERS**:
> - Record **ONLY** the Participant Code (e.g., `P01`). Do **NOT** record the participant's name, contact details, or any personal health data.
> - Hand this questionnaire to the participant immediately after completing Task 8.
> - Ask the participant to record their immediate reaction to each statement without overthinking. Every statement must have exactly one response selected (1 through 5).

---

```
================================================================================
                      SAFESTEPS SYSTEM USABILITY SCALE (SUS)
================================================================================
Participant Code: P______                         Date: ________________________
Evaluation Session: Level 3 Patient Experience    Device Used: _________________

Instructions:
For each of the 10 statements below, please mark one box (1 to 5) that best reflects
your immediate personal reaction to the SafeSteps application you just tested.

Scale:
  1 = Strongly Disagree (SD)
  2 = Disagree (D)
  3 = Neutral (N)
  4 = Agree (A)
  5 = Strongly Agree (SA)

--------------------------------------------------------------------------------
Statements                                               1    2    3    4    5
                                                        SD    D    N    A   SA
--------------------------------------------------------------------------------
1.  I think that I would like to use this system        [ ]  [ ]  [ ]  [ ]  [ ]
    frequently.

2.  I found the system unnecessarily complex.           [ ]  [ ]  [ ]  [ ]  [ ]

3.  I thought the system was easy to use.               [ ]  [ ]  [ ]  [ ]  [ ]

4.  I think that I would need the support of a          [ ]  [ ]  [ ]  [ ]  [ ]
    technical person to be able to use this system.

5.  I found the various functions in this system        [ ]  [ ]  [ ]  [ ]  [ ]
    were well integrated.

6.  I thought there was too much inconsistency          [ ]  [ ]  [ ]  [ ]  [ ]
    in this system.

7.  I would imagine that most people would learn        [ ]  [ ]  [ ]  [ ]  [ ]
    to use this system very quickly.

8.  I found the system very cumbersome to use.          [ ]  [ ]  [ ]  [ ]  [ ]

9.  I felt very confident using the system.             [ ]  [ ]  [ ]  [ ]  [ ]

10. I needed to learn a lot of things before I could    [ ]  [ ]  [ ]  [ ]  [ ]
    get going with this system.
================================================================================
```

---

## SUS Scoring Methodology & Interpretation Guide

The System Usability Scale (Brooke, 1996) is an industry-standard, validated instrument for measuring subjective usability.

### Mathematical Formula
Each item has a contribution score from $0$ to $4$:
- **Odd-numbered items (1, 3, 5, 7, 9)** (positive phrasing):
  $$\text{Contribution} = \text{Score} - 1$$
- **Even-numbered items (2, 4, 6, 8, 10)** (negative phrasing):
  $$\text{Contribution} = 5 - \text{Score}$$
- **Total Composite SUS Score (0 to 100)**:
  $$\text{SUS Score} = 2.5 \times \sum_{i=1}^{10} \text{Contribution}_i$$

---

### Benchmark Interpretation Scale (Sauro & Lewis / Bangor et al.)

| SUS Score Range | Grade | Adjective Rating | Acceptability | Percentile Rank |
| :--- | :---: | :--- | :--- | :--- |
| **84.1 – 100.0** | **A+** | Best Imaginable | Acceptable | 96th – 100th percentile |
| **80.3 – 84.0** | **A** | Excellent | Acceptable | 90th – 95th percentile |
| **74.0 – 80.2** | **B** | Good | Acceptable | 70th – 89th percentile |
| **68.0 – 73.9** | **C** | OK (Industry Average = 68) | Marginally Acceptable | 50th – 69th percentile |
| **51.0 – 67.9** | **D** | Poor | Marginally Acceptable | 15th – 49th percentile |
| **0.0 – 50.9** | **F** | Worst Imaginable | Not Acceptable | 0th – 14th percentile |

> **Note on Medical & Health Apps**:
> Health applications interacting with vulnerable patients, emergency symptoms, and medication regimens should target an average SUS score of **$\ge 78.0$ (Grade B+ to A)** to ensure minimal friction during stressful health events.

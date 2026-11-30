# SafeSteps Medication Data Verification & Governance Record

> **Notice:** STUDENT PROJECT DATA. Values must be verified against a trusted clinical reference (for example WHO Essential Medicines, national formulary, or a licensed interaction database) by a qualified person before any real use.

---

## 1. Overview & Governance Policy

This record tracks the independent clinical review and verification of all medicines and drug-drug / class-level interaction rules cataloged in SafeSteps. 

Until every entry in this record has been formally reviewed, cross-referenced, and marked `verified: true` by a credentialed clinical pharmacist or registered medical practitioner, SafeSteps displays an **"Unverified list"** notice across all medication interfaces.

### Verification Criteria Checklist:
1. **Generic Name & Spelling:** Exact spelling matches International Nonproprietary Names (INN) and Indian Pharmacopoeia (IP).
2. **Indian Brand-Name Aliases:** Popular market trade names (e.g. *Dolo 650*, *Glycomet*, *Augmentin*, *Telma*, *Pan*) accurately mapped to single active ingredients.
3. **No Dosing Information:** Zero dosage strengths (e.g., mg, mcg, ml) or frequencies (e.g., daily, twice daily) present in reference data.
4. **Special Cautions:** Clinical contraindications and warnings aligned with national formularies (e.g., pregnancy, severe liver/kidney impairment, peptic ulcer, asthma).
5. **Interaction Acuity:** Interaction severity levels (`serious`, `caution`, `info`) and explanations verified against BNF 85 or WHO Model Formulary.
6. **Non-Directive Action:** Recommendations always advise consulting a pharmacist or doctor and **never** instruct the patient to discontinue or alter prescribed medication independently.

---

## 2. Clinical Verification Audit Table

| Entry / ID | Type | Source Reference | Verified By | Date | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Paracetamol** (`paracetamol`) | Medicine | WHO Model List of Essential Medicines (EML) | *Pending User Review* | — | `Unverified` (false) |
| **Ibuprofen** (`ibuprofen`) | Medicine | British National Formulary (BNF 85) | *Pending User Review* | — | `Unverified` (false) |
| **Diclofenac** (`diclofenac`) | Medicine | National Formulary of India (NFI) | *Pending User Review* | — | `Unverified` (false) |
| **Aceclofenac** (`aceclofenac`) | Medicine | Indian Pharmacopoeia / NFI | *Pending User Review* | — | `Unverified` (false) |
| **Naproxen** (`naproxen`) | Medicine | BNF 85 | *Pending User Review* | — | `Unverified` (false) |
| **Mefenamic Acid** (`mefenamic-acid`) | Medicine | BNF 85 / NFI | *Pending User Review* | — | `Unverified` (false) |
| **Aspirin** (`aspirin`) | Medicine | WHO Model List / BNF 85 | *Pending User Review* | — | `Unverified` (false) |
| **Tramadol** (`tramadol`) | Medicine | BNF 85 / NFI | *Pending User Review* | — | `Unverified` (false) |
| **Metformin** (`metformin`) | Medicine | WHO EML / ADA Guidelines | *Pending User Review* | — | `Unverified` (false) |
| **Glimepiride** (`glimepiride`) | Medicine | BNF 85 / NFI | *Pending User Review* | — | `Unverified` (false) |
| **Gliclazide** (`gliclazide`) | Medicine | BNF 85 | *Pending User Review* | — | `Unverified` (false) |
| **Sitagliptin** (`sitagliptin`) | Medicine | BNF 85 | *Pending User Review* | — | `Unverified` (false) |
| **Vildagliptin** (`vildagliptin`) | Medicine | BNF 85 / NFI | *Pending User Review* | — | `Unverified` (false) |
| **Dapagliflozin** (`dapagliflozin`) | Medicine | BNF 85 / NICE TA775 | *Pending User Review* | — | `Unverified` (false) |
| **Empagliflozin** (`empagliflozin`) | Medicine | BNF 85 / NICE TA390 | *Pending User Review* | — | `Unverified` (false) |
| **Levothyroxine** (`levothyroxine`) | Medicine | British Thyroid Association / BNF 85 | *Pending User Review* | — | `Unverified` (false) |
| **Telmisartan** (`telmisartan`) | Medicine | BNF 85 / NFI | *Pending User Review* | — | `Unverified` (false) |
| **Losartan** (`losartan`) | Medicine | WHO EML / BNF 85 | *Pending User Review* | — | `Unverified` (false) |
| **Olmesartan** (`olmesartan`) | Medicine | BNF 85 | *Pending User Review* | — | `Unverified` (false) |
| **Ramipril** (`ramipril`) | Medicine | BNF 85 / NICE NG136 | *Pending User Review* | — | `Unverified` (false) |
| **Enalapril** (`enalapril`) | Medicine | WHO EML / BNF 85 | *Pending User Review* | — | `Unverified` (false) |
| **Amlodipine** (`amlodipine`) | Medicine | WHO EML / BNF 85 | *Pending User Review* | — | `Unverified` (false) |
| **Cilnidipine** (`cilnidipine`) | Medicine | Indian Pharmacopoeia / JNC 8 | *Pending User Review* | — | `Unverified` (false) |
| **Atenolol** (`atenolol`) | Medicine | BNF 85 | *Pending User Review* | — | `Unverified` (false) |
| **Metoprolol** (`metoprolol`) | Medicine | BNF 85 / AHA Heart Failure Guidelines | *Pending User Review* | — | `Unverified` (false) |
| **Bisoprolol** (`bisoprolol`) | Medicine | BNF 85 / NICE NG106 | *Pending User Review* | — | `Unverified` (false) |
| **Propranolol** (`propranolol`) | Medicine | WHO EML / BNF 85 | *Pending User Review* | — | `Unverified` (false) |
| **Furosemide** (`furosemide`) | Medicine | WHO EML / BNF 85 | *Pending User Review* | — | `Unverified` (false) |
| **Hydrochlorothiazide** (`hydrochlorothiazide`) | Medicine | WHO EML / BNF 85 | *Pending User Review* | — | `Unverified` (false) |
| **Spironolactone** (`spironolactone`) | Medicine | WHO EML / BNF 85 | *Pending User Review* | — | `Unverified` (false) |
| **Nitroglycerin** (`nitroglycerin`) | Medicine | WHO EML / BNF 85 | *Pending User Review* | — | `Unverified` (false) |
| **Atorvastatin** (`atorvastatin`) | Medicine | WHO EML / BNF 85 | *Pending User Review* | — | `Unverified` (false) |
| **Rosuvastatin** (`rosuvastatin`) | Medicine | BNF 85 | *Pending User Review* | — | `Unverified` (false) |
| **Fenofibrate** (`fenofibrate`) | Medicine | BNF 85 | *Pending User Review* | — | `Unverified` (false) |
| **Pantoprazole** (`pantoprazole`) | Medicine | BNF 85 / NFI | *Pending User Review* | — | `Unverified` (false) |
| **Omeprazole** (`omeprazole`) | Medicine | WHO EML / BNF 85 | *Pending User Review* | — | `Unverified` (false) |
| **Rabeprazole** (`rabeprazole`) | Medicine | BNF 85 / NFI | *Pending User Review* | — | `Unverified` (false) |
| **Esomeprazole** (`esomeprazole`) | Medicine | BNF 85 | *Pending User Review* | — | `Unverified` (false) |
| **Ranitidine** (`ranitidine`) | Medicine | BNF 85 | *Pending User Review* | — | `Unverified` (false) |
| **Famotidine** (`famotidine`) | Medicine | BNF 85 | *Pending User Review* | — | `Unverified` (false) |
| **Domperidone** (`domperidone`) | Medicine | MHRA Safety Alerts / BNF 85 | *Pending User Review* | — | `Unverified` (false) |
| **Ondansetron** (`ondansetron`) | Medicine | WHO EML / BNF 85 | *Pending User Review* | — | `Unverified` (false) |
| **Amoxicillin** (`amoxicillin`) | Medicine | WHO EML / BNF 85 | *Pending User Review* | — | `Unverified` (false) |
| **Amoxicillin-Clavulanate** (`amoxicillin-clavulanate`) | Medicine | WHO EML / BNF 85 | *Pending User Review* | — | `Unverified` (false) |
| **Azithromycin** (`azithromycin`) | Medicine | WHO EML / BNF 85 | *Pending User Review* | — | `Unverified` (false) |
| **Ciprofloxacin** (`ciprofloxacin`) | Medicine | WHO EML / BNF 85 | *Pending User Review* | — | `Unverified` (false) |
| **Levofloxacin** (`levofloxacin`) | Medicine | BNF 85 | *Pending User Review* | — | `Unverified` (false) |
| **Ofloxacin** (`ofloxacin`) | Medicine | BNF 85 / NFI | *Pending User Review* | — | `Unverified` (false) |
| **Cefixime** (`cefixime`) | Medicine | WHO EML / BNF 85 | *Pending User Review* | — | `Unverified` (false) |
| **Cefuroxime** (`cefuroxime`) | Medicine | BNF 85 | *Pending User Review* | — | `Unverified` (false) |
| **Doxycycline** (`doxycycline`) | Medicine | WHO EML / BNF 85 | *Pending User Review* | — | `Unverified` (false) |
| **Metronidazole** (`metronidazole`) | Medicine | WHO EML / BNF 85 | *Pending User Review* | — | `Unverified` (false) |
| **Fluconazole** (`fluconazole`) | Medicine | WHO EML / BNF 85 | *Pending User Review* | — | `Unverified` (false) |
| **Cetirizine** (`cetirizine`) | Medicine | BNF 85 / NFI | *Pending User Review* | — | `Unverified` (false) |
| **Levocetirizine** (`levocetirizine`) | Medicine | BNF 85 / NFI | *Pending User Review* | — | `Unverified` (false) |
| **Fexofenadine** (`fexofenadine`) | Medicine | BNF 85 | *Pending User Review* | — | `Unverified` (false) |
| **Montelukast** (`montelukast`) | Medicine | BNF 85 / FDA Drug Safety | *Pending User Review* | — | `Unverified` (false) |
| **Salbutamol** (`salbutamol`) | Medicine | WHO EML / BNF 85 | *Pending User Review* | — | `Unverified` (false) |
| **Budesonide** (`budesonide`) | Medicine | WHO EML / BNF 85 | *Pending User Review* | — | `Unverified` (false) |
| **Prednisolone** (`prednisolone`) | Medicine | WHO EML / BNF 85 | *Pending User Review* | — | `Unverified` (false) |
| **Warfarin** (`warfarin`) | Medicine | WHO EML / BNF 85 | *Pending User Review* | — | `Unverified` (false) |
| **Acenocoumarol** (`acenocoumarol`) | Medicine | BNF 85 / NFI | *Pending User Review* | — | `Unverified` (false) |
| **Clopidogrel** (`clopidogrel`) | Medicine | WHO EML / BNF 85 | *Pending User Review* | — | `Unverified` (false) |
| **Alprazolam** (`alprazolam`) | Medicine | BNF 85 / NFI | *Pending User Review* | — | `Unverified` (false) |
| **Clonazepam** (`clonazepam`) | Medicine | BNF 85 / NFI | *Pending User Review* | — | `Unverified` (false) |
| **Escitalopram** (`escitalopram`) | Medicine | BNF 85 | *Pending User Review* | — | `Unverified` (false) |
| **Sertraline** (`sertraline`) | Medicine | WHO EML / BNF 85 | *Pending User Review* | — | `Unverified` (false) |
| **Methotrexate** (`methotrexate`) | Medicine | WHO EML / BNF 85 | *Pending User Review* | — | `Unverified` (false) |
| **Allopurinol** (`allopurinol`) | Medicine | WHO EML / BNF 85 | *Pending User Review* | — | `Unverified` (false) |
| **Sildenafil** (`sildenafil`) | Medicine | BNF 85 | *Pending User Review* | — | `Unverified` (false) |
| **Potassium Chloride** (`potassium-chloride`) | Medicine | WHO EML / BNF 85 | *Pending User Review* | — | `Unverified` (false) |
| **NSAID + Anticoagulant Rule** (`nsaid-anticoagulant-class`) | Interaction Rule | BNF 85 / Stockley's Drug Interactions | *Pending User Review* | — | `Unverified` (false) |
| **Ibuprofen + Warfarin** (`ibuprofen-warfarin`) | Interaction Rule | NHS Guide / BNF 85 | *Pending User Review* | — | `Unverified` (false) |
| **Aspirin + Warfarin** (`aspirin-warfarin`) | Interaction Rule | BNF 85 / AHA Guidelines | *Pending User Review* | — | `Unverified` (false) |
| **Clopidogrel + Omeprazole** (`clopidogrel-omeprazole`) | Interaction Rule | MHRA Drug Safety Alert / FDA | *Pending User Review* | — | `Unverified` (false) |
| **ACE + Potassium Rule** (`ace-potassium-class`) | Interaction Rule | BNF 85 / Stockley's | *Pending User Review* | — | `Unverified` (false) |
| **Enalapril + Potassium Chloride** (`enalapril-potassium-chloride`) | Interaction Rule | NHS Guide / BNF 85 | *Pending User Review* | — | `Unverified` (false) |
| **Telmisartan + Spironolactone** (`telmisartan-spironolactone`) | Interaction Rule | BNF 85 | *Pending User Review* | — | `Unverified` (false) |
| **ARB + ACE Dual Blockade** (`arb-ace-dual-blockade`) | Interaction Rule | EMA Scientific Referral Review | *Pending User Review* | — | `Unverified` (false) |
| **Metformin + Alcohol** (`metformin-alcohol`) | Interaction Rule | BNF 85 / ADA Standards of Care | *Pending User Review* | — | `Unverified` (false) |
| **Ciprofloxacin + Antacids** (`ciprofloxacin-antacid-chelation`) | Interaction Rule | FDA Prescribing Information | *Pending User Review* | — | `Unverified` (false) |
| **Sertraline + Tramadol** (`sertraline-tramadol`) | Interaction Rule | NICE CKS / FDA Black Box Alert | *Pending User Review* | — | `Unverified` (false) |
| **Azithromycin + Ondansetron** (`azithromycin-ondansetron`) | Interaction Rule | CredibleMeds QT Registry | *Pending User Review* | — | `Unverified` (false) |
| **Sildenafil + Nitroglycerin** (`sildenafil-nitroglycerin`) | Interaction Rule | AHA / ACC Scientific Statement | *Pending User Review* | — | `Unverified` (false) |
| **Methotrexate + NSAIDs** (`methotrexate-ibuprofen`) | Interaction Rule | BNF 85 / WHO Formulary | *Pending User Review* | — | `Unverified` (false) |
| **Atenolol + Verapamil/Diltiazem** (`atenolol-verapamil-diltiazem`) | Interaction Rule | BNF 85 | *Pending User Review* | — | `Unverified` (false) |
| **Levothyroxine + Calcium/Iron** (`levothyroxine-calcium-iron`) | Interaction Rule | British Thyroid Association | *Pending User Review* | — | `Unverified` (false) |
| **Allopurinol + Azathioprine** (`allopurinol-azathioprine`) | Interaction Rule | BNF 85 / Stockley's | *Pending User Review* | — | `Unverified` (false) |
| **Lithium + NSAIDs** (`lithium-ibuprofen`) | Interaction Rule | NICE CG185 / BNF 85 | *Pending User Review* | — | `Unverified` (false) |
| **Warfarin + Azoles** (`warfarin-fluconazole`) | Interaction Rule | BNF 85 / CHEST Guidelines | *Pending User Review* | — | `Unverified` (false) |
| **Digoxin + Amiodarone** (`digoxin-amiodarone`) | Interaction Rule | BNF 85 / ESC Guidelines | *Pending User Review* | — | `Unverified` (false) |
| **Paracetamol Duplicate Therapy** (`paracetamol-duplicate-therapy`) | Interaction Rule | MHRA Drug Safety Guidance | *Pending User Review* | — | `Unverified` (false) |
| **Dual NSAID Duplicate Therapy** (`nsaid-nsaid-duplicate-therapy`) | Interaction Rule | NICE CKS / BNF 85 | *Pending User Review* | — | `Unverified` (false) |
| **Benzodiazepines + Opioids** (`alprazolam-tramadol`) | Interaction Rule | FDA Black Box Warning / BNF 85 | *Pending User Review* | — | `Unverified` (false) |
| **Prednisolone + NSAIDs** (`prednisolone-ibuprofen`) | Interaction Rule | BNF 85 / NICE CKS | *Pending User Review* | — | `Unverified` (false) |
| **Sulfonylurea + Azoles** (`glimepiride-fluconazole`) | Interaction Rule | BNF 85 / Stockley's | *Pending User Review* | — | `Unverified` (false) |
| **Ciprofloxacin + Theophylline** (`ciprofloxacin-theophylline`) | Interaction Rule | BNF 85 | *Pending User Review* | — | `Unverified` (false) |

---

## 3. UI Presentation of Unverified Data

Whenever any entry in `medicines.ts` or `interactions.ts` has `verified: false`, the helper `hasUnverifiedMedicationData()` returns `true`. The UI will display a prominent notice:

> ⚠️ **Unverified Medication Reference Notice:**  
> The medication knowledge base contains student project reference data that has not yet undergone formal clinical sign-off. Do not use for patient management or self-treatment decisions without direct clinical review by a licensed healthcare professional.

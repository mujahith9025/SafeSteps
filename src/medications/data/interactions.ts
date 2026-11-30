// STUDENT PROJECT DATA. Values must be verified against a trusted reference (for example WHO Essential Medicines, national formulary, or a licensed interaction database) by a qualified person before any real use.

import { InteractionRule } from '../types'

/**
 * Catalog of known medication interaction rules, pair-level interactions, and class-level rules.
 * All recommended actions use "ask your pharmacist or doctor" language and NEVER advise stopping medication.
 */
export const INTERACTIONS: InteractionRule[] = [
  // 1. NSAIDs + Anticoagulants
  {
    id: 'nsaid-anticoagulant-class',
    item1: 'NSAID',
    item2: 'Vitamin K Antagonist / Anticoagulant',
    isClassRule: true,
    severity: 'serious',
    explanation:
      'Combining an NSAID with a blood thinner significantly multiplies the risk of severe stomach ulcers and dangerous internal bleeding. NSAIDs damage the stomach lining while anticoagulants prevent clotting.',
    recommendedAction:
      'Consult your doctor or pharmacist promptly to discuss safer pain relief alternatives that do not thin your blood.',
    source: 'British National Formulary (BNF 85) - NSAIDs and Anticoagulants',
    sourceUrl: 'https://bnf.nice.org.uk/interactions/nsaids/',
    verified: false,
  },
  {
    id: 'ibuprofen-warfarin',
    item1: 'Ibuprofen',
    item2: 'Warfarin',
    isClassRule: false,
    severity: 'serious',
    explanation:
      'Ibuprofen irritates the stomach lining and impairs platelet aggregation, greatly increasing the risk of major gastrointestinal bleeding when taken with warfarin. Warfarin levels and clotting time may also fluctuate.',
    recommendedAction:
      'Speak to your prescribing doctor or pharmacist before taking these together; paracetamol is generally preferred for mild pain.',
    source: 'NHS Interactions Guide: Ibuprofen and Warfarin',
    sourceUrl: 'https://www.nhs.uk/medicines/ibuprofen-for-adults/taking-ibuprofen-with-other-medicines-and-herbal-supplements/',
    verified: false,
  },
  {
    id: 'diclofenac-acenocoumarol',
    item1: 'Diclofenac',
    item2: 'Acenocoumarol',
    isClassRule: false,
    severity: 'serious',
    explanation:
      'Diclofenac enhances bleeding tendencies and increases the likelihood of gastric mucosal ulceration while on acenocoumarol. Severe internal bleeding can occur.',
    recommendedAction:
      'Discuss alternative pain management options with your doctor or cardiologist immediately.',
    source: 'WHO Essential Medicines Interactions Guide',
    sourceUrl: 'https://www.who.int/groups/expert-committee-on-selection-and-use-of-essential-medicines',
    verified: false,
  },

  // 2. Antiplatelets + Anticoagulants / NSAIDs
  {
    id: 'aspirin-warfarin',
    item1: 'Aspirin',
    item2: 'Warfarin',
    isClassRule: false,
    severity: 'serious',
    explanation:
      'Taking aspirin alongside warfarin creates an additive anti-clotting effect that dramatically raises the hazard of major hemorrhage. This combination is only used under strict specialist supervision.',
    recommendedAction:
      'Contact your cardiologist or doctor to verify whether this combination is intended and to confirm bleeding monitoring protocols.',
    source: 'BNF 85 - Aspirin interactions',
    sourceUrl: 'https://bnf.nice.org.uk/interactions/aspirin/',
    verified: false,
  },
  {
    id: 'clopidogrel-ibuprofen',
    item1: 'Clopidogrel',
    item2: 'Ibuprofen',
    isClassRule: false,
    severity: 'serious',
    explanation:
      'Ibuprofen undermines platelet recovery and damages gastric mucosal defenses, elevating gastrointestinal bleeding risks in patients on clopidogrel. It may also blunt cardioprotective benefits.',
    recommendedAction:
      'Ask your doctor or pharmacist about non-NSAID analgesics or gastroprotective strategies before taking ibuprofen.',
    source: 'NICE Clinical Knowledge Summaries - Antiplatelet therapy',
    sourceUrl: 'https://cks.nice.org.uk/topics/antiplatelet-treatment/',
    verified: false,
  },
  {
    id: 'clopidogrel-omeprazole',
    item1: 'Clopidogrel',
    item2: 'Omeprazole',
    isClassRule: false,
    severity: 'caution',
    explanation:
      'Omeprazole inhibits the CYP2C19 enzyme needed to convert clopidogrel into its active blood-thinning form, reducing its ability to prevent heart attacks. This can diminish your cardiovascular protection.',
    recommendedAction:
      'Ask your doctor or pharmacist whether an alternative acid-reducing medicine such as pantoprazole or famotidine would be more appropriate.',
    source: 'MHRA Drug Safety Update - Clopidogrel and Omeprazole',
    sourceUrl: 'https://www.gov.uk/drug-safety-update/clopidogrel-and-proton-pump-inhibitors',
    verified: false,
  },

  // 3. ACE Inhibitors / ARBs + Potassium / Potassium-sparing diuretics
  {
    id: 'ace-potassium-class',
    item1: 'ACE Inhibitor',
    item2: 'Mineral / Electrolyte Supplement',
    isClassRule: true,
    severity: 'serious',
    explanation:
      'ACE inhibitors decrease potassium excretion through the kidneys, so co-administering potassium supplements can cause dangerous blood potassium spikes (hyperkalemia). Hyperkalemia can trigger life-threatening cardiac rhythm disorders.',
    recommendedAction:
      'Check with your prescribing physician before using potassium supplements or potassium-based salt substitutes.',
    source: 'BNF 85 - ACE inhibitors and Potassium',
    sourceUrl: 'https://bnf.nice.org.uk/treatment-summaries/renin-angiotensin-system-drugs/',
    verified: false,
  },
  {
    id: 'enalapril-potassium-chloride',
    item1: 'Enalapril',
    item2: 'Potassium Chloride',
    isClassRule: false,
    severity: 'serious',
    explanation:
      'Combining enalapril with potassium chloride can cause blood potassium levels to surge above safe boundaries. Elevated potassium can lead to severe heart arrhythmias and muscular weakness.',
    recommendedAction:
      'Consult your doctor or nephrologist before taking potassium tablets alongside enalapril; routine electrolyte monitoring is required.',
    source: 'NHS Medicine Guide - Enalapril Interactions',
    sourceUrl: 'https://www.nhs.uk/medicines/enalapril/',
    verified: false,
  },
  {
    id: 'telmisartan-spironolactone',
    item1: 'Telmisartan',
    item2: 'Spironolactone',
    isClassRule: false,
    severity: 'serious',
    explanation:
      'Both telmisartan and spironolactone conserve potassium in the body, leading to an additive risk of severe hyperkalemia and kidney impairment. Close serum potassium and creatinine monitoring is essential.',
    recommendedAction:
      'Speak to your cardiologist to schedule regular blood checks for potassium and kidney function while taking this combination.',
    source: 'BNF 85 - Angiotensin-II Receptor Antagonists',
    sourceUrl: 'https://bnf.nice.org.uk/interactions/angiotensin-ii-receptor-antagonists/',
    verified: false,
  },
  {
    id: 'ramipril-spironolactone',
    item1: 'Ramipril',
    item2: 'Spironolactone',
    isClassRule: false,
    severity: 'serious',
    explanation:
      'Concurrent use of ramipril and spironolactone creates a compounding risk of life-threatening hyperkalemia, especially in patients with heart failure or reduced kidney reserve.',
    recommendedAction:
      'Confirm with your physician that routine electrolyte panels are scheduled, and report any sudden palpitations or muscle cramps.',
    source: 'NICE Guidelines (NG106) - Chronic heart failure management',
    sourceUrl: 'https://www.nice.org.uk/guidance/ng106',
    verified: false,
  },
  {
    id: 'arb-ace-dual-blockade',
    item1: 'ARB (Angiotensin II Receptor Blocker)',
    item2: 'ACE Inhibitor',
    isClassRule: true,
    severity: 'serious',
    explanation:
      'Combining an ACE inhibitor with an ARB (dual renin-angiotensin blockade) increases the incidence of acute kidney injury, severe low blood pressure, and hyperkalemia without added clinical benefit.',
    recommendedAction:
      'Consult your cardiologist or general practitioner to evaluate single-agent therapy regimens.',
    source: 'EMA Safety Review - Dual Renin-Angiotensin System Blockade',
    sourceUrl: 'https://www.ema.europa.eu/en/medicines/human/referrals/renin-angiotensin-system-ras-acting-agents',
    verified: false,
  },

  // 4. Metformin + Alcohol / Contrast
  {
    id: 'metformin-alcohol',
    item1: 'Metformin',
    item2: 'Alcohol',
    isClassRule: false,
    severity: 'serious',
    explanation:
      'Excessive or acute alcohol consumption while taking metformin severely increases the risk of lactic acidosis, a rare but life-threatening metabolic condition. Alcohol impairs hepatic lactate clearance and potentiates hypoglycemia.',
    recommendedAction:
      'Ask your doctor or diabetes educator about safe limits regarding alcohol consumption while taking metformin.',
    source: 'BNF 85 - Metformin interactions',
    sourceUrl: 'https://bnf.nice.org.uk/interactions/metformin/',
    verified: false,
  },

  // 5. Fluoroquinolones / Tetracyclines + Antacids / Minerals
  {
    id: 'ciprofloxacin-antacid-chelation',
    item1: 'Ciprofloxacin',
    item2: 'Antacids / Multivalent Minerals',
    isClassRule: true,
    severity: 'caution',
    explanation:
      'Minerals such as calcium, magnesium, aluminum, and iron bind tightly to ciprofloxacin in the digestive tract, forming insoluble complexes that block antibiotic absorption. This can cause the infection treatment to fail.',
    recommendedAction:
      'Ask your pharmacist how to space these medicines; typically ciprofloxacin is taken at least 2 hours before or 4 hours after mineral-containing products.',
    source: 'FDA Prescribing Information - Ciprofloxacin Chelation',
    sourceUrl: 'https://www.accessdata.fda.gov/drugsatfda_docs/label/2016/019537s086lbl.pdf',
    verified: false,
  },
  {
    id: 'doxycycline-calcium-iron',
    item1: 'Doxycycline',
    item2: 'Antacids / Multivalent Minerals',
    isClassRule: true,
    severity: 'caution',
    explanation:
      'Iron, calcium supplements, and magnesium antacids chelate doxycycline in the stomach, reducing its blood concentrations by up to eighty percent. The antibacterial effect is substantially weakened.',
    recommendedAction:
      'Consult your pharmacist about staggering doses by at least 2 to 3 hours to allow full antibiotic absorption.',
    source: 'BNF 85 - Tetracyclines and Minerals',
    sourceUrl: 'https://bnf.nice.org.uk/interactions/tetracyclines/',
    verified: false,
  },

  // 6. Serotonergic Combinations (Serotonin Syndrome)
  {
    id: 'sertraline-tramadol',
    item1: 'Sertraline',
    item2: 'Tramadol',
    isClassRule: false,
    severity: 'serious',
    explanation:
      'Both sertraline and tramadol raise serotonin levels in the central nervous system, creating a combined risk of serotonin syndrome and seizures. Symptoms include tremors, agitation, high fever, and muscle rigidity.',
    recommendedAction:
      'Contact your prescribing physician or pharmacist to discuss non-serotonergic analgesics before taking tramadol.',
    source: 'NICE Clinical Knowledge Summaries - Serotonin Syndrome',
    sourceUrl: 'https://cks.nice.org.uk/topics/depression/management/prescribing-antidepressants/',
    verified: false,
  },
  {
    id: 'escitalopram-tramadol',
    item1: 'Escitalopram',
    item2: 'Tramadol',
    isClassRule: false,
    severity: 'serious',
    explanation:
      'Co-administering escitalopram and tramadol creates additive serotonergic toxicity and lowers the seizure threshold. This combination requires great caution and specialist guidance.',
    recommendedAction:
      'Discuss alternative pain management strategies with your doctor or pharmacist.',
    source: 'BNF 85 - Selective Serotonin Reuptake Inhibitors',
    sourceUrl: 'https://bnf.nice.org.uk/interactions/selective-serotonin-reuptake-inhibitors/',
    verified: false,
  },

  // 7. QT-Prolonging Combinations
  {
    id: 'azithromycin-ondansetron',
    item1: 'Azithromycin',
    item2: 'Ondansetron',
    isClassRule: false,
    severity: 'serious',
    explanation:
      'Both azithromycin and ondansetron can prolong the cardiac QT interval. Taking them concurrently increases the risk of ventricular cardiac arrhythmias, including Torsades de Pointes.',
    recommendedAction:
      'Seek guidance from your doctor or pharmacist to assess cardiac history and explore alternative antiemetic or antibiotic choices.',
    source: 'CredibleMeds QT Drug Interaction Registry',
    sourceUrl: 'https://www.crediblemeds.org/',
    verified: false,
  },
  {
    id: 'ciprofloxacin-ondansetron',
    item1: 'Ciprofloxacin',
    item2: 'Ondansetron',
    isClassRule: false,
    severity: 'serious',
    explanation:
      'Combining ciprofloxacin and ondansetron produces additive cardiac electrophysiological effects, increasing the potential for delayed ventricular repolarization and arrhythmia.',
    recommendedAction:
      'Ask your doctor whether an alternative antiemetic is appropriate while completing your course of ciprofloxacin.',
    source: 'BNF 85 - Quinolones and QT Prolongation',
    sourceUrl: 'https://bnf.nice.org.uk/interactions/quinolones/',
    verified: false,
  },

  // 8. Sildenafil + Nitrates (Profound Hypotension)
  {
    id: 'sildenafil-nitroglycerin',
    item1: 'Sildenafil',
    item2: 'Nitroglycerin',
    isClassRule: false,
    severity: 'serious',
    explanation:
      'Sildenafil and nitroglycerin both amplify the cyclic GMP relaxation pathway in blood vessels, triggering a sudden, catastrophic fall in blood pressure. This interaction can cause fatal circulatory collapse and heart attacks.',
    recommendedAction:
      'Do not take these medications together; contact emergency medical services or your cardiologist immediately if chest pain occurs.',
    source: 'AHA / ACC Scientific Statement on PDE5 Inhibitors and Nitrates',
    sourceUrl: 'https://www.ahajournals.org/doi/10.1161/01.cir.99.1.168',
    verified: false,
  },

  // 9. Macrolides + Statins (Rhabdomyolysis)
  {
    id: 'atorvastatin-azithromycin',
    item1: 'Atorvastatin',
    item2: 'Azithromycin',
    isClassRule: false,
    severity: 'caution',
    explanation:
      'Macrolides can alter statin hepatic metabolism and clearance, potentially increasing systemic statin exposure and elevating the risk of unexplained muscle aches or myopathy.',
    recommendedAction:
      'Consult your doctor or pharmacist if you experience unusual muscle pain, weakness, or dark urine while taking these medications.',
    source: 'BNF 85 - Statins and Macrolides',
    sourceUrl: 'https://bnf.nice.org.uk/interactions/statins/',
    verified: false,
  },

  // 10. Methotrexate + NSAIDs
  {
    id: 'methotrexate-ibuprofen',
    item1: 'Methotrexate',
    item2: 'Ibuprofen',
    isClassRule: false,
    severity: 'serious',
    explanation:
      'Ibuprofen reduces renal blood flow and competitive tubular secretion, leading to severe methotrexate accumulation in the blood. This can trigger life-threatening bone marrow suppression, severe anemia, and kidney failure.',
    recommendedAction:
      'Consult your rheumatologist or doctor immediately before taking any NSAID while on methotrexate.',
    source: 'BNF 85 - Methotrexate Interactions',
    sourceUrl: 'https://bnf.nice.org.uk/interactions/methotrexate/',
    verified: false,
  },
  {
    id: 'methotrexate-diclofenac',
    item1: 'Methotrexate',
    item2: 'Diclofenac',
    isClassRule: false,
    severity: 'serious',
    explanation:
      'Diclofenac impairs the clearance of methotrexate through the kidneys, resulting in dangerous toxic concentrations that affect blood cell production and liver health.',
    recommendedAction:
      'Ask your prescribing specialist for approved, safe analgesic regimens that do not interfere with methotrexate clearance.',
    source: 'WHO Essential Medicines Interactions - Methotrexate',
    sourceUrl: 'https://www.who.int/publications/i/item/9789240041134',
    verified: false,
  },
  {
    id: 'methotrexate-aspirin',
    item1: 'Methotrexate',
    item2: 'Aspirin',
    isClassRule: false,
    severity: 'serious',
    explanation:
      'Aspirin displaces methotrexate from plasma binding proteins and slows its elimination by the kidneys, significantly multiplying the danger of methotrexate bone marrow toxicity.',
    recommendedAction:
      'Consult your rheumatologist or doctor immediately to find safe alternatives for pain relief while taking methotrexate.',
    source: 'BNF 85 - Methotrexate Interactions',
    sourceUrl: 'https://bnf.nice.org.uk/interactions/methotrexate/',
    verified: false,
  },
  {
    id: 'nsaid-doac-class',
    item1: 'NSAID',
    item2: 'Direct Oral Anticoagulant (DOAC)',
    isClassRule: true,
    severity: 'serious',
    explanation:
      'Taking an NSAID with a direct oral blood thinner such as apixaban elevates the risk of severe gastrointestinal and internal bleeding due to combined mucosal irritation and inhibited clotting.',
    recommendedAction:
      'Consult your doctor or cardiologist before taking any NSAID to assess safer pain relief strategies that do not increase bleeding risks.',
    source: 'NICE Clinical Knowledge Summaries - Anticoagulation Oral',
    sourceUrl: 'https://cks.nice.org.uk/topics/anticoagulation-oral/',
    verified: false,
  },

  // 11. Beta Blockers + Non-Dihydropyridine Calcium Channel Blockers
  {
    id: 'atenolol-verapamil-diltiazem',
    item1: 'Atenolol',
    item2: 'Calcium Channel Blocker (Non-Dihydropyridine)',
    isClassRule: true,
    severity: 'serious',
    explanation:
      'Combining beta blockers with rate-limiting calcium channel blockers (such as verapamil or diltiazem) causes synergistic myocardial depression, profound bradycardia, and potential complete heart block.',
    recommendedAction:
      'Check with your cardiologist to ensure dual nodal-blocking therapy is monitored and intended.',
    source: 'BNF 85 - Beta-adrenoceptor blocking drugs',
    sourceUrl: 'https://bnf.nice.org.uk/interactions/beta-blockers/',
    verified: false,
  },

  // 12. Levothyroxine + Multivalent Cations (Calcium / Iron)
  {
    id: 'levothyroxine-calcium-iron',
    item1: 'Levothyroxine',
    item2: 'Antacids / Multivalent Minerals',
    isClassRule: true,
    severity: 'caution',
    explanation:
      'Calcium carbonate and iron supplements bind to levothyroxine in the stomach, dramatically decreasing its systemic absorption. This leads to persistent hypothyroidism symptoms despite taking your prescribed dose.',
    recommendedAction:
      'Ask your pharmacist about spacing these pills by at least 4 hours so your thyroid hormone can be fully absorbed.',
    source: 'British Thyroid Association Management Guidelines',
    sourceUrl: 'https://www.british-thyroid-association.org/',
    verified: false,
  },

  // 13. Allopurinol + Azathioprine
  {
    id: 'allopurinol-azathioprine',
    item1: 'Allopurinol',
    item2: 'Azathioprine',
    isClassRule: false,
    severity: 'serious',
    explanation:
      'Allopurinol potently inhibits xanthine oxidase, the key enzyme responsible for inactivating azathioprine, leading to severe accumulation of cytotoxic metabolites and lethal bone marrow depression.',
    recommendedAction:
      'Consult your prescribing physician immediately; dose reductions of up to seventy-five percent are required under specialist supervision.',
    source: 'BNF 85 - Allopurinol and Azathioprine',
    sourceUrl: 'https://bnf.nice.org.uk/interactions/allopurinol/',
    verified: false,
  },

  // 14. Lithium + NSAIDs / ACE Inhibitors
  {
    id: 'lithium-ibuprofen',
    item1: 'Lithium',
    item2: 'Ibuprofen',
    isClassRule: false,
    severity: 'serious',
    explanation:
      'NSAIDs decrease prostaglandin synthesis in the kidneys, reducing lithium excretion and leading to toxic lithium blood levels. Lithium toxicity causes tremors, confusion, seizures, and kidney damage.',
    recommendedAction:
      'Consult your doctor or psychiatrist before taking any over-the-counter anti-inflammatory painkillers with lithium.',
    source: 'NICE Clinical Guidelines (CG185) - Bipolar disorder: assessment and management',
    sourceUrl: 'https://www.nice.org.uk/guidance/cg185',
    verified: false,
  },
  {
    id: 'lithium-enalapril',
    item1: 'Lithium',
    item2: 'Enalapril',
    isClassRule: false,
    severity: 'serious',
    explanation:
      'ACE inhibitors like enalapril reduce renal lithium elimination, causing systemic lithium retention and dangerous neurotoxicity and nephrotoxicity.',
    recommendedAction:
      'Consult your psychiatrist and general practitioner; close monitoring of serum lithium levels is required if taken together.',
    source: 'BNF 85 - Lithium and ACE inhibitors',
    sourceUrl: 'https://bnf.nice.org.uk/interactions/lithium/',
    verified: false,
  },

  // 15. Warfarin + Azoles / Antibiotics
  {
    id: 'warfarin-fluconazole',
    item1: 'Warfarin',
    item2: 'Fluconazole',
    isClassRule: false,
    severity: 'serious',
    explanation:
      'Fluconazole powerfully inhibits CYP2C9, the primary enzyme that breaks down warfarin, causing a dramatic spike in INR and a severe risk of spontaneous hemorrhage.',
    recommendedAction:
      'Contact your anticoagulant clinic or prescribing doctor promptly for dosage adjustment and extra blood clotting checks.',
    source: 'NHS Interactions Guide: Warfarin and Antifungals',
    sourceUrl: 'https://www.nhs.uk/medicines/warfarin/',
    verified: false,
  },
  {
    id: 'warfarin-metronidazole',
    item1: 'Warfarin',
    item2: 'Metronidazole',
    isClassRule: false,
    severity: 'serious',
    explanation:
      'Metronidazole suppresses the metabolic breakdown of the active S-enantiomer of warfarin, sharply increasing anticoagulant potency and bleeding risk.',
    recommendedAction:
      'Consult your doctor before starting metronidazole; an immediate preemptive reduction in warfarin dosage is commonly required.',
    source: 'BNF 85 - Warfarin and Metronidazole',
    sourceUrl: 'https://bnf.nice.org.uk/interactions/warfarin/',
    verified: false,
  },
  {
    id: 'warfarin-ciprofloxacin',
    item1: 'Warfarin',
    item2: 'Ciprofloxacin',
    isClassRule: false,
    severity: 'serious',
    explanation:
      'Ciprofloxacin inhibits CYP1A2 and alters gut flora synthesis of vitamin K, significantly boosting warfarin anticoagulant effects and triggering sudden bleeding.',
    recommendedAction:
      'Inform your doctor or anticoagulant monitoring nurse so frequent INR checks can be arranged during the antibiotic course.',
    source: 'BNF 85 - Quinolones and Anticoagulants',
    sourceUrl: 'https://bnf.nice.org.uk/interactions/warfarin/',
    verified: false,
  },

  // 16. Digoxin + Amiodarone
  {
    id: 'digoxin-amiodarone',
    item1: 'Digoxin',
    item2: 'Amiodarone',
    isClassRule: false,
    severity: 'serious',
    explanation:
      'Amiodarone inhibits P-glycoprotein transport and decreases renal clearance, often doubling digoxin concentrations in the bloodstream. Digoxin toxicity causes dangerous arrhythmias, nausea, and visual halos.',
    recommendedAction:
      'Consult your cardiologist to halve the digoxin dose and monitor serum digoxin levels when amiodarone is initiated.',
    source: 'BNF 85 - Digoxin and Amiodarone',
    sourceUrl: 'https://bnf.nice.org.uk/interactions/digoxin/',
    verified: false,
  },

  // 17. Duplicate Ingredient & Duplicate Class Therapy Rules
  {
    id: 'paracetamol-duplicate-therapy',
    item1: 'Paracetamol',
    item2: 'Paracetamol',
    isClassRule: false,
    severity: 'caution',
    explanation:
      'Taking multiple medicines that contain paracetamol (for example combining Dolo, Crocin, Calpol, or combination cold remedies) risks accidental overdose and acute liver toxicity.',
    recommendedAction:
      'Check all package labels carefully with your pharmacist to make sure you are taking only one paracetamol-containing product at a time.',
    source: 'MHRA Drug Safety - Paracetamol Overdose Prevention',
    sourceUrl: 'https://www.gov.uk/drug-safety-update/paracetamol-overdose-reminder-on-safe-use',
    verified: false,
  },
  {
    id: 'nsaid-nsaid-duplicate-therapy',
    item1: 'NSAID',
    item2: 'NSAID',
    isClassRule: true,
    severity: 'caution',
    explanation:
      'Taking two different NSAIDs simultaneously (such as ibuprofen with diclofenac, or naproxen with aceclofenac) provides no additional pain relief but sharply elevates risks of stomach ulcers, bleeding, and kidney impairment.',
    recommendedAction:
      'Ask your doctor or pharmacist to choose a single suitable pain reliever rather than combining multiple anti-inflammatory medicines.',
    source: 'NICE Clinical Knowledge Summaries - NSAID Prescribing Issues',
    sourceUrl: 'https://cks.nice.org.uk/topics/nsaids-prescribing-issues/',
    verified: false,
  },
  {
    id: 'ibuprofen-diclofenac-duplicate',
    item1: 'Ibuprofen',
    item2: 'Diclofenac',
    isClassRule: false,
    severity: 'caution',
    explanation:
      'Both ibuprofen and diclofenac belong to the same NSAID class. Using them together compounds the risk of gastric irritation, gastrointestinal bleeding, and renal dysfunction without added benefit.',
    recommendedAction:
      'Consult your pharmacist or doctor to select one optimal pain medicine rather than taking both.',
    source: 'NHS Guidelines - Taking multiple NSAIDs',
    sourceUrl: 'https://www.nhs.uk/medicines/diclofenac/',
    verified: false,
  },
  {
    id: 'aceclofenac-ibuprofen-duplicate',
    item1: 'Aceclofenac',
    item2: 'Ibuprofen',
    isClassRule: false,
    severity: 'caution',
    explanation:
      'Taking aceclofenac alongside ibuprofen combines two non-steroidal anti-inflammatory drugs, multiplying stomach ulceration and renal stress with no clinical justification.',
    recommendedAction:
      'Speak to your prescribing physician to consolidate your pain management regimen.',
    source: 'BNF 85 - Dual NSAID Administration',
    sourceUrl: 'https://bnf.nice.org.uk/treatment-summaries/non-steroidal-anti-inflammatory-drugs/',
    verified: false,
  },

  // 18. CNS Depressants (Benzodiazepines + Opioids / Alcohol)
  {
    id: 'alprazolam-tramadol',
    item1: 'Alprazolam',
    item2: 'Tramadol',
    isClassRule: false,
    severity: 'serious',
    explanation:
      'Combining benzodiazepines like alprazolam with opioid analgesics like tramadol creates profound central nervous system depression. This dramatically increases the risk of severe sedation, respiratory arrest, coma, and death.',
    recommendedAction:
      'Contact your prescribing physician immediately to review the necessity of this combination and discuss safer alternatives.',
    source: 'FDA Drug Safety Communication - Opioid and Benzodiazepine Co-prescribing',
    sourceUrl: 'https://www.fda.gov/drugs/drug-safety-and-availability/fda-drug-safety-communication-fda-warns-about-serious-risks-and-death-when-combining-opioid-pain-or',
    verified: false,
  },
  {
    id: 'clonazepam-tramadol',
    item1: 'Clonazepam',
    item2: 'Tramadol',
    isClassRule: false,
    severity: 'serious',
    explanation:
      'Concomitant administration of clonazepam and tramadol can trigger dangerous respiratory depression, profound lethargy, and impaired coordination.',
    recommendedAction:
      'Discuss alternative non-sedating pain control with your doctor or pharmacist.',
    source: 'BNF 85 - Benzodiazepines and Opioid Analgesics',
    sourceUrl: 'https://bnf.nice.org.uk/interactions/opioid-analgesics/',
    verified: false,
  },

  // 19. Corticosteroids + NSAIDs (Severe GI Ulceration)
  {
    id: 'prednisolone-ibuprofen',
    item1: 'Prednisolone',
    item2: 'Ibuprofen',
    isClassRule: false,
    severity: 'serious',
    explanation:
      'Corticosteroids and NSAIDs have synergistic damaging effects on the protective gastric mucosal barrier, multiplying the incidence of gastrointestinal ulceration and bleeding up to four-fold.',
    recommendedAction:
      'Consult your prescribing doctor about using gastroprotective medication or selecting non-NSAID analgesics while taking prednisolone.',
    source: 'BNF 85 - Corticosteroids and NSAIDs',
    sourceUrl: 'https://bnf.nice.org.uk/interactions/corticosteroids/',
    verified: false,
  },
  {
    id: 'prednisolone-diclofenac',
    item1: 'Prednisolone',
    item2: 'Diclofenac',
    isClassRule: false,
    severity: 'serious',
    explanation:
      'Taking prednisolone with diclofenac substantially elevates the hazard of serious peptic ulceration, stomach bleeding, and intestinal perforation.',
    recommendedAction:
      'Speak to your physician regarding stomach-protecting acid suppressants if both treatments are clinically unavoidable.',
    source: 'NICE Clinical Knowledge Summaries - Corticosteroids Oral',
    sourceUrl: 'https://cks.nice.org.uk/topics/corticosteroids-oral/',
    verified: false,
  },

  // 20. Sulfonylureas + Azoles (Hypoglycemia)
  {
    id: 'glimepiride-fluconazole',
    item1: 'Glimepiride',
    item2: 'Fluconazole',
    isClassRule: false,
    severity: 'caution',
    explanation:
      'Fluconazole inhibits CYP2C9 metabolism of glimepiride, leading to prolonged drug accumulation and unpredictable, severe drops in blood sugar (hypoglycemia).',
    recommendedAction:
      'Consult your doctor or endocrinologist to monitor blood sugar levels more frequently and adjust sulfonylurea doses accordingly.',
    source: 'BNF 85 - Sulfonylureas and Antifungals',
    sourceUrl: 'https://bnf.nice.org.uk/interactions/sulfonylureas/',
    verified: false,
  },
  {
    id: 'gliclazide-fluconazole',
    item1: 'Gliclazide',
    item2: 'Fluconazole',
    isClassRule: false,
    severity: 'caution',
    explanation:
      'Inhibition of gliclazide clearance by fluconazole can precipitate acute hypoglycemic episodes with dizziness, sweating, and confusion.',
    recommendedAction:
      'Ask your doctor about temporary dose adjustments and carry fast-acting glucose while taking both medications.',
    source: 'WHO Essential Medicines - Oral Hypoglycemics Interactions',
    sourceUrl: 'https://www.who.int/publications/i/item/9789240041134',
    verified: false,
  },

  // 21. Statins + Calcium Channel Blockers
  {
    id: 'amlodipine-atorvastatin',
    item1: 'Amlodipine',
    item2: 'Atorvastatin',
    isClassRule: false,
    severity: 'info',
    explanation:
      'Amlodipine can slightly increase circulating levels of atorvastatin. Although widely co-prescribed safely for heart health, high statin doses may warrant monitoring for muscle aches.',
    recommendedAction:
      'Consult your doctor or pharmacist if you notice persistent, unexplained muscle weakness or soreness.',
    source: 'BNF 85 - Statins and Calcium Channel Blockers',
    sourceUrl: 'https://bnf.nice.org.uk/interactions/statins/',
    verified: false,
  },

  // 22. SSRIs + NSAIDs / Antiplatelets (Bleeding Risk)
  {
    id: 'escitalopram-aspirin',
    item1: 'Escitalopram',
    item2: 'Aspirin',
    isClassRule: false,
    severity: 'caution',
    explanation:
      'SSRIs deplete serotonin stores in platelets, which impairs clotting. Adding aspirin or an NSAID increases the probability of upper gastrointestinal bleeding.',
    recommendedAction:
      'Discuss this combination with your doctor or pharmacist to evaluate whether a stomach-protecting medication (such as a PPI) is advisable.',
    source: 'NICE Clinical Knowledge Summaries - SSRI Bleeding Risks',
    sourceUrl: 'https://cks.nice.org.uk/topics/depression/prescribing-information/selective-serotonin-reuptake-inhibitors/',
    verified: false,
  },
  {
    id: 'sertraline-ibuprofen',
    item1: 'Sertraline',
    item2: 'Ibuprofen',
    isClassRule: false,
    severity: 'caution',
    explanation:
      'Combining sertraline with ibuprofen creates an additive impairment in platelet function and gastric mucosal protection, moderately raising the risk of stomach irritation and bleeding.',
    recommendedAction:
      'Ask your pharmacist or doctor if paracetamol is a suitable alternative for routine headache or body pain relief.',
    source: 'BNF 85 - Selective Serotonin Reuptake Inhibitors and NSAIDs',
    sourceUrl: 'https://bnf.nice.org.uk/interactions/selective-serotonin-reuptake-inhibitors/',
    verified: false,
  },

  // 23. Diuretics + NSAIDs (Blunted Antihypertensive Response & Nephrotoxicity)
  {
    id: 'furosemide-ibuprofen',
    item1: 'Furosemide',
    item2: 'Ibuprofen',
    isClassRule: false,
    severity: 'caution',
    explanation:
      'Ibuprofen inhibits renal prostaglandins, which blunts the fluid-eliminating and blood pressure-lowering efficacy of furosemide while increasing the risk of acute kidney injury.',
    recommendedAction:
      'Ask your doctor before taking NSAIDs with water tablets; monitor your weight and check for ankle swelling.',
    source: 'BNF 85 - Loop Diuretics and NSAIDs',
    sourceUrl: 'https://bnf.nice.org.uk/interactions/loop-diuretics/',
    verified: false,
  },

  // 24. Fibrate + Statin (Severe Myopathy Risk)
  {
    id: 'atorvastatin-fenofibrate',
    item1: 'Atorvastatin',
    item2: 'Fenofibrate',
    isClassRule: false,
    severity: 'caution',
    explanation:
      'Combining a statin with a fibrate carries an elevated risk of muscle inflammation, myositis, and rhabdomyolysis. Careful clinical selection and monitoring are required.',
    recommendedAction:
      'Consult your cardiologist or lipid specialist, and report any unexplained muscle tenderness or tea-colored urine promptly.',
    source: 'BNF 85 - Lipid-Regulating Drugs',
    sourceUrl: 'https://bnf.nice.org.uk/treatment-summaries/lipid-regulating-drugs/',
    verified: false,
  },

  // 25. PDE5 Inhibitor + Alpha Blockers / Nitrates
  {
    id: 'sildenafil-isosorbide',
    item1: 'Sildenafil',
    item2: 'Isosorbide Mononitrate',
    isClassRule: false,
    severity: 'serious',
    explanation:
      'Co-administering sildenafil with nitrate medicines like isosorbide leads to massive vasodilation and life-threatening drops in systemic blood pressure.',
    recommendedAction:
      'Do not combine these medicines under any circumstances; seek immediate emergency doctor consultation if both have been taken.',
    source: 'FDA Warning - Phosphodiesterase 5 Inhibitors and Nitrates',
    sourceUrl: 'https://www.accessdata.fda.gov/drugsatfda_docs/label/2014/020895s039s040lbl.pdf',
    verified: false,
  },

  // 26. Theophylline + Fluoroquinolones
  {
    id: 'ciprofloxacin-theophylline',
    item1: 'Ciprofloxacin',
    item2: 'Theophylline',
    isClassRule: false,
    severity: 'serious',
    explanation:
      'Ciprofloxacin inhibits CYP1A2, which slows down the clearance of theophylline. Elevated theophylline blood levels can induce severe nausea, cardiac arrhythmias, and life-threatening seizures.',
    recommendedAction:
      'Consult your pulmonologist or doctor immediately; theophylline blood levels must be monitored and dosage reduced.',
    source: 'BNF 85 - Theophylline and Quinolones',
    sourceUrl: 'https://bnf.nice.org.uk/interactions/theophylline/',
    verified: false,
  },

  // 27. PPIs + Methotrexate
  {
    id: 'pantoprazole-methotrexate',
    item1: 'Pantoprazole',
    item2: 'Methotrexate',
    isClassRule: false,
    severity: 'caution',
    explanation:
      'Proton pump inhibitors may inhibit the renal BCRP transporter, delaying the clearance of methotrexate and increasing the risk of methotrexate toxicity.',
    recommendedAction:
      'Discuss this combination with your oncologist, rheumatologist, or prescribing doctor, particularly when receiving high-dose methotrexate therapy.',
    source: 'FDA Drug Safety Communication - Proton Pump Inhibitors and Methotrexate',
    sourceUrl: 'https://www.fda.gov/drugs/drug-safety-and-availability/fda-drug-safety-communication-interaction-between-certain-proton-pump-inhibitors-and-methotrexate',
    verified: false,
  },

  // 28. General Class Rules for High-Acuity Interactions
  {
    id: 'class-macrolide-statin',
    item1: 'Macrolide Antibiotic',
    item2: 'Statin / Lipid-Lowering Agent',
    isClassRule: true,
    severity: 'caution',
    explanation:
      'Macrolide antibiotics can impede hepatic metabolism of statins, elevating statin blood concentrations and raising the danger of muscle damage and rhabdomyolysis.',
    recommendedAction:
      'Ask your doctor whether your statin dose should be paused or adjusted while taking macrolide antibiotics.',
    source: 'BNF 85 - Macrolides and Statins',
    sourceUrl: 'https://bnf.nice.org.uk/interactions/macrolides/',
    verified: false,
  },
  {
    id: 'class-ssri-nsaid',
    item1: 'SSRI Antidepressant',
    item2: 'NSAID',
    isClassRule: true,
    severity: 'caution',
    explanation:
      'Co-prescribing SSRIs with NSAIDs increases the risk of upper gastrointestinal ulceration due to combined platelet inhibition and gastric mucosal stress.',
    recommendedAction:
      'Consult your doctor or pharmacist about using paracetamol or adding gastric protection if joint pain treatment is needed.',
    source: 'NICE Guidelines - Depression in Adults',
    sourceUrl: 'https://www.nice.org.uk/guidance/ng222',
    verified: false,
  },
  {
    id: 'class-fluoroquinolone-nsaid',
    item1: 'Fluoroquinolone Antibiotic',
    item2: 'NSAID',
    isClassRule: true,
    severity: 'caution',
    explanation:
      'Concomitant administration of fluoroquinolone antibiotics and NSAIDs may synergistically stimulate the central nervous system, increasing the risk of seizures and neurotoxicity.',
    recommendedAction:
      'Check with your doctor or pharmacist before using NSAIDs like ibuprofen or diclofenac while completing fluoroquinolone antibiotics.',
    source: 'BNF 85 - Quinolones and NSAIDs',
    sourceUrl: 'https://bnf.nice.org.uk/interactions/quinolones/',
    verified: false,
  },
]

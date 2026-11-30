// STUDENT PROJECT DATA. Values must be verified against a trusted reference (for example WHO Essential Medicines, national formulary, or a licensed interaction database) by a qualified person before any real use.

import {
  Medicine,
  InteractionRule,
  InteractionFinding,
  DuplicateWarning,
  AllergyConflict,
  ConditionCaution,
  CheckInteractionsResult,
  InteractionSeverity,
} from './types'
import { MEDICINES } from './data/medicines'
import { INTERACTIONS } from './data/interactions'
import { normaliseMedicineName } from './normalise'

/**
 * Checks whether any medication entry or interaction rule in the catalog is unverified.
 */
export function hasUnverifiedMedicationData(
  medicines: Medicine[] = MEDICINES,
  interactions: InteractionRule[] = INTERACTIONS
): boolean {
  return medicines.some((m) => !m.verified) || interactions.some((i) => !i.verified)
}

/**
 * Maps severity levels to numerical ranks for sorting (serious > caution > info).
 */
const SEVERITY_WEIGHT: Record<InteractionSeverity, number> = {
  serious: 3,
  caution: 2,
  info: 1,
}

/**
 * Evaluates a list of medication names against known interaction pairs, class-level rules,
 * duplicate therapy patterns, patient allergies, and health conditions.
 *
 * SAFETY INVARIANTS:
 * 1. Plain, reviewable deterministic code - zero AI guessing.
 * 2. Order independent (A + B === B + A).
 * 3. Never claims "no interactions exist"; explicitly states boundaries of the reference catalog.
 * 4. All recommended actions are non-directive ("ask your pharmacist or doctor").
 */
export function checkInteractions(
  medicineInputs: string[],
  profile?: {
    conditions?: string[]
    allergies?: string[]
  },
  options?: {
    medicinesCatalog?: Medicine[]
    interactionsCatalog?: InteractionRule[]
  }
): CheckInteractionsResult {
  const catalog = options?.medicinesCatalog || MEDICINES
  const rules = options?.interactionsCatalog || INTERACTIONS

  if (!medicineInputs || medicineInputs.length === 0) {
    return {
      identified_medicines: [],
      unknown_items: [],
      interactions: [],
      duplicate_therapy: [],
      allergy_conflicts: [],
      condition_cautions: [],
      summary_message: 'No medication names were provided to check.',
      has_critical_findings: false,
      unverified_data_warning: hasUnverifiedMedicationData(catalog, rules),
    }
  }

  const identifiedMap = new Map<string, Medicine>()
  const rawOccurrences = new Map<string, string[]>()
  const unknown_items: string[] = []

  // 1. Identify and normalise each user input
  for (const raw of medicineInputs) {
    if (!raw || typeof raw !== 'string' || raw.trim().length === 0) continue

    const trimmed = raw.trim()
    const med = normaliseMedicineName(trimmed, catalog)

    if (med) {
      identifiedMap.set(med.id, med)
      const list = rawOccurrences.get(med.id) || []
      list.push(trimmed)
      rawOccurrences.set(med.id, list)
    } else {
      if (!unknown_items.includes(trimmed)) {
        unknown_items.push(trimmed)
      }
    }
  }

  const identified_medicines = Array.from(identifiedMap.values())
  const duplicate_therapy: DuplicateWarning[] = []

  // 2. Duplicate Therapy Detection
  // Case A: Same active ingredient entered under multiple names (e.g. "Dolo" and "Crocin")
  for (const [medId, rawList] of rawOccurrences.entries()) {
    if (rawList.length > 1) {
      const med = identifiedMap.get(medId)!
      const [firstRaw, secondRaw] = [rawList[0], rawList[1]].sort()
      duplicate_therapy.push({
        type: 'same_ingredient',
        medicineA: firstRaw,
        medicineB: secondRaw,
        detail: `Both "${firstRaw}" and "${secondRaw}" contain the same active ingredient (${med.genericName}). Taking multiple products with the same ingredient increases the risk of accidental overdose and side effects.`,
        recommendedAction: `Check all medicine packaging with your doctor or pharmacist to ensure you take only one ${med.genericName}-containing medicine at a time.`,
      })
    }
  }

  // Case B: Same therapeutic class duplicates (e.g. two NSAIDs or two PPIs)
  const SAME_CLASS_WARNING_CLASSES = [
    'NSAID',
    'Proton Pump Inhibitor (PPI)',
    'Proton Pump Inhibitor',
    'Statin / HMG-CoA Reductase Inhibitor',
    'ACE Inhibitor',
    'Angiotensin Receptor Blocker (ARB)',
    'Benzodiazepine',
    'Selective Serotonin Reuptake Inhibitor (SSRI)',
    'Calcium Channel Blocker (Dihydropyridine)',
  ]

  for (let i = 0; i < identified_medicines.length; i++) {
    for (let j = i + 1; j < identified_medicines.length; j++) {
      const medA = identified_medicines[i]
      const medB = identified_medicines[j]

      if (
        medA.drugClass === medB.drugClass &&
        SAME_CLASS_WARNING_CLASSES.includes(medA.drugClass)
      ) {
        const [firstMed, secondMed] = [medA.genericName, medB.genericName].sort()
        duplicate_therapy.push({
          type: 'same_class',
          medicineA: firstMed,
          medicineB: secondMed,
          detail: `Both ${firstMed} and ${secondMed} belong to the same therapeutic class (${medA.drugClass}). Combining two medicines from the same class usually duplicates toxicity without clinical advantage.`,
          recommendedAction: `Consult your doctor or pharmacist to confirm whether taking both medicines concurrently is intentional.`,
        })
      }
    }
  }

  // 3. Drug-Drug & Class-Level Interaction Detection
  const interactions: InteractionFinding[] = []
  const recordedRuleKeys = new Set<string>()

  for (let i = 0; i < identified_medicines.length; i++) {
    for (let j = i + 1; j < identified_medicines.length; j++) {
      const medA = identified_medicines[i]
      const medB = identified_medicines[j]

      for (const rule of rules) {
        let isMatch = false

        const rItem1 = rule.item1.toLowerCase().trim()
        const rItem2 = rule.item2.toLowerCase().trim()
        const aGen = medA.genericName.toLowerCase().trim()
        const bGen = medB.genericName.toLowerCase().trim()
        const aClass = medA.drugClass.toLowerCase().trim()
        const bClass = medB.drugClass.toLowerCase().trim()

        if (!rule.isClassRule) {
          // Specific drug pair match
          if (
            (rItem1 === aGen && rItem2 === bGen) ||
            (rItem1 === bGen && rItem2 === aGen)
          ) {
            isMatch = true
          }
        } else {
          // Class-to-Class match
          if (
            (rItem1 === aClass && rItem2 === bClass) ||
            (rItem1 === bClass && rItem2 === aClass)
          ) {
            isMatch = true
          }
          // Drug-to-Class match (item1 drug, item2 class)
          else if (
            (rItem1 === aGen && rItem2 === bClass) ||
            (rItem1 === bGen && rItem2 === aClass) ||
            (rItem2 === aGen && rItem1 === bClass) ||
            (rItem2 === bGen && rItem1 === aClass)
          ) {
            isMatch = true
          }
        }

        if (isMatch) {
          const [firstId, secondId] = [medA.id, medB.id].sort()
          const [firstMed, secondMed] = [medA.genericName, medB.genericName].sort()
          const pairKey = [firstId, secondId, rule.id].sort().join('::')

          if (!recordedRuleKeys.has(pairKey)) {
            recordedRuleKeys.add(pairKey)
            interactions.push({
              id: `${rule.id}-${firstId}-${secondId}`,
              severity: rule.severity,
              medicineA: firstMed,
              medicineB: secondMed,
              matchedRule: rule,
              explanation: rule.explanation,
              recommendedAction: rule.recommendedAction,
              source: rule.source,
              sourceUrl: rule.sourceUrl,
            })
          }
        }
      }
    }
  }

  // Sort interactions by severity (serious > caution > info) and then deterministically by ID
  interactions.sort((a, b) => {
    const diff = SEVERITY_WEIGHT[b.severity] - SEVERITY_WEIGHT[a.severity]
    if (diff !== 0) return diff
    return a.id.localeCompare(b.id)
  })

  // 4. Allergy Conflict Detection
  const allergy_conflicts: AllergyConflict[] = []
  if (profile?.allergies && profile.allergies.length > 0) {
    const normAllergies = profile.allergies.map((a) => a.toLowerCase().trim())

    for (const med of identified_medicines) {
      const medName = med.genericName.toLowerCase()
      const medClass = med.drugClass.toLowerCase()

      // Penicillin allergy
      if (
        normAllergies.some((a) => a.includes('penicillin') || a.includes('amoxicillin'))
      ) {
        if (medClass.includes('penicillin') || medName.includes('amoxicillin')) {
          allergy_conflicts.push({
            medicine: med.genericName,
            matchedAllergy: 'Penicillin',
            severity: 'serious',
            explanation: `${med.genericName} is a penicillin-class antibiotic. Your profile notes a penicillin allergy. Taking this medication can trigger a severe allergic reaction (anaphylaxis).`,
            recommendedAction: `Do not take ${med.genericName}. Inform your prescribing doctor immediately so an alternative non-penicillin antibiotic can be selected.`,
          })
        }
      }

      // Aspirin / NSAID allergy
      if (
        normAllergies.some((a) => a.includes('aspirin') || a.includes('nsaid'))
      ) {
        if (med.drugClass === 'NSAID' || med.drugClass.includes('NSAID') || med.id === 'aspirin') {
          allergy_conflicts.push({
            medicine: med.genericName,
            matchedAllergy: 'Aspirin / NSAIDs',
            severity: 'serious',
            explanation: `${med.genericName} is an NSAID. Your profile notes an allergy to Aspirin or NSAIDs. Cross-reactivity can trigger severe bronchospasm, hives, or swelling.`,
            recommendedAction: `Consult your doctor or pharmacist about non-NSAID analgesics such as paracetamol.`,
          })
        }
      }

      // Sulfa allergy
      if (normAllergies.some((a) => a.includes('sulfa') || a.includes('sulfonamide'))) {
        if (
          med.specialCautions.some((c) => c.toLowerCase().includes('sulfa allergy')) ||
          med.drugClass.includes('Sulfonylurea')
        ) {
          allergy_conflicts.push({
            medicine: med.genericName,
            matchedAllergy: 'Sulfonamide (Sulfa)',
            severity: 'serious',
            explanation: `${med.genericName} contains a sulfonamide structure. Your profile notes a sulfa allergy, which carries a risk of allergic hypersensitivity.`,
            recommendedAction: `Check with your doctor or pharmacist before taking ${med.genericName}.`,
          })
        }
      }
    }
  }

  // 5. Condition Cautions Detection
  const condition_cautions: ConditionCaution[] = []
  if (profile?.conditions && profile.conditions.length > 0) {
    const normConditions = profile.conditions.map((c) => c.toLowerCase().trim())

    for (const med of identified_medicines) {
      for (const cond of normConditions) {
        for (const caution of med.specialCautions) {
          const cLower = caution.toLowerCase()
          // Substring / keyword match (e.g. "kidney", "liver", "asthma", "pregnancy", "ulcer", "heart")
          if (
            (cond.includes('kidney') && cLower.includes('kidney')) ||
            (cond.includes('renal') && cLower.includes('kidney')) ||
            (cond.includes('liver') && cLower.includes('liver')) ||
            (cond.includes('hepatic') && cLower.includes('liver')) ||
            (cond.includes('asthma') && cLower.includes('asthma')) ||
            (cond.includes('ulcer') && (cLower.includes('ulcer') || cLower.includes('bleeding'))) ||
            (cond.includes('pregnant') && cLower.includes('pregnancy')) ||
            (cond.includes('pregnancy') && cLower.includes('pregnancy')) ||
            (cond.includes('heart failure') && cLower.includes('heart failure'))
          ) {
            const cautionKey = `${med.id}-${caution}`
            if (!condition_cautions.some((cc) => `${cc.medicine}-${cc.caution}` === cautionKey)) {
              condition_cautions.push({
                medicine: med.genericName,
                matchedCondition: cond,
                caution: `${med.genericName} carries a special caution for patients with ${caution}.`,
                recommendedAction: `Consult your doctor or pharmacist to discuss whether ${med.genericName} is appropriate given your medical history of ${cond}.`,
              })
            }
          }
        }
      }
    }
  }

  // 6. Summary Message Generation (Strict boundary statement)
  let summary_message = ''
  const seriousCount = interactions.filter((i) => i.severity === 'serious').length
  const cautionCount = interactions.filter((i) => i.severity === 'caution').length
  const infoCount = interactions.filter((i) => i.severity === 'info').length

  if (interactions.length === 0 && duplicate_therapy.length === 0 && allergy_conflicts.length === 0) {
    if (unknown_items.length === 0) {
      summary_message = `No known drug interactions were found between the ${identified_medicines.length} checked medications in the SafeSteps reference catalog. This reference covers 60+ commonly used medications in India and does not guarantee that no other interactions exist. Always check with your pharmacist or doctor.`
    } else {
      summary_message = `No known drug interactions were found among the ${identified_medicines.length} recognized medications in the SafeSteps reference catalog. However, we could not evaluate: ${unknown_items.join(', ')}. Please check all your medicines with a doctor or pharmacist.`
    }
  } else {
    const findings: string[] = []
    if (allergy_conflicts.length > 0) {
      findings.push(`${allergy_conflicts.length} allergy conflict${allergy_conflicts.length > 1 ? 's' : ''}`)
    }
    if (seriousCount > 0) {
      findings.push(`${seriousCount} serious interaction${seriousCount > 1 ? 's' : ''}`)
    }
    if (cautionCount > 0) {
      findings.push(`${cautionCount} moderate interaction${cautionCount > 1 ? 's' : ''}`)
    }
    if (duplicate_therapy.length > 0) {
      findings.push(`${duplicate_therapy.length} duplicate therapy warning${duplicate_therapy.length > 1 ? 's' : ''}`)
    }
    if (infoCount > 0) {
      findings.push(`${infoCount} minor interaction${infoCount > 1 ? 's' : ''}`)
    }

    summary_message = `SafeSteps identified ${findings.join(', ')} among your medications. Review these findings with your doctor or pharmacist before taking them together. Never stop prescribed medicines without clinical advice.`
  }

  const has_critical_findings =
    seriousCount > 0 || allergy_conflicts.length > 0

  const unverified_data_warning = hasUnverifiedMedicationData(catalog, rules)

  return {
    identified_medicines,
    unknown_items,
    interactions,
    duplicate_therapy,
    allergy_conflicts,
    condition_cautions,
    summary_message,
    has_critical_findings,
    unverified_data_warning,
  }
}

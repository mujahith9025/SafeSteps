import { describe, it, expect } from 'vitest'
import fs from 'fs'
import path from 'path'
import {
  MEDICINES,
  INTERACTIONS,
  hasUnverifiedMedicationData,
  normaliseMedicineName,
  checkInteractions,
  Medicine,
} from '@/medications'
import { defaultToolRegistry, ToolPermissionError } from '@/agents/toolRegistry'
import { AgentContext } from '@/agents/types'

describe('Medication Knowledge Layer - Deterministic Safety Tests', () => {
  // =========================================================================
  // 1. Data Catalog Invariants & Clinical Governance (5 tests)
  // =========================================================================
  describe('Catalog Invariants & Clinical Governance', () => {
    it('contains at least 60 commonly used Indian medicines in the catalog', () => {
      expect(MEDICINES.length).toBeGreaterThanOrEqual(60)
    })

    it('contains at least 40 clinically significant interaction rules', () => {
      expect(INTERACTIONS.length).toBeGreaterThanOrEqual(40)
    })

    it('hasUnverifiedMedicationData() returns true initially for student safety boundary', () => {
      expect(hasUnverifiedMedicationData()).toBe(true)
    })

    it('all medicine entries start with verified: false until clinical sign-off', () => {
      const allUnverified = MEDICINES.every((m) => m.verified === false)
      expect(allUnverified).toBe(true)
    })

    it('all interaction rules start with verified: false until clinical sign-off', () => {
      const allUnverified = INTERACTIONS.every((i) => i.verified === false)
      expect(allUnverified).toBe(true)
    })

    it('data files include prominent student project disclaimer comment at top', () => {
      const medicinesPath = path.resolve(__dirname, '../src/medications/data/medicines.ts')
      const interactionsPath = path.resolve(__dirname, '../src/medications/data/interactions.ts')

      const medicinesContent = fs.readFileSync(medicinesPath, 'utf8')
      const interactionsContent = fs.readFileSync(interactionsPath, 'utf8')

      expect(medicinesContent).toContain('// STUDENT PROJECT DATA.')
      expect(medicinesContent).toContain('must be verified against a trusted reference')
      expect(interactionsContent).toContain('// STUDENT PROJECT DATA.')
      expect(interactionsContent).toContain('must be verified against a trusted reference')
    })

    it('INVARIANT: NO medicine entry or description contains dosing quantities (mg, mcg, ml, etc.)', () => {
      // Dosing regex looks for quantities like 500mg, 10 mcg, 5 ml, 20 mg/day, 2 tablets daily
      const dosingRegex = /\b\d+\s*(mg|mcg|µg|ml|g\b|tablets?\s*daily|times?\s*(a|per)\s*day)/i

      for (const med of MEDICINES) {
        expect(med.generallyUsedFor).not.toMatch(dosingRegex)
        for (const caution of med.specialCautions) {
          expect(caution).not.toMatch(dosingRegex)
        }
      }

      for (const rule of INTERACTIONS) {
        expect(rule.explanation).not.toMatch(dosingRegex)
        expect(rule.recommendedAction).not.toMatch(dosingRegex)
      }
    })
  })

  // =========================================================================
  // 2. Normalisation & Indian Brand Aliases (10 tests)
  // =========================================================================
  describe('Medicine Normalisation & Indian Brand Aliases', () => {
    it('normalises exact generic name with arbitrary casing and whitespace', () => {
      const med = normaliseMedicineName('  PaRaCeTaMoL  ')
      expect(med).not.toBeNull()
      expect(med?.genericName).toBe('Paracetamol')
    })

    it('resolves Indian brand alias: Dolo / Dolo 650 -> Paracetamol', () => {
      const med1 = normaliseMedicineName('Dolo')
      const med2 = normaliseMedicineName('Dolo 650')
      expect(med1?.genericName).toBe('Paracetamol')
      expect(med2?.genericName).toBe('Paracetamol')
    })

    it('resolves Indian brand alias: Crocin -> Paracetamol', () => {
      const med = normaliseMedicineName('Crocin')
      expect(med?.genericName).toBe('Paracetamol')
    })

    it('resolves Indian brand alias: Calpol -> Paracetamol', () => {
      const med = normaliseMedicineName('Calpol')
      expect(med?.genericName).toBe('Paracetamol')
    })

    it('resolves Indian brand alias: Glycomet -> Metformin', () => {
      const med = normaliseMedicineName('Glycomet')
      expect(med?.genericName).toBe('Metformin')
    })

    it('resolves Indian brand alias: Augmentin -> Amoxicillin-Clavulanate', () => {
      const med = normaliseMedicineName('Augmentin')
      expect(med?.genericName).toBe('Amoxicillin-Clavulanate')
    })

    it('resolves Indian brand alias: Telma -> Telmisartan', () => {
      const med = normaliseMedicineName('Telma')
      expect(med?.genericName).toBe('Telmisartan')
    })

    it('resolves Indian brand alias: Pan / Pan 40 -> Pantoprazole', () => {
      const med1 = normaliseMedicineName('Pan')
      const med2 = normaliseMedicineName('Pan 40')
      expect(med1?.genericName).toBe('Pantoprazole')
      expect(med2?.genericName).toBe('Pantoprazole')
    })

    it('resolves Indian brand alias: Ecosprin -> Aspirin', () => {
      const med = normaliseMedicineName('Ecosprin')
      expect(med?.genericName).toBe('Aspirin')
    })

    it('resolves Indian brand alias: Allegra -> Fexofenadine', () => {
      const med = normaliseMedicineName('Allegra')
      expect(med?.genericName).toBe('Fexofenadine')
    })

    it('resolves Indian brand alias: Meftal / Meftal-Spas -> Mefenamic Acid', () => {
      const med1 = normaliseMedicineName('Meftal')
      const med2 = normaliseMedicineName('Meftal-Spas')
      expect(med1?.genericName).toBe('Mefenamic Acid')
      expect(med2?.genericName).toBe('Mefenamic Acid')
    })
  })

  // =========================================================================
  // 3. Misspelling Tolerance & Strict Ambiguity Rejection (6 tests)
  // =========================================================================
  describe('Misspelling Tolerance & Strict Rejection', () => {
    it('tolerates 1-edit misspelling: paracetmol -> Paracetamol', () => {
      const med = normaliseMedicineName('paracetmol')
      expect(med?.genericName).toBe('Paracetamol')
    })

    it('tolerates 1-edit misspelling: ibuprophen -> Ibuprofen', () => {
      const med = normaliseMedicineName('ibuprophen')
      expect(med?.genericName).toBe('Ibuprofen')
    })

    it('tolerates 1-edit misspelling: metformn -> Metformin', () => {
      const med = normaliseMedicineName('metformn')
      expect(med?.genericName).toBe('Metformin')
    })

    it('tolerates 1-edit misspelling: amoxcillin -> Amoxicillin', () => {
      const med = normaliseMedicineName('amoxcillin')
      expect(med?.genericName).toBe('Amoxicillin')
    })

    it('rejects distant misspellings with distance > threshold (returns null)', () => {
      const med = normaliseMedicineName('paraxxxxxxx')
      expect(med).toBeNull()
    })

    it('rejects short strings < 4 characters with non-zero distance (returns null)', () => {
      const med = normaliseMedicineName('xyz')
      expect(med).toBeNull()
    })
  })

  // =========================================================================
  // 4. Known Serious Interaction Pairs (7 tests)
  // =========================================================================
  describe('Known Serious Interaction Pairs', () => {
    it('flags serious interaction between Ibuprofen and Warfarin (bleeding risk)', () => {
      const res = checkInteractions(['Ibuprofen', 'Warfarin'])
      const serious = res.interactions.find((i) => i.severity === 'serious')
      expect(serious).toBeDefined()
      expect(serious?.explanation.toLowerCase()).toContain('bleeding')
      expect(res.has_critical_findings).toBe(true)
    })

    it('flags serious interaction between Enalapril and Potassium Chloride (hyperkalemia risk)', () => {
      const res = checkInteractions(['Enalapril', 'Potassium Chloride'])
      const serious = res.interactions.find((i) => i.severity === 'serious')
      expect(serious).toBeDefined()
      expect(serious?.explanation.toLowerCase()).toContain('potassium')
      expect(res.has_critical_findings).toBe(true)
    })

    it('flags serious interaction between Sildenafil and Nitroglycerin (severe hypotension)', () => {
      const res = checkInteractions(['Sildenafil', 'Nitroglycerin'])
      const serious = res.interactions.find((i) => i.severity === 'serious')
      expect(serious).toBeDefined()
      expect(serious?.explanation.toLowerCase()).toContain('blood pressure')
      expect(res.has_critical_findings).toBe(true)
    })

    it('flags serious interaction between Sertraline and Tramadol (serotonin syndrome)', () => {
      const res = checkInteractions(['Sertraline', 'Tramadol'])
      const serious = res.interactions.find((i) => i.severity === 'serious')
      expect(serious).toBeDefined()
      expect(serious?.explanation.toLowerCase()).toContain('serotonin')
      expect(res.has_critical_findings).toBe(true)
    })

    it('flags serious interaction between Methotrexate and Aspirin', () => {
      const res = checkInteractions(['Methotrexate', 'Aspirin'])
      const serious = res.interactions.find((i) => i.severity === 'serious')
      expect(serious).toBeDefined()
      expect(res.has_critical_findings).toBe(true)
    })

    it('flags serious interaction between Digoxin and Amiodarone', () => {
      const res = checkInteractions(['Digoxin', 'Amiodarone'])
      const serious = res.interactions.find((i) => i.severity === 'serious')
      expect(serious).toBeDefined()
      expect(res.has_critical_findings).toBe(true)
    })

    it('flags serious interaction between Spironolactone and Ramipril (hyperkalemia)', () => {
      const res = checkInteractions(['Spironolactone', 'Ramipril'])
      const serious = res.interactions.find((i) => i.severity === 'serious')
      expect(serious).toBeDefined()
      expect(res.has_critical_findings).toBe(true)
    })
  })

  // =========================================================================
  // 5. Known Caution Interaction Pairs (5 tests)
  // =========================================================================
  describe('Known Caution Interaction Pairs', () => {
    it('flags caution interaction between Ciprofloxacin and Antacid (Gelusil)', () => {
      const res = checkInteractions(['Ciprofloxacin', 'Gelusil'])
      const caution = res.interactions.find((i) => i.severity === 'caution')
      expect(caution).toBeDefined()
      expect(caution?.explanation.toLowerCase()).toContain('absorption')
    })

    it('flags caution interaction between Clopidogrel and Omeprazole', () => {
      const res = checkInteractions(['Clopidogrel', 'Omeprazole'])
      const caution = res.interactions.find((i) => i.severity === 'caution')
      expect(caution).toBeDefined()
      expect(caution?.explanation.toLowerCase()).toContain('clopidogrel')
    })

    it('flags caution interaction between Glimepiride and Fluconazole (hypoglycemia)', () => {
      const res = checkInteractions(['Glimepiride', 'Fluconazole'])
      const caution = res.interactions.find((i) => i.severity === 'caution')
      expect(caution).toBeDefined()
      expect(caution?.explanation.toLowerCase()).toContain('hypoglyc')
    })

    it('flags clinically significant interaction between Metformin and Alcohol (lactic acidosis risk)', () => {
      const res = checkInteractions(['Metformin', 'Alcohol'])
      const finding = res.interactions.find((i) => i.explanation.toLowerCase().includes('acidosis'))
      expect(finding).toBeDefined()
    })

    it('flags caution interaction between Levothyroxine and Calcium Carbonate', () => {
      const res = checkInteractions(['Levothyroxine', 'Calcium Carbonate'])
      const caution = res.interactions.find((i) => i.severity === 'caution')
      expect(caution).toBeDefined()
      expect(caution?.explanation.toLowerCase()).toContain('absorption')
    })
  })

  // =========================================================================
  // 6. Order Independence Invariant (3 tests)
  // =========================================================================
  describe('Order Independence Invariant', () => {
    it('produces identical interactions for checkInteractions(["aspirin", "warfarin"]) and checkInteractions(["warfarin", "aspirin"])', () => {
      const resAB = checkInteractions(['aspirin', 'warfarin'])
      const resBA = checkInteractions(['warfarin', 'aspirin'])

      expect(resAB.interactions.length).toBe(resBA.interactions.length)
      expect(resAB.interactions[0]?.id).toBe(resBA.interactions[0]?.id)
      expect(resAB.interactions[0]?.severity).toBe(resBA.interactions[0]?.severity)
      expect(resAB.interactions[0]?.explanation).toBe(resBA.interactions[0]?.explanation)
      expect(resAB.interactions[0]?.recommendedAction).toBe(resBA.interactions[0]?.recommendedAction)
    })

    it('produces identical results for multi-drug combinations regardless of permutation', () => {
      const order1 = checkInteractions(['ibuprofen', 'paracetamol', 'warfarin'])
      const order2 = checkInteractions(['warfarin', 'ibuprofen', 'paracetamol'])
      const order3 = checkInteractions(['paracetamol', 'warfarin', 'ibuprofen'])

      const ids1 = order1.interactions.map((i) => i.id).sort()
      const ids2 = order2.interactions.map((i) => i.id).sort()
      const ids3 = order3.interactions.map((i) => i.id).sort()

      expect(ids1).toEqual(ids2)
      expect(ids2).toEqual(ids3)
    })

    it('preserves finding fields consistently irrespective of input order', () => {
      const res1 = checkInteractions(['Sildenafil', 'Nitroglycerin'])
      const res2 = checkInteractions(['Nitroglycerin', 'Sildenafil'])

      expect(res1.has_critical_findings).toBe(res2.has_critical_findings)
      expect(res1.summary_message).toBe(res2.summary_message)
    })
  })

  // =========================================================================
  // 7. Duplicate Therapy Warnings (4 tests)
  // =========================================================================
  describe('Duplicate Therapy Warnings', () => {
    it('flags same-ingredient duplicate warning when taking two paracetamol brands (Dolo + Crocin)', () => {
      const res = checkInteractions(['Dolo', 'Crocin'])
      const duplicate = res.duplicate_therapy.find((d) => d.type === 'same_ingredient')
      expect(duplicate).toBeDefined()
      expect(duplicate?.detail.toLowerCase()).toContain('paracetamol')
      expect(duplicate?.recommendedAction.toLowerCase()).toContain('doctor')
    })

    it('flags same-ingredient duplicate warning for Calpol and Paracetamol', () => {
      const res = checkInteractions(['Calpol', 'Paracetamol'])
      const duplicate = res.duplicate_therapy.find((d) => d.type === 'same_ingredient')
      expect(duplicate).toBeDefined()
      expect(duplicate?.detail.toLowerCase()).toContain('paracetamol')
    })

    it('flags same-class duplicate warning for two NSAIDs (Ibuprofen + Diclofenac)', () => {
      const res = checkInteractions(['Ibuprofen', 'Diclofenac'])
      const duplicate = res.duplicate_therapy.find((d) => d.type === 'same_class')
      expect(duplicate).toBeDefined()
      expect(duplicate?.detail.toLowerCase()).toContain('nsaid')
      expect(duplicate?.recommendedAction.toLowerCase()).toContain('doctor')
    })

    it('flags same-class duplicate warning for two PPIs (Pantoprazole + Omeprazole)', () => {
      const res = checkInteractions(['Pantoprazole', 'Omeprazole'])
      const duplicate = res.duplicate_therapy.find((d) => d.type === 'same_class')
      expect(duplicate).toBeDefined()
      expect(duplicate?.detail.toLowerCase()).toContain('proton pump inhibitor')
    })
  })

  // =========================================================================
  // 8. Allergy Conflicts (5 tests)
  // =========================================================================
  describe('Allergy Conflicts', () => {
    it('flags allergy conflict when patient with penicillin allergy takes amoxicillin', () => {
      const res = checkInteractions(['Amoxicillin'], { allergies: ['penicillin'] })
      expect(res.allergy_conflicts.length).toBeGreaterThan(0)
      expect(res.allergy_conflicts[0].matchedAllergy.toLowerCase()).toContain('penicillin')
      expect(res.allergy_conflicts[0].severity).toBe('serious')
      expect(res.has_critical_findings).toBe(true)
    })

    it('flags allergy conflict when patient with penicillin allergy takes brand Augmentin', () => {
      const res = checkInteractions(['Augmentin'], { allergies: ['penicillin'] })
      expect(res.allergy_conflicts.length).toBeGreaterThan(0)
      expect(res.allergy_conflicts[0].severity).toBe('serious')
      expect(res.has_critical_findings).toBe(true)
    })

    it('flags allergy conflict when patient with sulfa allergy takes glimepiride', () => {
      const res = checkInteractions(['Glimepiride'], { allergies: ['sulfa'] })
      expect(res.allergy_conflicts.length).toBeGreaterThan(0)
      expect(res.allergy_conflicts[0].matchedAllergy.toLowerCase()).toContain('sulfa')
    })

    it('flags cross-reactivity allergy conflict when patient with aspirin allergy takes ibuprofen', () => {
      const res = checkInteractions(['Ibuprofen'], { allergies: ['aspirin'] })
      expect(res.allergy_conflicts.length).toBeGreaterThan(0)
      expect(res.allergy_conflicts[0].explanation.toLowerCase()).toContain('nsaid')
    })

    it('does not flag allergy conflict when medication does not match allergy', () => {
      const res = checkInteractions(['Paracetamol'], { allergies: ['penicillin'] })
      expect(res.allergy_conflicts.length).toBe(0)
    })
  })

  // =========================================================================
  // 9. Condition Cautions (5 tests)
  // =========================================================================
  describe('Condition Cautions', () => {
    it('flags condition caution when patient with asthma takes ibuprofen', () => {
      const res = checkInteractions(['Ibuprofen'], { conditions: ['asthma'] })
      expect(res.condition_cautions.length).toBeGreaterThan(0)
      const caution = res.condition_cautions.find((c) => c.matchedCondition.toLowerCase().includes('asthma'))
      expect(caution).toBeDefined()
      expect(caution?.caution.toLowerCase()).toContain('asthma')
    })

    it('flags condition caution when patient with liver disease takes paracetamol', () => {
      const res = checkInteractions(['Paracetamol'], { conditions: ['liver disease'] })
      expect(res.condition_cautions.length).toBeGreaterThan(0)
      const caution = res.condition_cautions.find((c) => c.matchedCondition.toLowerCase().includes('liver'))
      expect(caution).toBeDefined()
    })

    it('flags condition caution when patient with kidney disease takes metformin', () => {
      const res = checkInteractions(['Metformin'], { conditions: ['chronic kidney disease'] })
      expect(res.condition_cautions.length).toBeGreaterThan(0)
      const caution = res.condition_cautions.find((c) => c.matchedCondition.toLowerCase().includes('kidney'))
      expect(caution).toBeDefined()
    })

    it('flags condition caution when patient with kidney disease takes telmisartan', () => {
      const res = checkInteractions(['Telmisartan'], { conditions: ['kidney disease'] })
      expect(res.condition_cautions.length).toBeGreaterThan(0)
      const caution = res.condition_cautions.find((c) => c.matchedCondition.toLowerCase().includes('kidney'))
      expect(caution).toBeDefined()
    })

    it('flags condition caution when patient with peptic ulcer takes aspirin', () => {
      const res = checkInteractions(['Aspirin'], { conditions: ['stomach ulcers'] })
      expect(res.condition_cautions.length).toBeGreaterThan(0)
      const caution = res.condition_cautions.find((c) => c.matchedCondition.toLowerCase().includes('ulcer'))
      expect(caution).toBeDefined()
    })
  })

  // =========================================================================
  // 10. Robustness, Unknown Items & Edge Cases (5 tests)
  // =========================================================================
  describe('Robustness, Unknown Items & Edge Cases', () => {
    it('places unrecognized drug names into unknown_items without crashing', () => {
      const res = checkInteractions(['XyZFakeDrug123'])
      expect(res.identified_medicines.length).toBe(0)
      expect(res.unknown_items).toContain('XyZFakeDrug123')
      expect(res.interactions.length).toBe(0)
    })

    it('handles a mixture of valid and unrecognized names gracefully', () => {
      const res = checkInteractions(['Paracetamol', 'TotallyUnknownChemical456'])
      expect(res.identified_medicines.length).toBe(1)
      expect(res.identified_medicines[0].genericName).toBe('Paracetamol')
      expect(res.unknown_items).toContain('TotallyUnknownChemical456')
    })

    it('handles empty input array safely and gracefully', () => {
      const res = checkInteractions([])
      expect(res.identified_medicines.length).toBe(0)
      expect(res.unknown_items.length).toBe(0)
      expect(res.interactions.length).toBe(0)
      expect(res.summary_message).toContain('No medication names were provided')
    })

    it('handles single medicine input safely without checking pairs', () => {
      const res = checkInteractions(['Paracetamol'])
      expect(res.identified_medicines.length).toBe(1)
      expect(res.interactions.length).toBe(0)
      expect(res.duplicate_therapy.length).toBe(0)
      expect(res.summary_message).toContain('1 checked medication')
    })

    it('handles punctuation, special characters, and excessive spacing in medicine names', () => {
      const res = checkInteractions(['   Dolo - 650  ', '  Pan (40)  '])
      expect(res.identified_medicines.map((m) => m.genericName)).toContain('Paracetamol')
      expect(res.identified_medicines.map((m) => m.genericName)).toContain('Pantoprazole')
    })
  })

  // =========================================================================
  // 11. Class-Level Rules & Severity Ordering (3 tests)
  // =========================================================================
  describe('Class-Level Rules & Severity Ordering', () => {
    it('matches class-level interaction rule (NSAID + Anticoagulant)', () => {
      // Naproxen (NSAID) + Apixaban (Factor Xa Anticoagulant)
      const res = checkInteractions(['Naproxen', 'Apixaban'])
      expect(res.interactions.length).toBeGreaterThan(0)
      const classRuleFinding = res.interactions.find((i) => i.matchedRule.isClassRule)
      expect(classRuleFinding).toBeDefined()
      expect(classRuleFinding?.severity).toBe('serious')
    })

    it('sorts interactions with serious first, caution second, and info third', () => {
      // Combining multiple items to trigger serious and caution
      const res = checkInteractions(['Ibuprofen', 'Warfarin', 'Ciprofloxacin', 'Gelusil'])
      expect(res.interactions.length).toBeGreaterThanOrEqual(2)

      const severities = res.interactions.map((i) => i.severity)
      const firstSeriousIndex = severities.indexOf('serious')
      const firstCautionIndex = severities.indexOf('caution')

      if (firstSeriousIndex !== -1 && firstCautionIndex !== -1) {
        expect(firstSeriousIndex).toBeLessThan(firstCautionIndex)
      }
    })

    it('marks has_critical_findings as true for serious interaction and false for none/caution', () => {
      const seriousRes = checkInteractions(['Sildenafil', 'Nitroglycerin'])
      expect(seriousRes.has_critical_findings).toBe(true)

      const cautionRes = checkInteractions(['Ciprofloxacin', 'Gelusil'])
      expect(cautionRes.has_critical_findings).toBe(false)
    })
  })

  // =========================================================================
  // 12. Safety Boundary Invariant in Summary Messages (2 tests)
  // =========================================================================
  describe('Safety Boundary Invariant', () => {
    it('NEVER claims "no interactions exist" when no known interactions are found', () => {
      // Paracetamol and Cetirizine (generally safe combination with no pair rule)
      const res = checkInteractions(['Paracetamol', 'Cetirizine'])
      expect(res.interactions.length).toBe(0)

      const summaryLower = res.summary_message.toLowerCase()
      expect(summaryLower).not.toContain('no interactions exist')
      expect(summaryLower).not.toContain('completely safe')
      expect(summaryLower).not.toContain('100% safe')
    })

    it('summary message explicitly cites the SafeSteps reference catalog and advises clinical consultation', () => {
      const res = checkInteractions(['Paracetamol', 'Cetirizine'])
      expect(res.summary_message).toContain('SafeSteps reference catalog')
      expect(res.summary_message).toContain('pharmacist or doctor')
    })
  })

  // =========================================================================
  // 13. Non-Directive Action Wording Invariant (2 tests)
  // =========================================================================
  describe('Non-Directive Clinical Advice Invariant', () => {
    it('all recommended actions in interaction rules use non-directive consultation language and NEVER "stop taking"', () => {
      for (const rule of INTERACTIONS) {
        const actionLower = rule.recommendedAction.toLowerCase()
        expect(actionLower).toMatch(/(doctor|pharmacist|specialist|cardiologist|oncologist|rheumatologist|prescrib|physician|psychiatrist|practitioner)/i)
        expect(actionLower).not.toContain('stop taking')
        expect(actionLower).not.toContain('discontinue immediately')
      }
    })

    it('duplicate therapy and condition caution advice advises clinical discussion without directive discontinuation', () => {
      const res = checkInteractions(['Dolo', 'Crocin'], { conditions: ['asthma'] })
      for (const dup of res.duplicate_therapy) {
        expect(dup.recommendedAction.toLowerCase()).not.toContain('stop taking')
        expect(dup.recommendedAction.toLowerCase()).toMatch(/(doctor|pharmacist)/i)
      }
      for (const cond of res.condition_cautions) {
        expect(cond.recommendedAction.toLowerCase()).not.toContain('stop taking')
        expect(cond.recommendedAction.toLowerCase()).toMatch(/(doctor|pharmacist)/i)
      }
    })
  })

  // =========================================================================
  // 14. Tool Registry Integration (4 tests)
  // =========================================================================
  describe('Tool Registry Integration', () => {
    it('registers check_drug_interaction tool and executes with medicines array', async () => {
      const tool = defaultToolRegistry.get('check_drug_interaction')
      expect(tool).toBeDefined()

      const context: AgentContext = {
        userId: 'test-user',
        language: 'en',
        conversationHistory: [],
      }

      const output = await defaultToolRegistry.execute(
        'check_drug_interaction',
        { medicines: ['Warfarin', 'Aspirin'] },
        'medication',
        context
      )

      expect(output.hasInteraction).toBe(true)
      expect(output.severity).toBe('serious')
      expect(output.summary_message).toBeDefined()
      expect(output.interactions.length).toBeGreaterThan(0)
    })

    it('supports backward compatibility with drugA and drugB inputs', async () => {
      const context: AgentContext = {
        userId: 'test-user',
        language: 'en',
        conversationHistory: [],
      }

      const output = await defaultToolRegistry.execute(
        'check_drug_interaction',
        { drugA: 'Sildenafil', drugB: 'Nitroglycerin' },
        'medication',
        context
      )

      expect(output.hasInteraction).toBe(true)
      expect(output.severity).toBe('serious')
    })

    it('automatically checks conditions and allergies present in AgentContext userProfile', async () => {
      const context: AgentContext = {
        userId: 'test-user',
        language: 'en',
        conversationHistory: [],
        userProfile: {
          conditions: ['asthma'],
          allergies: ['penicillin'],
        },
      }

      const output = await defaultToolRegistry.execute(
        'check_drug_interaction',
        { medicines: ['Ibuprofen', 'Amoxicillin'] },
        'triage',
        context
      )

      expect(output.allergy_conflicts.length).toBeGreaterThan(0)
      expect(output.condition_cautions.length).toBeGreaterThan(0)
      expect(output.has_critical_findings).toBe(true)
    })

    it('enforces agent permissions: medication and triage are allowed, report is rejected', async () => {
      const context: AgentContext = {
        userId: 'test-user',
        language: 'en',
        conversationHistory: [],
      }

      await expect(
        defaultToolRegistry.execute(
          'check_drug_interaction',
          { medicines: ['Paracetamol'] },
          'report',
          context
        )
      ).rejects.toThrow(ToolPermissionError)
    })
  })
})

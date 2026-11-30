/**
 * SafeSteps Medication Knowledge Layer - Type Definitions
 *
 * STUDENT PROJECT DATA. Values must be verified against a trusted reference
 * (for example WHO Essential Medicines, national formulary, or a licensed interaction
 * database) by a qualified person before any real use.
 */

export interface Medicine {
  id: string
  genericName: string
  aliases: string[]
  drugClass: string
  generallyUsedFor: string
  isOverTheCounter: boolean
  specialCautions: string[]
  verified: boolean
}

export type InteractionSeverity = 'info' | 'caution' | 'serious'

export interface InteractionRule {
  id: string
  item1: string // Generic name or drug class
  item2: string // Generic name or drug class
  isClassRule: boolean
  severity: InteractionSeverity
  explanation: string // At most 2 sentences
  recommendedAction: string // Always "ask your pharmacist or doctor" style, never "stop taking"
  source: string
  sourceUrl: string
  verified: boolean
}

export interface InteractionFinding {
  id: string
  severity: InteractionSeverity
  medicineA: string
  medicineB: string
  matchedRule: InteractionRule
  explanation: string
  recommendedAction: string
  source: string
  sourceUrl: string
}

export interface DuplicateWarning {
  type: 'same_ingredient' | 'same_class'
  medicineA: string
  medicineB: string
  detail: string
  recommendedAction: string
}

export interface AllergyConflict {
  medicine: string
  matchedAllergy: string
  severity: 'serious'
  explanation: string
  recommendedAction: string
}

export interface ConditionCaution {
  medicine: string
  matchedCondition: string
  caution: string
  recommendedAction: string
}

export interface CheckInteractionsResult {
  identified_medicines: Medicine[]
  unknown_items: string[]
  interactions: InteractionFinding[]
  duplicate_therapy: DuplicateWarning[]
  allergy_conflicts: AllergyConflict[]
  condition_cautions: ConditionCaution[]
  summary_message: string
  has_critical_findings: boolean
  unverified_data_warning: boolean
}

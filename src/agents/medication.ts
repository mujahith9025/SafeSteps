/**
 * SafeSteps Medication Specialist Agent
 *
 * Dedicated clinical agent for answering medication questions, drug-drug interaction inquiries,
 * duplicate therapy warnings, and condition/allergy contraindications.
 *
 * HARD SAFETY RULES:
 * 1. NEVER give, confirm, or adjust a dose.
 * 2. NEVER say "it is safe" or imply zero risk.
 * 3. NEVER tell the user to start, stop, or alter prescribed medicines.
 * 4. ALWAYS end with: "Please confirm with your pharmacist or doctor."
 * 5. Runs outputGuardrail on every generated response before transmission.
 */

import fs from 'fs/promises'
import path from 'path'
import { defaultToolRegistry, ToolRegistry } from './toolRegistry'
import { AgentContext } from './types'
import { MEDICINES } from '@/medications/data/medicines'
import { checkOutput } from '@/safety/guardrail'
import { wrapUntrustedContent } from '@/safety/wrapUntrusted'
import { generateAIResponse } from '@/lib/ai'
import { CheckInteractionsResult } from '@/medications/types'

export interface MedicationAgentInput {
  messages: Array<{ role: 'user' | 'assistant'; content: string }>
  language?: 'en' | 'ta' | 'hi'
  userId?: string | null
  userProfile?: any
  supabaseClient?: any
  conversationId?: string | null
  toolRegistry?: ToolRegistry
  extraInstruction?: string
  overrideModelCall?: (
    messages: Array<{ role: string; content: string }>,
    systemPrompt: string
  ) => Promise<string>
}

export interface MedicationAgentResult {
  type: 'question' | 'result'
  message: string
  content: string
  quick_replies: string[]
  sources: Array<{
    title: string
    source: string
    url?: string | null
    licence?: string | null
  }>
  handled_by: 'Medication'
  agent: 'medication'
  confidence: number
  toolCallsCount: number
  interactionsResult: CheckInteractionsResult | null
  urgency?: 'self_care' | 'see_doctor_soon' | 'emergency'
  headline?: string
  suggests?: string
  actions?: string[]
  warning_signs?: string[]
  flags: string[]
  is_low_confidence: boolean
}

let cachedMedicationPrompt: string | null = null

async function loadMedicationPrompt(): Promise<string> {
  if (cachedMedicationPrompt) return cachedMedicationPrompt
  const filePath = path.join(process.cwd(), 'src', 'prompts', 'medication.txt')
  try {
    cachedMedicationPrompt = await fs.readFile(filePath, 'utf-8')
    return cachedMedicationPrompt
  } catch (err) {
    console.warn('[MedicationAgent] Could not load src/prompts/medication.txt, using inline prompt.', err)
    return `You are SafeSteps Medication Specialist. Explain medications and interactions based EXCLUSIVELY on verified clinical reference data.
HARD RULES:
1. NEVER give, confirm, or adjust a dose.
2. NEVER say "it is safe".
3. NEVER tell user to start/stop medicines.
4. ALWAYS end with: "Please confirm with your pharmacist or doctor."`
  }
}

/**
 * Extracts candidate medicine names from user input and recent conversation.
 */
export async function extractCandidateMedicines(
  text: string,
  supabaseClient?: any,
  userId?: string | null
): Promise<string[]> {
  const found = new Set<string>()
  const lower = text.toLowerCase()

  // 1. Scan for all generic names and brand aliases in the catalog
  for (const med of MEDICINES) {
    // Check generic name
    const genericLower = med.genericName.toLowerCase()
    if (new RegExp(`\\b${genericLower}\\b`, 'i').test(lower)) {
      found.add(med.genericName)
    }

    // Check aliases
    for (const alias of med.aliases) {
      const aliasLower = alias.toLowerCase()
      // Skip very short aliases unless exact word match
      if (aliasLower.length >= 3 && new RegExp(`\\b${aliasLower}\\b`, 'i').test(lower)) {
        found.add(alias)
      }
    }
  }

  // 2. Check for paired phrasing: "take X with Y", "take X and Y", "combine X and Y", "mix X and Y"
  const pairRegex = /(?:take|combine|mix|with|and)\s+([a-zA-Z]{3,20})\s+(?:with|and)\s+([a-zA-Z]{3,20})/gi
  let pairMatch: RegExpExecArray | null
  while ((pairMatch = pairRegex.exec(text)) !== null) {
    const candidate1 = pairMatch[1].trim()
    const candidate2 = pairMatch[2].trim()
    const skipWords = ['food', 'water', 'milk', 'meals', 'breakfast', 'dinner', 'lunch', 'empty', 'stomach', 'other', 'these', 'those']
    if (!skipWords.includes(candidate1.toLowerCase())) found.add(candidate1)
    if (!skipWords.includes(candidate2.toLowerCase())) found.add(candidate2)
  }

  // 3. If user mentions "my medicine", "my bp medicine", "my sugar tablet", fetch user active medicines from database
  const mentionsUserMedications =
    /\b(?:my\s+(?:medicine|medicines|meds|tablet|tablets|pills?|bp\s+medicine|blood\s+pressure\s+medicine|sugar\s+medicine|current\s+meds))\b/i.test(
      lower
    )

  if (mentionsUserMedications && supabaseClient && userId) {
    try {
      const { data: userMeds } = await supabaseClient
        .from('user_medicines')
        .select('name, generic_name')
        .eq('user_id', userId)
        .eq('paused', false)

      if (userMeds && Array.isArray(userMeds)) {
        for (const m of userMeds) {
          if (m.name) found.add(m.name)
          if (m.generic_name) found.add(m.generic_name)
        }
      }
    } catch (err) {
      console.warn('[MedicationAgent] Could not load user active medicines:', err)
    }
  }

  return Array.from(found)
}

/**
 * Executes the Medication Specialist Agent turn.
 */
export async function runMedicationAgent(
  input: MedicationAgentInput
): Promise<MedicationAgentResult> {
  const registry = input.toolRegistry || defaultToolRegistry
  const latestMessage = input.messages[input.messages.length - 1]?.content || ''
  const activeLanguage = input.language || 'en'
  const flags: string[] = []
  let toolCallsCount = 0

  // 1. Extract candidate medicine names
  const candidateMedicines = await extractCandidateMedicines(
    latestMessage,
    input.supabaseClient,
    input.userId
  )

  // 2. Prepare Context for Tool Call
  const agentContext: AgentContext = {
    userId: input.userId || null,
    language: activeLanguage,
    conversationHistory: input.messages,
    conversationId: input.conversationId || null,
    userProfile: input.userProfile,
    supabaseClient: input.supabaseClient,
  }

  // 3. Execute check_drug_interaction Tool
  let interactionResult: CheckInteractionsResult | null = null

  if (candidateMedicines.length > 0) {
    try {
      interactionResult = await registry.execute<any, CheckInteractionsResult>(
        'check_drug_interaction',
        {
          medicines: candidateMedicines,
          conditions: input.userProfile?.conditions || [],
          allergies: input.userProfile?.allergies || [],
        },
        'medication',
        agentContext
      )
      toolCallsCount++
    } catch (toolErr) {
      console.error('[MedicationAgent] check_drug_interaction tool execution failed:', toolErr)
    }
  }

  // 4. If no candidate medicines were extracted or recognized
  if (!interactionResult || (candidateMedicines.length === 0 && interactionResult.unknown_items.length === 0)) {
    const clarifyingQuestion =
      activeLanguage === 'ta'
        ? 'எந்த மருந்துகளைப் பற்றி நீங்கள் தெரிந்துகொள்ள விரும்புகிறீர்கள்? மருந்துகளின் பெயர் அல்லது பிராண்ட் பெயரை (உதாரணமாக பாராசிட்டமால், டோலோ) கூறவும்.'
        : activeLanguage === 'hi'
        ? 'आप किन दवाइयों के बारे में जानना चाहते हैं? कृपया दवाई का नाम या ब्रांड (जैसे पैरासिटामोल, डोलो) बताएं।'
        : 'Which medications would you like to check? Please share the names or common brand names (such as Paracetamol, Dolo, or Ibuprofen), and what you plan to take them with.'

    const safeMessage = `${clarifyingQuestion}\n\nPlease confirm with your pharmacist or doctor.`

    return {
      type: 'question',
      message: safeMessage,
      content: safeMessage,
      quick_replies: ['Paracetamol & Ibuprofen', 'Dolo 650 & Cold medicine', 'Blood pressure medicine interaction'],
      sources: [],
      handled_by: 'Medication',
      agent: 'medication',
      confidence: 0.8,
      toolCallsCount,
      interactionsResult: null,
      flags: ['no_medication_detected'],
      is_low_confidence: false,
    }
  }

  // 5. Build Knowledge Summary for the Prompt
  const findingsSummaryParts: string[] = []

  if (interactionResult.interactions.length > 0) {
    findingsSummaryParts.push('DRUG-DRUG INTERACTIONS FOUND:')
    for (const inter of interactionResult.interactions) {
      findingsSummaryParts.push(
        `- Severity: ${inter.severity.toUpperCase()}\n  Pair: ${inter.medicineA} and ${inter.medicineB}\n  Mechanism: ${inter.explanation}\n  Recommended Action: ${inter.recommendedAction}\n  Source: ${inter.source || 'Clinical Reference'}`
      )
    }
  }

  if (interactionResult.duplicate_therapy.length > 0) {
    findingsSummaryParts.push('\nDUPLICATE THERAPY DETECTED:')
    for (const dup of interactionResult.duplicate_therapy) {
      findingsSummaryParts.push(
        `- Overlap (${dup.type}): ${dup.medicineA} and ${dup.medicineB}. Detail: ${dup.detail}`
      )
    }
  }

  if (interactionResult.allergy_conflicts.length > 0) {
    findingsSummaryParts.push('\nALLERGY CONFLICTS:')
    for (const all of interactionResult.allergy_conflicts) {
      findingsSummaryParts.push(
        `- Medicine: ${all.medicine} conflicts with patient allergy "${all.matchedAllergy}". ${all.explanation}`
      )
    }
  }

  if (interactionResult.condition_cautions.length > 0) {
    findingsSummaryParts.push('\nHEALTH CONDITION CAUTIONS:')
    for (const cond of interactionResult.condition_cautions) {
      findingsSummaryParts.push(
        `- Medicine: ${cond.medicine} requires caution with "${cond.matchedCondition}". ${cond.caution}`
      )
    }
  }

  if (interactionResult.unknown_items.length > 0) {
    findingsSummaryParts.push(
      `\nUNKNOWN ITEMS (NOT IN REFERENCE CATALOG): ${interactionResult.unknown_items.join(', ')}`
    )
  }

  if (findingsSummaryParts.length === 0) {
    findingsSummaryParts.push(
      'NO DOCUMENTED INTERACTIONS OR CONTRAINDICATIONS FOUND in the reference catalog for these identified items.'
    )
    if (interactionResult.identified_medicines.length > 0) {
      findingsSummaryParts.push('General Indications & Cautions:')
      for (const med of interactionResult.identified_medicines) {
        findingsSummaryParts.push(
          `- ${med.genericName}: Used for ${med.generallyUsedFor}. Special cautions: ${med.specialCautions.join(', ')}.`
        )
      }
    }
  }

  // 6. Assemble System & User Prompts
  const baseSystemPrompt = await loadMedicationPrompt()
  const clinicalSystemPrompt = `${baseSystemPrompt}

TARGET LANGUAGE: ${activeLanguage.toUpperCase()}

CURRENT DETERMINISTIC FINDINGS FROM KNOWLEDGE BASE:
${wrapUntrustedContent(findingsSummaryParts.join('\n'), 'MEDICINE_NAMES')}

MANDATORY RULES:
- Never give numbers for doses or intervals (no "take 500mg", no "take 2 tablets", no "every 6 hours").
- Never say "it is safe" or "safe to combine".
- State clearly if an item was unknown in the catalog.
- Conclude ALWAYS with the sentence: "Please confirm with your pharmacist or doctor."`

  // 7. Invoke Model or Override
  const messagesPayload = [
    ...input.messages.slice(-4).map((m) => ({ role: m.role, content: m.content })),
  ]

  let rawModelResponse = ''
  try {
    if (input.overrideModelCall) {
      rawModelResponse = await input.overrideModelCall(messagesPayload, clinicalSystemPrompt)
    } else {
      rawModelResponse = await generateAIResponse(messagesPayload, clinicalSystemPrompt)
    }
  } catch (err) {
    console.error('[MedicationAgent] AI model invocation error:', err)
  }

  // 8. Clean and Parse Model Response
  let parsedText = ''
  try {
    const jsonParsed = JSON.parse(rawModelResponse)
    if (typeof jsonParsed === 'string') {
      parsedText = jsonParsed
    } else if (jsonParsed.message) {
      parsedText = jsonParsed.message
    } else if (jsonParsed.text) {
      parsedText = jsonParsed.text
    } else if (jsonParsed.explanation) {
      parsedText = jsonParsed.explanation
    } else if (jsonParsed.headline && jsonParsed.suggests) {
      parsedText = `${jsonParsed.headline}\n\n${jsonParsed.suggests}`
    } else {
      parsedText = rawModelResponse
    }
  } catch {
    parsedText = rawModelResponse
  }

  // 9. Enforce Hard Safety Filters & Guardrail
  // Ban "it is safe"
  parsedText = parsedText
    .replace(/\b(?:it\s+is\s+safe|it's\s+safe|is\s+safe\s+to\s+take|safe\s+to\s+combine|completely\s+safe)\b/gi, 'no documented interaction was found in our catalog')

  // Run Output Guardrail
  const guardrailCheck = checkOutput(parsedText)
  if (!guardrailCheck.safe) {
    flags.push(`guardrail_violation_${guardrailCheck.reason}`)
    console.warn(`[MedicationAgent] Output guardrail flagged response (${guardrailCheck.reason}). Falling back to deterministic clinical guidance.`)

    // Fallback safely to deterministic knowledge layer summary
    if (interactionResult.interactions.length > 0) {
      const topInter = interactionResult.interactions[0]
      parsedText = `There is a documented interaction between ${topInter.medicineA} and ${topInter.medicineB} (${topInter.severity.toUpperCase()}).\n\n${topInter.explanation}\n\nRecommended step: ${topInter.recommendedAction}`
    } else if (interactionResult.duplicate_therapy.length > 0) {
      const topDup = interactionResult.duplicate_therapy[0]
      parsedText = `Possible duplicate medication detected: ${topDup.medicineA} and ${topDup.medicineB} (${topDup.type}).\n\n${topDup.detail}`
    } else {
      parsedText = `No known interaction between these items was found in our reference catalog. However, our catalog is not exhaustive, and individual health factors can affect how medicines work.`
    }
  }

  // 10. Enforce Mandatory Closing Phrase
  const mandatoryClosing = 'Please confirm with your pharmacist or doctor.'
  if (!parsedText.includes(mandatoryClosing)) {
    parsedText = `${parsedText.trim()}\n\n${mandatoryClosing}`
  }

  // 11. Extract Verified Sources
  const sources = interactionResult.interactions
    .filter((i) => i.source)
    .map((i) => ({
      title: i.source || 'British National Formulary / NHS Guidance',
      source: i.source || 'SafeSteps Medication Knowledge Base',
      url: i.sourceUrl || null,
      licence: 'Clinical Reference (Open Data / NHS / BNF)',
    }))

  // 12. Determine Confidence
  let confidence = 0.95
  if (interactionResult.unknown_items.length > 0) {
    confidence = 0.65
    flags.push('has_unknown_items')
  }
  if (interactionResult.has_critical_findings) {
    flags.push('critical_interaction_present')
  }

  // 13. Determine Quick Replies
  const quickReplies: string[] = [
    'Check another medicine',
    'View My Medicines schedule',
    'Open interaction checker',
  ]

  const isCritical = interactionResult.has_critical_findings

  return {
    type: isCritical ? 'result' : 'question',
    message: parsedText,
    content: parsedText,
    quick_replies: quickReplies,
    sources,
    handled_by: 'Medication',
    agent: 'medication',
    confidence,
    toolCallsCount,
    interactionsResult: interactionResult,
    flags,
    is_low_confidence: confidence < 0.6,
    ...(isCritical
      ? {
          urgency: 'see_doctor_soon',
          headline: 'Potential Medication Interaction Detected',
          suggests: parsedText,
          actions: [
            'Do not change or stop your medication without speaking to a clinician',
            'Contact your pharmacist or prescribing doctor to review this combination',
          ],
          warning_signs: [
            'Severe stomach pain or black tarry stools',
            'Unexplained bruising or bleeding',
            'Dizziness, fainting, or irregular pulse',
          ],
        }
      : {}),
  }
}

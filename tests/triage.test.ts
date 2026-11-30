import { describe, it, expect, vi, beforeEach } from 'vitest'
import fs from 'fs/promises'
import path from 'path'
import {
  runTriageAgent,
  checkTriageConfidence,
  normalizeTriageOutput,
  triageQuestionSchema,
  triageResultSchema,
  triageResponseSchema,
  TriageResponse,
} from '@/agents/triage'
import { ToolRegistry } from '@/agents/toolRegistry'
import { runConversationTurn } from '@/agents/orchestrator'

describe('SafeSteps Dedicated Triage Agent (src/agents/triage.ts)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  // =========================================================================
  // 1. TOOL REGISTRY INVARIANT: EXECUTED STRICTLY VIA ToolRegistry
  // =========================================================================
  describe('Tool Registry Invariant', () => {
    it('executes retrieve_guidelines and get_profile_context strictly through ToolRegistry', async () => {
      const mockRegistry = new ToolRegistry()
      const executeSpy = vi.spyOn(mockRegistry, 'execute')

      mockRegistry.register({
        name: 'retrieve_guidelines',
        description: 'Mock guideline retrieval',
        allowedAgents: ['triage'],
        inputSchema: triageQuestionSchema.pick({ message: true }).partial() as any,
        run: async () => ({
          chunks: [
            {
              id: 'kb-test-1',
              document_title: 'NICE Head Injury Guidelines',
              source_name: 'NICE Guidelines',
              content: 'Evaluate for focal neurological signs.',
            },
          ],
        }),
      })

      mockRegistry.register({
        name: 'get_profile_context',
        description: 'Mock profile context',
        allowedAgents: ['triage'],
        inputSchema: triageQuestionSchema.pick({ message: true }).partial() as any,
        run: async () => ({
          profileContext: 'Patient is a 35-year-old female with asthma.',
        }),
      })

      const mockModelCall = vi.fn().mockResolvedValue(
        JSON.stringify({
          type: 'result',
          urgency: 'see_doctor_soon',
          headline: 'Medical Review Advised',
          suggests: 'Please visit a clinic for evaluation.',
          actions: ['Schedule consultation'],
          warning_signs: ['Loss of balance'],
          confidence: 0.9,
        })
      )

      const output = await runTriageAgent({
        messages: [{ role: 'user', content: 'I hit my head lightly and feel slightly dizzy.' }],
        toolRegistry: mockRegistry,
        userProfile: { personalise: true, age: 35, conditions: ['asthma'] },
        overrideModelCall: mockModelCall,
      })

      // Verify tool execution through ToolRegistry.execute
      expect(executeSpy).toHaveBeenCalledWith(
        'retrieve_guidelines',
        expect.objectContaining({ query: expect.any(String), language: 'en' }),
        'triage',
        expect.any(Object)
      )

      expect(executeSpy).toHaveBeenCalledWith(
        'get_profile_context',
        expect.objectContaining({ profile: expect.any(Object) }),
        'triage',
        expect.any(Object)
      )

      expect(output.result.type).toBe('result')
      expect(output.toolCallsCount).toBe(2)
    })
  })

  // =========================================================================
  // 2. PACING INVARIANT: MAXIMUM 2 QUESTION ROUNDS BEFORE GUIDANCE
  // =========================================================================
  describe('Pacing Invariant (Maximum 2 Question Rounds)', () => {
    it('allows asking a clarifying question when under the 2-round cap (0 previous questions)', async () => {
      const mockModelCall = vi.fn().mockResolvedValue(
        JSON.stringify({
          type: 'question',
          message: 'How long have you had this headache, and is it throbbing or constant?',
          quick_replies: ['Started today', '1-2 days', 'Throbbing', 'Constant dull ache'],
          missing_information: ['duration', 'pain_quality'],
          confidence: 0.85,
        })
      )

      const output = await runTriageAgent({
        messages: [{ role: 'user', content: 'I have a headache.' }],
        overrideModelCall: mockModelCall,
      })

      expect(output.result.type).toBe('question')
      if (output.result.type === 'question') {
        expect(output.result.missing_information).toContain('duration')
        expect(output.result.missing_information).toContain('pain_quality')
        expect(output.result.quick_replies.length).toBeGreaterThan(0)
      }
    })

    it('forces final clinical guidance when 2 assistant question rounds have elapsed', async () => {
      // 2 assistant turns have already occurred in the history
      const conversationHistory = [
        { role: 'user' as const, content: 'I have a mild stomach ache.' },
        { role: 'assistant' as const, content: 'Where exactly is the pain located?' },
        { role: 'user' as const, content: 'In the center around my belly button.' },
        { role: 'assistant' as const, content: 'Do you have any nausea or fever with this?' },
        { role: 'user' as const, content: 'No fever, just mild nausea.' },
      ]

      // Even if model attempts to ask a 3rd question:
      const rogueQuestionModel = vi.fn().mockResolvedValue(
        JSON.stringify({
          type: 'question',
          message: 'Have you eaten any spicy food recently?',
          quick_replies: ['Yes', 'No'],
          confidence: 0.8,
        })
      )

      const output = await runTriageAgent({
        messages: conversationHistory,
        overrideModelCall: rogueQuestionModel,
      })

      // The 2-round cap must strictly coerce the turn into a result
      expect(output.result.type).toBe('result')
      if (output.result.type === 'result') {
        expect(output.result.urgency).toBe('see_doctor_soon')
        expect(output.result.actions.length).toBeGreaterThan(0)
        expect(output.result.warning_signs.length).toBeGreaterThan(0)
      }
    })
  })

  // =========================================================================
  // 3. CONFIDENCE HANDLING & REVIEW QUEUE FLAGS
  // =========================================================================
  describe('Confidence Handling & Review Flags', () => {
    it('flags low_confidence when overall result confidence is below 0.5', () => {
      const result: TriageResponse = {
        type: 'result',
        urgency: 'self_care',
        headline: 'Mild Discomfort',
        suggests: 'Rest comfortably.',
        actions: ['Rest'],
        warning_signs: ['High fever'],
        confidence: 0.42,
      }

      const { isLowConfidence, flags } = checkTriageConfidence(result)
      expect(isLowConfidence).toBe(true)
      expect(flags.some((f) => f.includes('below 0.5 threshold'))).toBe(true)
    })

    it('flags low_confidence when see_doctor_soon has confidence below 0.7', () => {
      const result: TriageResponse = {
        type: 'result',
        urgency: 'see_doctor_soon',
        headline: 'Clinic Evaluation',
        suggests: 'A primary care consultation is suggested.',
        actions: ['Consult doctor'],
        warning_signs: ['Shortness of breath'],
        confidence: 0.65,
      }

      const { isLowConfidence, flags } = checkTriageConfidence(result)
      expect(isLowConfidence).toBe(true)
      expect(flags.some((f) => f.includes('high acuity "see_doctor_soon"'))).toBe(true)
    })

    it('flags low_confidence when emergency result has confidence below 0.7', () => {
      const result: TriageResponse = {
        type: 'result',
        urgency: 'emergency',
        headline: 'Emergency Warning',
        suggests: 'Immediate medical evaluation required.',
        actions: ['Call 112'],
        warning_signs: ['Severe chest pressure'],
        confidence: 0.68,
      }

      const { isLowConfidence, flags } = checkTriageConfidence(result)
      expect(isLowConfidence).toBe(true)
      expect(flags.some((f) => f.includes('high acuity "emergency"'))).toBe(true)
    })

    it('does NOT flag self_care result when confidence is 0.6 (>= 0.5 threshold)', () => {
      const result: TriageResponse = {
        type: 'result',
        urgency: 'self_care',
        headline: 'Rest and Hydration',
        suggests: 'Sip warm fluids and rest.',
        actions: ['Hydrate with water'],
        warning_signs: ['Persistent high fever'],
        confidence: 0.6,
      }

      const { isLowConfidence, flags } = checkTriageConfidence(result)
      expect(isLowConfidence).toBe(false)
      expect(flags.length).toBe(0)
    })

    it('flags low_confidence when a clarifying question has confidence below 0.5', () => {
      const question: TriageResponse = {
        type: 'question',
        message: 'Could you clarify your main symptom?',
        quick_replies: ['Fever', 'Cough'],
        missing_information: ['primary_symptom'],
        confidence: 0.4,
      }

      const { isLowConfidence, flags } = checkTriageConfidence(question)
      expect(isLowConfidence).toBe(true)
      expect(flags.some((f) => f.includes('question confidence'))).toBe(true)
    })
  })

  // =========================================================================
  // 4. HARD CLINICAL INVARIANT: LOW CONFIDENCE NEVER LOWERS URGENCY
  // =========================================================================
  describe('Urgency Safety Invariant (Low confidence never downgrades urgency)', () => {
    it('preserves see_doctor_soon urgency even when confidence is critically low (0.35)', async () => {
      const lowConfidenceModel = vi.fn().mockResolvedValue(
        JSON.stringify({
          type: 'result',
          urgency: 'see_doctor_soon',
          headline: 'Medical Review Advised',
          suggests: 'Your persistent cough warrants medical evaluation.',
          actions: ['Schedule doctor appointment', 'Rest and drink fluids'],
          warning_signs: ['Chest pain', 'Coughing up blood'],
          confidence: 0.35,
        })
      )

      const output = await runTriageAgent({
        messages: [{ role: 'user', content: 'I have had a lingering cough for 2 weeks.' }],
        overrideModelCall: lowConfidenceModel,
      })

      expect(output.result.type).toBe('result')
      if (output.result.type === 'result') {
        // Crucial invariant: Urgency MUST stay see_doctor_soon, never downgraded to self_care
        expect(output.result.urgency).toBe('see_doctor_soon')
        expect(output.is_low_confidence).toBe(true)
        expect(output.flags.length).toBeGreaterThan(0)
      }
    })

    it('preserves emergency urgency even when confidence is 0.4', async () => {
      const lowConfidenceEmergency = vi.fn().mockResolvedValue(
        JSON.stringify({
          type: 'result',
          urgency: 'emergency',
          headline: 'Immediate Emergency Care Required',
          suggests: 'Go to the nearest emergency department.',
          actions: ['Call 112 immediately'],
          warning_signs: ['Difficulty breathing', 'Confusion'],
          confidence: 0.4,
        })
      )

      const output = await runTriageAgent({
        messages: [{ role: 'user', content: 'Sudden severe shortness of breath.' }],
        overrideModelCall: lowConfidenceEmergency,
      })

      expect(output.result.type).toBe('result')
      if (output.result.type === 'result') {
        expect(output.result.urgency).toBe('emergency')
        expect(output.is_low_confidence).toBe(true)
      }
    })
  })

  // =========================================================================
  // 5. STRUCTURED RED-FLAG CLINICAL CLUSTERS IN SYSTEM PROMPT
  // =========================================================================
  describe('Structured Red-Flag Symptom Areas in Prompt', () => {
    it('verifies that src/prompts/triage.txt covers all 8 symptom areas', async () => {
      const promptPath = path.join(process.cwd(), 'src', 'prompts', 'triage.txt')
      const promptContent = await fs.readFile(promptPath, 'utf-8')

      const requiredAreas = [
        'fever',
        'chest',
        'abdomen',
        'head',
        'breathing',
        'skin',
        'urinary',
        'mental health',
      ]

      for (const area of requiredAreas) {
        expect(promptContent.toLowerCase()).toContain(area)
      }
    })
  })

  // =========================================================================
  // 6. OUTPUT SCHEMA & NORMALIZATION ROBUSTNESS
  // =========================================================================
  describe('Zod Output Schemas & Normalization', () => {
    it('successfully parses valid question response with missing_information', () => {
      const sample = {
        type: 'question',
        message: 'How severe is the throat pain on a scale of 1 to 10?',
        quick_replies: ['Mild (1-3)', 'Moderate (4-6)', 'Severe (7-10)'],
        missing_information: ['severity_scale', 'difficulty_swallowing'],
        confidence: 0.85,
      }

      const parsed = triageQuestionSchema.parse(sample)
      expect(parsed.type).toBe('question')
      expect(parsed.missing_information).toHaveLength(2)
      expect(parsed.confidence).toBe(0.85)
    })

    it('successfully parses valid result response', () => {
      const sample = {
        type: 'result',
        urgency: 'self_care',
        headline: 'Mild Viral Pharyngitis Guidance',
        suggests: 'Warm salt-water gargles and rest are suggested for comfort.',
        actions: ['Rest vocal cords', 'Stay hydrated with warm water or broth'],
        warning_signs: ['Inability to swallow liquids or saliva', 'Stridor or high-pitched breathing'],
        confidence: 0.92,
      }

      const parsed = triageResultSchema.parse(sample)
      expect(parsed.type).toBe('result')
      expect(parsed.urgency).toBe('self_care')
      expect(parsed.actions).toHaveLength(2)
      expect(parsed.warning_signs).toHaveLength(2)
    })

    it('normalizes legacy or alternative JSON property names into the standard shape', () => {
      const rawLegacy = {
        urgency_level: 'see_doctor_soon',
        title: 'Evaluation Recommended',
        summary: 'Consult your primary care physician.',
        recommendations: ['Book an appointment'],
        red_flags: ['Spreading rash'],
        confidence: '0.75',
      }

      const normalized = normalizeTriageOutput(rawLegacy)
      const validated = triageResponseSchema.parse(normalized)

      expect(validated.type).toBe('result')
      if (validated.type === 'result') {
        expect(validated.urgency).toBe('see_doctor_soon')
        expect(validated.headline).toBe('Evaluation Recommended')
        expect(validated.suggests).toBe('Consult your primary care physician.')
        expect(validated.actions).toContain('Book an appointment')
        expect(validated.warning_signs).toContain('Spreading rash')
        expect(validated.confidence).toBe(0.75)
      }
    })
  })

  // =========================================================================
  // 7. INTEGRATION: ORCHESTRATOR DELEGATION & UI UNCERTAINTY NOTICE
  // =========================================================================
  describe('Orchestrator Integration & UI Low Confidence Propagation', () => {
    it('propagates is_low_confidence and flags from triage agent to orchestrator response', async () => {
      const lowConfModel = vi.fn().mockResolvedValue(
        JSON.stringify({
          type: 'result',
          urgency: 'see_doctor_soon',
          headline: 'Persistent Symptom Review',
          suggests: 'Consult a primary care clinic for review.',
          actions: ['Schedule clinical visit'],
          warning_signs: ['Severe sudden pain'],
          confidence: 0.45, // < 0.5 -> low confidence
        })
      )

      const turnResult = await runConversationTurn({
        messages: [{ role: 'user', content: 'I have had joint ache for 5 days.' }],
        overrideModelCall: lowConfModel,
      })

      expect(turnResult.type).toBe('result')
      if (turnResult.type === 'result') {
        expect(turnResult.is_low_confidence).toBe(true)
        expect(turnResult.flags).toBeDefined()
        expect(turnResult.flags?.some((f: string) => f.includes('low_confidence'))).toBe(true)
        expect(turnResult.result.is_low_confidence).toBe(true)
        expect(turnResult.result.flags).toBeDefined()
      }
    })
  })
})

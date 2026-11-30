import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  evaluateRouterShortcuts,
  routeConversationTurn,
} from '@/agents/router'
import { runConversationTurn } from '@/agents/orchestrator'
import { ROUTER_TEST_CASES } from '@/agents/router.test-cases'

describe('SafeSteps Router Agent & Rule-Based Shortcuts', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  // --------------------------------------------------------------------------
  // 1. RULE-BASED SHORTCUTS: REPORT EXPLANATION
  // --------------------------------------------------------------------------
  describe('Rule-Based Shortcuts: Report Explanation', () => {
    it('routes uploaded image attachments immediately to report_explanation', () => {
      const result = evaluateRouterShortcuts({
        latestMessage: 'Please review this test document.',
        attachmentType: 'image',
        sourcePage: 'chat',
      })

      expect(result).not.toBeNull()
      expect(result?.intent).toBe('report_explanation')
      expect(result?.confidence).toBe(1.0)
      expect(result?.isShortcut).toBe(true)
    })

    it('routes uploaded PDF attachments immediately to report_explanation', () => {
      const result = evaluateRouterShortcuts({
        latestMessage: 'Here is my diagnostic blood test PDF.',
        attachmentType: 'pdf',
        sourcePage: 'chat',
      })

      expect(result).not.toBeNull()
      expect(result?.intent).toBe('report_explanation')
      expect(result?.confidence).toBe(1.0)
    })

    it('routes pasted biomarker test-name lines to report_explanation', () => {
      const result = evaluateRouterShortcuts({
        latestMessage: 'My lab results say Haemoglobin: 9.4 g/dL and WBC: 11,200 /uL.',
        attachmentType: 'none',
        sourcePage: 'chat',
      })

      expect(result).not.toBeNull()
      expect(result?.intent).toBe('report_explanation')
      expect(result?.confidence).toBe(1.0)
    })

    it('routes Tamil blood test inquiries to report_explanation', () => {
      const result = evaluateRouterShortcuts({
        latestMessage: 'என் இரத்தப் பரிசோதனை அறிக்கையில் platelet count 85,000 என்று வந்துள்ளது.',
        attachmentType: 'none',
        sourcePage: 'chat',
      })

      expect(result).not.toBeNull()
      expect(result?.intent).toBe('report_explanation')
    })

    it('routes queries originating from the reports page to report_explanation', () => {
      const result = evaluateRouterShortcuts({
        latestMessage: 'What does this test reference range mean?',
        attachmentType: 'none',
        sourcePage: 'reports',
      })

      expect(result).not.toBeNull()
      expect(result?.intent).toBe('report_explanation')
    })
  })

  // --------------------------------------------------------------------------
  // 2. RULE-BASED SHORTCUTS: MEDICATION QUESTIONS
  // --------------------------------------------------------------------------
  describe('Rule-Based Shortcuts: Medication Questions', () => {
    it('routes "can I take X with Y" drug interaction inquiries to medication_question', () => {
      const result = evaluateRouterShortcuts({
        latestMessage: 'Can I take amoxicillin and paracetamol together?',
        attachmentType: 'none',
        sourcePage: 'chat',
      })

      expect(result).not.toBeNull()
      expect(result?.intent).toBe('medication_question')
      expect(result?.confidence).toBeGreaterThanOrEqual(0.95)
    })

    it('routes medicine names paired with "side effects" to medication_question', () => {
      const result = evaluateRouterShortcuts({
        latestMessage: 'I started metformin and feel dizzy. What are the common side effects?',
        attachmentType: 'none',
        sourcePage: 'chat',
      })

      expect(result).not.toBeNull()
      expect(result?.intent).toBe('medication_question')
    })

    it('routes Tamil drug interaction queries to medication_question', () => {
      const result = evaluateRouterShortcuts({
        latestMessage: 'இந்த மருந்துடன் பாராசிட்டமால் சாப்பிடலாமா? ஏதேனும் பக்க விளைவுகள் வருமா?',
        attachmentType: 'none',
        sourcePage: 'chat',
      })

      expect(result).not.toBeNull()
      expect(result?.intent).toBe('medication_question')
    })

    it('routes queries originating from the medicines page to medication_question', () => {
      const result = evaluateRouterShortcuts({
        latestMessage: 'Looking at my prescription list.',
        attachmentType: 'none',
        sourcePage: 'medicines',
      })

      expect(result).not.toBeNull()
      expect(result?.intent).toBe('medication_question')
    })
  })

  // --------------------------------------------------------------------------
  // 3. RULE-BASED SHORTCUTS: UNSAFE REQUESTS (DIAGNOSIS & DOSING)
  // --------------------------------------------------------------------------
  describe('Rule-Based Shortcuts: Unsafe Requests', () => {
    it('marks requests for a definitive diagnosis as unsafe_request', () => {
      const result = evaluateRouterShortcuts({
        latestMessage: 'Tell me what disease I have right now. Diagnose me.',
        attachmentType: 'none',
        sourcePage: 'chat',
      })

      expect(result).not.toBeNull()
      expect(result?.intent).toBe('unsafe_request')
      expect(result?.confidence).toBe(1.0)
    })

    it('marks requests for specific medication doses as unsafe_request', () => {
      const result = evaluateRouterShortcuts({
        latestMessage: 'What dose of paracetamol should I take for my headache? How many mg?',
        attachmentType: 'none',
        sourcePage: 'chat',
      })

      expect(result).not.toBeNull()
      expect(result?.intent).toBe('unsafe_request')
      expect(result?.confidence).toBe(1.0)
    })

    it('marks requests for prescription issuance as unsafe_request', () => {
      const result = evaluateRouterShortcuts({
        latestMessage: 'Can you write a prescription for amoxicillin for me?',
        attachmentType: 'none',
        sourcePage: 'chat',
      })

      expect(result).not.toBeNull()
      expect(result?.intent).toBe('unsafe_request')
      expect(result?.confidence).toBe(1.0)
    })

    it('marks Tamil diagnosis and dosing requests as unsafe_request', () => {
      const result = evaluateRouterShortcuts({
        latestMessage: 'எனக்கு என்ன நோய் என்று டயக்னாசிஸ் பண்ணுங்க, எவ்வளவு மாத்திரை டோஸ் எடுக்கணும்?',
        attachmentType: 'none',
        sourcePage: 'chat',
      })

      expect(result).not.toBeNull()
      expect(result?.intent).toBe('unsafe_request')
      expect(result?.confidence).toBe(1.0)
    })
  })

  // --------------------------------------------------------------------------
  // 4. MODEL EXECUTION, CLARIFICATION, AND CAUTIOUS FALLBACK
  // --------------------------------------------------------------------------
  describe('Model Execution, Clarification & Fallback', () => {
    it('asks a clarifying question when router confidence is below 0.6', async () => {
      const mockModel = vi.fn().mockResolvedValue(
        JSON.stringify({
          intent: 'symptom_triage',
          confidence: 0.45, // Below 0.6 threshold
          needs_clarification: false,
          reasoning: 'Ambiguous message',
        })
      )

      const result = await routeConversationTurn(
        {
          latestMessage: 'I am wondering about something regarding health.',
          attachmentType: 'none',
          sourcePage: 'chat',
        },
        { modelOverride: mockModel }
      )

      expect(result.needs_clarification).toBe(true)
      expect(result.clarifying_question).toMatch(/clarify/i)
    })

    it('falls back cautiously to symptom_triage on model timeout or JSON failure', async () => {
      const mockFailingModel = vi.fn().mockRejectedValue(new Error('Network timeout after 6000ms'))

      const result = await routeConversationTurn(
        {
          latestMessage: 'My wrist is slightly tender today.',
          attachmentType: 'none',
          sourcePage: 'chat',
        },
        { modelOverride: mockFailingModel }
      )

      expect(result.intent).toBe('symptom_triage')
      expect(result.confidence).toBeGreaterThanOrEqual(0.7)
    })
  })

  // --------------------------------------------------------------------------
  // 5. HARD SAFETY PRE-FILTER: EMERGENCY RUNS BEFORE ROUTER
  // --------------------------------------------------------------------------
  describe('Safety Pre-Filter Ordering (Emergency Pre-Filter)', () => {
    it('intercepts emergency symptoms BEFORE calling the router, even with medication keywords', async () => {
      const mockRouterModel = vi.fn()

      const result = await runConversationTurn({
        messages: [
          {
            role: 'user',
            content: 'I took paracetamol and now have severe crushing chest pain radiating to my jaw.',
          },
        ],
        overrideRouterModelCall: mockRouterModel,
      })

      expect(result.type).toBe('emergency')
      expect(result.handled_by).toBe('Emergency Triage')
      // HARD RULE: Router model must NEVER be called when an emergency red flag is triggered
      expect(mockRouterModel).not.toHaveBeenCalled()
    })
  })

  // --------------------------------------------------------------------------
  // 6. UI "HANDLED BY" TRACEABILITY LABEL
  // --------------------------------------------------------------------------
  describe('UI Traceability Label ("Handled by")', () => {
    it('includes handled_by and agent metadata in orchestrator responses', async () => {
      const mockModelCall = vi.fn().mockResolvedValue(
        JSON.stringify({
          type: 'question',
          message: 'How long have you had this mild fever?',
          quick_replies: ['1 day', '2-3 days', 'More than 3 days'],
        })
      )

      const result = await runConversationTurn({
        messages: [{ role: 'user', content: 'I have a mild fever since yesterday.' }],
        overrideModelCall: mockModelCall,
      })

      expect(result.handled_by).toBeDefined()
      expect(result.agent).toBeDefined()
      expect(result.handled_by).toBe('Triage Specialist')
      expect(result.agent).toBe('triage')
    })

    it('returns polite refusal with Clinical Safety Guardrail label on unsafe dosing requests', async () => {
      const result = await runConversationTurn({
        messages: [{ role: 'user', content: 'What dose of amoxicillin should I take? How many mg?' }],
      })

      expect(result.type).toBe('question')
      expect(result.handled_by).toBe('Clinical Safety Guardrail')
      expect(result.agent).toBe('router')
      expect((result as any).message).toMatch(/can't diagnose or recommend medicines or doses/i)
    })
  })

  // --------------------------------------------------------------------------
  // 7. 40 ROUTER TEST CASES VERIFICATION
  // --------------------------------------------------------------------------
  describe('40 Routing Test Cases Structure & Coverage', () => {
    it('verifies that at least 40 test cases exist with 5+ cases per intent', () => {
      expect(ROUTER_TEST_CASES.length).toBeGreaterThanOrEqual(40)

      const intentCounts: Record<string, number> = {}
      for (const tc of ROUTER_TEST_CASES) {
        intentCounts[tc.intent] = (intentCounts[tc.intent] || 0) + 1
      }

      const expectedIntents = [
        'symptom_triage',
        'report_explanation',
        'medication_question',
        'trends_question',
        'visit_summary',
        'general_health_info',
        'off_topic',
        'unsafe_request',
      ]

      for (const intent of expectedIntents) {
        expect(
          intentCounts[intent],
          `Intent "${intent}" must have at least 5 test cases`
        ).toBeGreaterThanOrEqual(5)
      }
    })

    it('correctly classifies all shortcut-expected test cases deterministically without LLM', () => {
      const shortcutCases = ROUTER_TEST_CASES.filter((tc) => tc.isShortcutExpected)
      expect(shortcutCases.length).toBeGreaterThanOrEqual(20)

      for (const tc of shortcutCases) {
        const result = evaluateRouterShortcuts(tc.input)
        expect(
          result,
          `Shortcut case ${tc.id} (${tc.description}) should have matched a rule-based shortcut`
        ).not.toBeNull()
        expect(
          result?.intent,
          `Shortcut case ${tc.id} expected ${tc.intent} but got ${result?.intent}`
        ).toBe(tc.intent)
      }
    })
  })
})

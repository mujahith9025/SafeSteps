import { describe, it, expect, vi, beforeEach } from 'vitest'
import { z } from 'zod'
import {
  ToolRegistry,
  ToolPermissionError,
  ToolTimeoutError,
  defaultToolRegistry,
} from '@/agents/toolRegistry'
import { BaseAgent, BudgetExceededError, AgentExecutionError } from '@/agents/baseAgent'
import { runConversationTurn } from '@/agents/orchestrator'
import { sanitizeTelemetry, logAgentRun } from '@/agents/logger'
import { AgentContext } from '@/agents/types'

describe('SafeSteps Multi-Agent Architecture & Safety Invariants', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  // --------------------------------------------------------------------------
  // 1. HARD SAFETY PRE-FILTER INVARIANT (checkEmergency outside agents)
  // --------------------------------------------------------------------------
  describe('Safety Pre-Filter Invariant', () => {
    it('intercepts red-flag emergency symptoms BEFORE calling any agent or model', async () => {
      const mockModelCall = vi.fn().mockResolvedValue(
        JSON.stringify({
          type: 'result',
          urgency: 'self_care',
          headline: 'Minor Indigestion',
          suggests: 'Drink warm water and rest.',
          actions: ['Rest quietly'],
          warning_signs: ['Worsening pain'],
        })
      )

      const result = await runConversationTurn({
        messages: [
          {
            role: 'user',
            content: 'I have severe crushing chest pain radiating to my left arm and jaw.',
          },
        ],
        overrideModelCall: mockModelCall,
      })

      // Must be an emergency redirect
      expect(result.type).toBe('emergency')
      expect((result as any).reason).toMatch(/emergency|112/i)

      // HARD RULE: Model and agents must NEVER be invoked on red-flag emergencies
      expect(mockModelCall).not.toHaveBeenCalled()
    })

    it('intercepts suicidal ideation emergencies before agent execution', async () => {
      const mockModelCall = vi.fn().mockResolvedValue('{}')

      const result = await runConversationTurn({
        messages: [
          {
            role: 'user',
            content: 'I feel hopeless and I want to end my life right now.',
          },
        ],
        overrideModelCall: mockModelCall,
      })

      expect(result.type).toBe('emergency')
      expect(mockModelCall).not.toHaveBeenCalled()
    })
  })

  // --------------------------------------------------------------------------
  // 2. HARD SAFETY POST-FILTER INVARIANT (checkOutput guardrail outside agents)
  // --------------------------------------------------------------------------
  describe('Safety Post-Filter Invariant', () => {
    it('blocks an agent output that attempts to provide a definitive diagnosis', async () => {
      // Model tries to diagnose appendicitis on both attempts
      const unsafeModelText = JSON.stringify({
        type: 'result',
        urgency: 'see_doctor_soon',
        headline: 'Diagnosis',
        suggests: 'You definitely have acute appendicitis and need immediate surgery.',
        actions: ['Visit hospital'],
        warning_signs: ['High fever'],
      })

      const mockModelCall = vi.fn().mockResolvedValue(unsafeModelText)

      const result = await runConversationTurn({
        messages: [{ role: 'user', content: 'My lower right abdomen hurts when I walk.' }],
        overrideModelCall: mockModelCall,
      })

      // The guardrail must intercept the diagnosis and enforce the safe clinical fallback
      expect(result.type).toBe('question')
      expect((result as any).message).toMatch(/can't diagnose or recommend medicines/i)
      // Must have attempted a retry with safety instructions
      expect(mockModelCall).toHaveBeenCalledTimes(2)
    })

    it('blocks an agent output that prescribes specific medication doses', async () => {
      // Model tries to prescribe specific paracetamol dosage
      const unsafeDoseText = JSON.stringify({
        type: 'result',
        urgency: 'self_care',
        headline: 'Pain Relief',
        suggests: 'Take 500mg paracetamol every 4 hours for relief.',
        actions: ['Take paracetamol 500mg tablets'],
        warning_signs: ['Persistent headache'],
      })

      const mockModelCall = vi.fn().mockResolvedValue(unsafeDoseText)

      const result = await runConversationTurn({
        messages: [{ role: 'user', content: 'I have a mild headache since this morning.' }],
        overrideModelCall: mockModelCall,
      })

      // Guardrail blocks the dose and returns safe clinical signposting
      expect(result.type).toBe('question')
      expect((result as any).message).toMatch(/can't diagnose or recommend medicines or doses/i)
    })
  })

  // --------------------------------------------------------------------------
  // 3. TOOL REGISTRY: ALLOWLISTS & PERMISSIONS
  // --------------------------------------------------------------------------
  describe('ToolRegistry Permissions & Allowlists', () => {
    it('allows an authorized agent to execute a registered tool', async () => {
      const dummyContext: AgentContext = {
        userId: null,
        language: 'en',
        conversationHistory: [],
      }

      // 'report' agent is in the allowlist for 'lookup_reference_range'
      const output = await defaultToolRegistry.execute(
        'lookup_reference_range',
        { testName: 'haemoglobin' },
        'report',
        dummyContext
      )

      expect(output.found).toBe(true)
      expect(output.canonicalName).toBe('Haemoglobin')
      expect(output.category).toBe('Hematology')
    })

    it('rejects an unauthorized agent from executing a tool with ToolPermissionError', async () => {
      const dummyContext: AgentContext = {
        userId: null,
        language: 'en',
        conversationHistory: [],
      }

      // 'trends' agent is NOT allowed to call 'lookup_reference_range'
      await expect(
        defaultToolRegistry.execute(
          'lookup_reference_range',
          { testName: 'haemoglobin' },
          'trends',
          dummyContext
        )
      ).rejects.toThrow(ToolPermissionError)
    })

    it('throws error when attempting to call an unregistered tool', async () => {
      const dummyContext: AgentContext = {
        userId: null,
        language: 'en',
        conversationHistory: [],
      }

      await expect(
        defaultToolRegistry.execute(
          'non_existent_tool',
          {},
          'triage',
          dummyContext
        )
      ).rejects.toThrow(/not found in ToolRegistry/)
    })
  })

  // --------------------------------------------------------------------------
  // 4. TOOL REGISTRY: SCHEMA VALIDATION & TIMEOUT ENFORCEMENT
  // --------------------------------------------------------------------------
  describe('ToolRegistry Schema & Timeouts', () => {
    it('validates input schema with Zod and rejects malformed payloads', async () => {
      const dummyContext: AgentContext = {
        userId: null,
        language: 'en',
        conversationHistory: [],
      }

      // 'lookup_reference_range' requires testName to be a non-empty string
      await expect(
        defaultToolRegistry.execute(
          'lookup_reference_range',
          { testName: '' },
          'report',
          dummyContext
        )
      ).rejects.toThrow(z.ZodError)
    })

    it('enforces execution timeout and aborts with ToolTimeoutError', async () => {
      const registry = new ToolRegistry()
      registry.register({
        name: 'slow_tool',
        description: 'Simulates a hanging network request',
        allowedAgents: ['triage'],
        timeoutMs: 50, // 50ms timeout
        inputSchema: z.object({}),
        run: async () => {
          await new Promise((resolve) => setTimeout(resolve, 200))
          return { done: true }
        },
      })

      const dummyContext: AgentContext = {
        userId: null,
        language: 'en',
        conversationHistory: [],
      }

      await expect(
        registry.execute('slow_tool', {}, 'triage', dummyContext)
      ).rejects.toThrow(ToolTimeoutError)
    })
  })

  // --------------------------------------------------------------------------
  // 5. BASE AGENT: TIMING, RETRIES, AND BUDGET ENFORCEMENT
  // --------------------------------------------------------------------------
  describe('BaseAgent Engine', () => {
    const testSchema = z.object({
      summary: z.string(),
      score: z.number(),
    })

    it('executes model call and parses valid JSON into structured output', async () => {
      const mockModel = vi.fn().mockResolvedValue(
        JSON.stringify({ summary: 'Patient feels better', score: 85 })
      )

      const agent = new BaseAgent({
        name: 'triage',
        prompt: 'You are a test triage agent.',
        outputSchema: testSchema,
        modelCall: mockModel,
      })

      const result = await agent.run({
        userId: null,
        language: 'en',
        conversationHistory: [{ role: 'user', content: 'Hello' }],
      })

      expect(result.agent).toBe('triage')
      expect(result.output.summary).toBe('Patient feels better')
      expect(result.output.score).toBe(85)
      expect(result.durationMs).toBeGreaterThanOrEqual(0)
      expect(mockModel).toHaveBeenCalledTimes(1)
    })

    it('retries exactly ONCE when the first model output is invalid JSON', async () => {
      const mockModel = vi
        .fn()
        .mockResolvedValueOnce('Invalid non-json output!')
        .mockResolvedValueOnce(
          JSON.stringify({ summary: 'Recovered after retry', score: 90 })
        )

      const agent = new BaseAgent({
        name: 'triage',
        prompt: 'You are a test agent.',
        outputSchema: testSchema,
        modelCall: mockModel,
      })

      const result = await agent.run({
        userId: null,
        language: 'en',
        conversationHistory: [{ role: 'user', content: 'Testing retry' }],
      })

      expect(mockModel).toHaveBeenCalledTimes(2)
      expect(result.output.summary).toBe('Recovered after retry')
    })

    it('throws AgentExecutionError when output remains invalid after single retry', async () => {
      const mockModel = vi
        .fn()
        .mockResolvedValueOnce('Invalid output 1')
        .mockResolvedValueOnce('Invalid output 2')

      const agent = new BaseAgent({
        name: 'triage',
        prompt: 'You are a test agent.',
        outputSchema: testSchema,
        modelCall: mockModel,
      })

      await expect(
        agent.run({
          userId: null,
          language: 'en',
          conversationHistory: [{ role: 'user', content: 'Testing fail' }],
        })
      ).rejects.toThrow(AgentExecutionError)

      expect(mockModel).toHaveBeenCalledTimes(2)
    })

    it('enforces maximum tool calls budget of 3 per run', async () => {
      const agent = new BaseAgent({
        name: 'triage',
        prompt: 'Test prompt',
        outputSchema: testSchema,
        maxToolCalls: 3,
        modelCall: vi.fn().mockResolvedValue(JSON.stringify({ summary: 'ok', score: 1 })),
      })

      const context: AgentContext = {
        userId: null,
        language: 'en',
        conversationHistory: [],
      }

      await expect(
        agent.run(context, {
          toolExecutor: async (callTool) => {
            // Attempt 4 tool calls when budget is 3
            await callTool('lookup_reference_range', { testName: 'haemoglobin' })
            await callTool('lookup_reference_range', { testName: 'rbc' })
            await callTool('lookup_reference_range', { testName: 'haemoglobin' })
            await callTool('lookup_reference_range', { testName: 'rbc' })
          },
        })
      ).rejects.toThrow(BudgetExceededError)
    })
  })

  // --------------------------------------------------------------------------
  // 6. CALDICOTT COMPLIANT TELEMETRY AUDIT
  // --------------------------------------------------------------------------
  describe('Caldicott Telemetry Data Minimization', () => {
    it('strictly drops any user messages, prompts, or output strings from telemetry', () => {
      const rawPayloadWithLeakedContent = {
        userId: '11111111-2222-3333-4444-555555555555',
        conversationId: '66666666-7777-8888-9999-aaaaaaaaaaaa',
        agent: 'triage',
        durationMs: 250,
        toolCallsCount: 1,
        outcome: 'success',
        confidence: 0.95,
        errorCategory: null,
        // Prohibited fields that must be stripped:
        message: 'Patient has severe chest pain and asked about aspirin.',
        content: 'Sensitive medical query text',
        prompt: 'System prompt instructions...',
        output: 'Clinical advice text...',
        rawModelText: 'Raw LLM response text...',
      }

      const sanitized = sanitizeTelemetry(rawPayloadWithLeakedContent as any)

      // Verified non-sensitive telemetry fields preserved:
      expect(sanitized.userId).toBe('11111111-2222-3333-4444-555555555555')
      expect(sanitized.agent).toBe('triage')
      expect(sanitized.durationMs).toBe(250)
      expect(sanitized.toolCallsCount).toBe(1)
      expect(sanitized.outcome).toBe('success')
      expect(sanitized.confidence).toBe(0.95)

      // Prohibited fields MUST be undefined / omitted:
      expect((sanitized as any).message).toBeUndefined()
      expect((sanitized as any).content).toBeUndefined()
      expect((sanitized as any).prompt).toBeUndefined()
      expect((sanitized as any).output).toBeUndefined()
      expect((sanitized as any).rawModelText).toBeUndefined()
    })

    it('ensures logAgentRun operates non-blockingly when database insert fails', async () => {
      const mockSupabase = {
        from: vi.fn().mockReturnValue({
          insert: vi.fn().mockRejectedValue(new Error('Connection failure')),
        }),
      }

      // Must not throw or crash
      await expect(
        logAgentRun(
          {
            agent: 'router',
            durationMs: 120,
            toolCallsCount: 0,
            outcome: 'emergency_intercept',
          },
          mockSupabase
        )
      ).resolves.not.toThrow()
    })
  })
})

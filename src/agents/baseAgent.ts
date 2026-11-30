import fs from 'fs/promises'
import path from 'path'
import { z } from 'zod'
import { AgentName, AgentContext, AgentResult } from './types'
import { defaultToolRegistry, ToolRegistry } from './toolRegistry'
import { generateAIResponse } from '@/lib/ai'

export class BudgetExceededError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'BudgetExceededError'
  }
}

export class AgentExecutionError extends Error {
  constructor(message: string, public agent: AgentName, public rawText?: string) {
    super(message)
    this.name = 'AgentExecutionError'
  }
}

export interface BaseAgentConfig<TOutput> {
  name: AgentName
  prompt?: string
  promptFile?: string // e.g. 'system.txt' or 'health-guidance.txt'
  outputSchema: z.ZodType<TOutput>
  maxToolCalls?: number // default: 3
  stepBudget?: number // default: 3
  toolRegistry?: ToolRegistry
  modelCall?: (
    messages: Array<{ role: string; content: string }>,
    systemPrompt: string
  ) => Promise<string>
  defaultConfidence?: number // default: 0.90
}

/**
 * Strips markdown code fences (```json ... ```) and repairs common formatting issues.
 */
export function extractAndParseJson(rawText: string): any {
  if (!rawText || !rawText.trim()) {
    throw new Error('Model produced empty or whitespace output.')
  }

  const clean = rawText
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim()

  return JSON.parse(clean)
}

/**
 * BaseAgent: Foundation class for SafeSteps clinical agents.
 *
 * Enforces:
 * 1. Timed execution for telemetry
 * 2. External prompt file / string loading
 * 3. Model call with dual-engine Groq/Gemini execution
 * 4. Strict Zod output parsing with exactly ONE retry on invalid JSON
 * 5. Maximum 3 tool calls per run and step budget enforcement
 */
export class BaseAgent<TOutput = any> {
  public readonly name: AgentName
  private readonly promptText?: string
  private readonly promptFile?: string
  private readonly outputSchema: z.ZodType<TOutput>
  private readonly maxToolCalls: number
  private readonly stepBudget: number
  private readonly toolRegistry: ToolRegistry
  private readonly modelCall: (
    messages: Array<{ role: string; content: string }>,
    systemPrompt: string
  ) => Promise<string>
  private readonly defaultConfidence: number

  constructor(config: BaseAgentConfig<TOutput>) {
    this.name = config.name
    this.promptText = config.prompt
    this.promptFile = config.promptFile
    this.outputSchema = config.outputSchema
    this.maxToolCalls = config.maxToolCalls ?? 3
    this.stepBudget = config.stepBudget ?? 3
    this.toolRegistry = config.toolRegistry ?? defaultToolRegistry
    this.modelCall = config.modelCall ?? generateAIResponse
    this.defaultConfidence = config.defaultConfidence ?? 0.9
  }

  /**
   * Loads the agent system prompt from file or configured string.
   */
  async loadPrompt(): Promise<string> {
    if (this.promptText) {
      return this.promptText
    }

    if (this.promptFile) {
      const fullPath = path.isAbsolute(this.promptFile)
        ? this.promptFile
        : path.join(process.cwd(), 'src', 'prompts', this.promptFile)

      try {
        return await fs.readFile(fullPath, 'utf-8')
      } catch (err: any) {
        throw new Error(
          `[BaseAgent:${this.name}] Failed to load prompt file at "${fullPath}": ${err.message}`
        )
      }
    }

    throw new Error(
      `[BaseAgent:${this.name}] Neither prompt nor promptFile was specified in agent configuration.`
    )
  }

  /**
   * Executes a tool under the agent's budget and allowlist constraints.
   */
  async callTool<TIn = any, TOut = any>(
    toolName: string,
    input: TIn,
    context: AgentContext,
    state: { toolCallsCount: number; stepsUsed: number }
  ): Promise<TOut> {
    if (state.toolCallsCount >= this.maxToolCalls) {
      throw new BudgetExceededError(
        `Agent "${this.name}" exceeded maximum tool calls budget of ${this.maxToolCalls}.`
      )
    }

    if (state.stepsUsed >= this.stepBudget) {
      throw new BudgetExceededError(
        `Agent "${this.name}" exceeded step budget of ${this.stepBudget}.`
      )
    }

    state.toolCallsCount++
    state.stepsUsed++

    return await this.toolRegistry.execute<TIn, TOut>(
      toolName,
      input,
      this.name,
      context
    )
  }

  /**
   * Executes the agent run for a conversation turn.
   */
  async run(
    context: AgentContext,
    options?: {
      overridePrompt?: string
      additionalInstructions?: string
      toolExecutor?: (
        callTool: <TIn, TOut>(toolName: string, input: TIn) => Promise<TOut>
      ) => Promise<void>
    }
  ): Promise<AgentResult<TOutput>> {
    const startTime = Date.now()
    const state = { toolCallsCount: 0, stepsUsed: 0 }

    // 1. Tool execution phase if a tool executor hook is provided
    if (options?.toolExecutor) {
      const boundCallTool = async <TIn, TOut>(toolName: string, input: TIn): Promise<TOut> => {
        return await this.callTool<TIn, TOut>(toolName, input, context, state)
      }
      await options.toolExecutor(boundCallTool)
    }

    // 2. Load system prompt
    let systemPrompt = options?.overridePrompt || (await this.loadPrompt())
    if (options?.additionalInstructions) {
      systemPrompt += `\n\n${options.additionalInstructions}`
    }

    // 3. Format conversation history for model
    const messages = context.conversationHistory.map((m) => ({
      role: m.role,
      content: m.content,
    }))

    // 4. First model call attempt
    let rawText = ''
    let parsedData: TOutput | null = null
    let parseError: string | null = null

    try {
      rawText = await this.modelCall(messages, systemPrompt)
      const rawJson = extractAndParseJson(rawText)
      const validation = this.outputSchema.safeParse(rawJson)

      if (validation.success) {
        parsedData = validation.data
      } else {
        parseError = validation.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')
      }
    } catch (err: any) {
      parseError = err.message || 'JSON parsing error'
    }

    // 5. Exactly ONE retry on invalid JSON / schema mismatch
    if (!parsedData) {
      const retryPrompt = `${systemPrompt}\n\nIMPORTANT: Your previous response was invalid JSON or failed the schema: ${parseError}. Please output ONLY valid JSON matching the schema.`

      try {
        rawText = await this.modelCall(messages, retryPrompt)
        const rawJson = extractAndParseJson(rawText)
        const validation = this.outputSchema.safeParse(rawJson)

        if (validation.success) {
          parsedData = validation.data
        } else {
          parseError = validation.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')
        }
      } catch (retryErr: any) {
        parseError = retryErr.message || 'Retry JSON parsing error'
      }
    }

    const durationMs = Date.now() - startTime

    if (!parsedData) {
      throw new AgentExecutionError(
        `Agent "${this.name}" failed schema validation after 1 retry: ${parseError}`,
        this.name,
        rawText
      )
    }

    return {
      agent: this.name,
      output: parsedData,
      sources: context.retrievedSources || [],
      confidence: this.defaultConfidence,
      durationMs,
      toolCallsCount: state.toolCallsCount,
      rawModelText: rawText,
    }
  }
}

/**
 * Functional wrapper for executing a BaseAgent run directly.
 */
export async function runBaseAgent<TOutput = any>(
  config: BaseAgentConfig<TOutput>,
  context: AgentContext,
  options?: {
    overridePrompt?: string
    additionalInstructions?: string
    toolExecutor?: (
      callTool: <TIn, TOut>(toolName: string, input: TIn) => Promise<TOut>
    ) => Promise<void>
  }
): Promise<AgentResult<TOutput>> {
  const agent = new BaseAgent<TOutput>(config)
  return await agent.run(context, options)
}

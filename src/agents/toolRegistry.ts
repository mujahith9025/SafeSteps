import { z } from 'zod'
import { Tool, AgentName, AgentContext } from './types'
import { retrieveContext } from '@/lib/retrieval'
import { COMMON_LAB_TESTS } from '@/reports/referenceRanges'
import { buildProfileContext } from '@/lib/profileContext'
import { parseReportText } from '@/reports/parseText'
import { checkInteractions } from '@/medications'

export class ToolPermissionError extends Error {
  constructor(toolName: string, agentName: AgentName) {
    super(`Access denied: Agent "${agentName}" is not authorized to call tool "${toolName}".`)
    this.name = 'ToolPermissionError'
  }
}

export class ToolTimeoutError extends Error {
  constructor(toolName: string, timeoutMs: number) {
    super(`Tool "${toolName}" timed out after ${timeoutMs}ms.`)
    this.name = 'ToolTimeoutError'
  }
}

export class ToolRegistry {
  private tools: Map<string, Tool> = new Map()

  /**
   * Registers a new tool into the global registry.
   */
  register<TInput, TOutput>(tool: Tool<TInput, TOutput>): void {
    if (this.tools.has(tool.name)) {
      console.warn(`[ToolRegistry] Overwriting already registered tool: "${tool.name}"`)
    }
    this.tools.set(tool.name, tool)
  }

  /**
   * Retrieves a registered tool by name.
   */
  get(name: string): Tool | undefined {
    return this.tools.get(name)
  }

  /**
   * Lists all tools available to a specific agent based on its allowlist.
   */
  listToolsForAgent(agent: AgentName): Tool[] {
    return Array.from(this.tools.values()).filter(t => t.allowedAgents.includes(agent))
  }

  /**
   * Executes a tool with strict allowlist verification, input validation, execution timeout,
   * and optional output schema validation.
   */
  async execute<TInput = any, TOutput = any>(
    toolName: string,
    rawInput: TInput,
    agent: AgentName,
    context: AgentContext
  ): Promise<TOutput> {
    const tool = this.tools.get(toolName)
    if (!tool) {
      throw new Error(`Tool "${toolName}" not found in ToolRegistry.`)
    }

    // 1. Allowlist enforcement
    if (!tool.allowedAgents.includes(agent)) {
      throw new ToolPermissionError(toolName, agent)
    }

    // 2. Input validation
    const parsedInput = tool.inputSchema.parse(rawInput)

    // 3. Execution with per-tool timeout (default: 10,000ms)
    const timeoutMs = tool.timeoutMs || 10000
    let timeoutHandle: NodeJS.Timeout

    const timeoutPromise = new Promise<never>((_, reject) => {
      timeoutHandle = setTimeout(() => {
        reject(new ToolTimeoutError(toolName, timeoutMs))
      }, timeoutMs)
    })

    try {
      const executionPromise = tool.run(parsedInput, context)
      const output = await Promise.race([executionPromise, timeoutPromise])

      // 4. Output validation (if outputSchema is defined)
      if (tool.outputSchema) {
        return tool.outputSchema.parse(output) as TOutput
      }

      return output as TOutput
    } finally {
      clearTimeout(timeoutHandle!)
    }
  }
}

/**
 * Global Singleton Registry
 */
export const defaultToolRegistry = new ToolRegistry()

// ==============================================================================
// INITIAL TOOLS (Level 2 wrappers & placeholders)
// ==============================================================================

// 1. retrieve_guidelines
export const retrieveGuidelinesTool: Tool = {
  name: 'retrieve_guidelines',
  description: 'Searches the clinical knowledge base (NHS, NICE, WHO) for verified evidence and triage guidelines.',
  allowedAgents: ['router', 'triage', 'medication'],
  timeoutMs: 8000,
  inputSchema: z.object({
    query: z.string().min(1, 'Query cannot be empty'),
    language: z.enum(['en', 'ta', 'hi']).optional(),
  }),
  outputSchema: z.object({
    chunks: z.array(
      z.object({
        documentTitle: z.string(),
        sourceName: z.string(),
        content: z.string(),
        similarity: z.number().optional(),
        sourceUrl: z.string().nullable().optional(),
        licenceNote: z.string().nullable().optional(),
      })
    ),
    retrievedCount: z.number(),
  }),
  run: async (input, context) => {
    const lang = input.language || context.language || 'en'
    const chunks = await retrieveContext(input.query, lang, {
      supabaseClient: context.supabaseClient,
    })
    return {
      chunks: chunks.map(c => ({
        documentTitle: (c as any).document_title || (c as any).documentTitle || 'Clinical Reference',
        sourceName: (c as any).source_name || (c as any).sourceName || 'SafeSteps KB',
        content: c.content,
        similarity: c.similarity,
        sourceUrl: (c as any).source_url || (c as any).sourceUrl || null,
        licenceNote: (c as any).licenceNote || null,
      })),
      retrievedCount: chunks.length,
    }
  },
}

// 2. lookup_reference_range
export const lookupReferenceRangeTool: Tool = {
  name: 'lookup_reference_range',
  description: 'Looks up the clinical laboratory reference range and units for common biomarkers and lab tests.',
  allowedAgents: ['report', 'triage'],
  timeoutMs: 3000,
  inputSchema: z.object({
    testName: z.string().min(1, 'Test name cannot be empty'),
    sex: z.enum(['male', 'female', 'unspecified']).optional(),
  }),
  outputSchema: z.object({
    found: z.boolean(),
    canonicalName: z.string().optional(),
    category: z.string().optional(),
    defaultUnit: z.string().optional(),
    generalRange: z
      .object({
        low: z.number(),
        high: z.number(),
      })
      .optional(),
    criticalRange: z
      .object({
        low: z.number().optional(),
        high: z.number().optional(),
      })
      .optional(),
    description: z.string().optional(),
  }),
  run: async (input) => {
    const q = input.testName.trim().toLowerCase()
    const testList = Object.values(COMMON_LAB_TESTS)
    const match = testList.find(
      (t) =>
        t.canonicalName.toLowerCase() === q ||
        t.aliases.some((a) => a.toLowerCase() === q || q.includes(a.toLowerCase()))
    )

    if (!match) {
      return { found: false }
    }

    return {
      found: true,
      canonicalName: match.canonicalName,
      category: match.category,
      defaultUnit: match.defaultUnit,
      generalRange: match.generalRange,
      criticalRange: match.criticalRange,
      description: match.description,
    }
  },
}

// 3. get_profile_context
export const getProfileContextTool: Tool = {
  name: 'get_profile_context',
  description: 'Formats patient self-reported conditions, allergies, and age into a clinical context string.',
  allowedAgents: ['router', 'triage', 'medication', 'summary', 'trends'],
  timeoutMs: 2000,
  inputSchema: z.object({
    profile: z.any().optional(),
  }),
  outputSchema: z.object({
    profileContext: z.string().nullable(),
    hasAllergies: z.boolean(),
    hasConditions: z.boolean(),
  }),
  run: async (input, context) => {
    const profile = input.profile || context.userProfile
    if (!profile) {
      return { profileContext: null, hasAllergies: false, hasConditions: false }
    }
    const contextStr = buildProfileContext(profile)
    const hasAllergies = Array.isArray(profile.allergies) && profile.allergies.length > 0
    const hasConditions = Array.isArray(profile.conditions) && profile.conditions.length > 0

    return {
      profileContext: contextStr || null,
      hasAllergies,
      hasConditions,
    }
  },
}

// 4. save_message
export const saveMessageTool: Tool = {
  name: 'save_message',
  description: 'Safely records a conversational turn to the database for signed-in patient records.',
  allowedAgents: ['router', 'triage', 'medication', 'summary'],
  timeoutMs: 5000,
  inputSchema: z.object({
    role: z.enum(['user', 'assistant']),
    content: z.string(),
    structured: z.any().optional(),
    conversationId: z.string().optional(),
  }),
  outputSchema: z.object({
    saved: z.boolean(),
    conversationId: z.string().nullable().optional(),
  }),
  run: async (input, context) => {
    const supabase = context.supabaseClient
    const convId = input.conversationId || context.conversationId

    if (!supabase || !context.userId || !convId) {
      return { saved: false, conversationId: convId || null }
    }

    try {
      await supabase.from('messages').insert({
        conversation_id: convId,
        user_id: context.userId,
        role: input.role,
        content: input.content,
        structured: input.structured || null,
      })
      return { saved: true, conversationId: convId }
    } catch (err) {
      console.warn('[ToolRegistry] save_message non-blocking error:', err)
      return { saved: false, conversationId: convId }
    }
  },
}

// 5. check_drug_interaction (SafeSteps Deterministic Medication Knowledge Layer)
export const checkDrugInteractionTool: Tool = {
  name: 'check_drug_interaction',
  description:
    'Evaluates medication inputs against known interaction pairs, class rules, duplicate therapy, allergies, and health conditions using the deterministic knowledge base.',
  allowedAgents: ['medication', 'triage'],
  timeoutMs: 3000,
  inputSchema: z.object({
    medicines: z.array(z.string()).optional(),
    drugA: z.string().optional(),
    drugB: z.string().optional(),
    conditions: z.array(z.string()).optional(),
    allergies: z.array(z.string()).optional(),
  }),
  outputSchema: z.object({
    hasInteraction: z.boolean(),
    summary_message: z.string(),
    identified_medicines: z.array(z.any()),
    unknown_items: z.array(z.string()),
    interactions: z.array(z.any()),
    duplicate_therapy: z.array(z.any()),
    allergy_conflicts: z.array(z.any()),
    condition_cautions: z.array(z.any()),
    has_critical_findings: z.boolean(),
    unverified_data_warning: z.boolean(),
    severity: z.string().optional(),
    mechanism: z.string().optional(),
    recommendation: z.string().optional(),
  }),
  run: async (input, context) => {
    const medicineList: string[] = []
    if (Array.isArray(input.medicines) && input.medicines.length > 0) {
      medicineList.push(...input.medicines)
    }
    if (input.drugA) medicineList.push(input.drugA)
    if (input.drugB) medicineList.push(input.drugB)

    const conditions: string[] = input.conditions ? [...input.conditions] : []
    const allergies: string[] = input.allergies ? [...input.allergies] : []

    if (context?.userProfile) {
      if (Array.isArray(context.userProfile.conditions)) {
        conditions.push(...context.userProfile.conditions)
      }
      if (Array.isArray(context.userProfile.allergies)) {
        allergies.push(...context.userProfile.allergies)
      }
    }

    const result = checkInteractions(medicineList, { conditions, allergies })

    const hasInteraction =
      result.interactions.length > 0 ||
      result.duplicate_therapy.length > 0 ||
      result.allergy_conflicts.length > 0 ||
      result.condition_cautions.length > 0

    return {
      hasInteraction,
      ...result,
      severity: result.interactions[0]?.severity,
      mechanism: result.interactions[0]?.explanation,
      recommendation: result.interactions[0]?.recommendedAction,
    }
  },
}

// 6. get_trends (Placeholder for future phases)
export const getTrendsTool: Tool = {
  name: 'get_trends',
  description: 'Retrieves patient longitudinal vitals readings (BP, Glucose, Temp, Weight) over a timeframe.',
  allowedAgents: ['trends', 'summary'],
  timeoutMs: 3000,
  inputSchema: z.object({
    metric: z.enum(['blood_pressure', 'blood_sugar', 'weight', 'temperature']),
    days: z.number().default(30),
  }),
  outputSchema: z.object({
    metric: z.string(),
    readingCount: z.number(),
    average: z.string().optional(),
    isNormal: z.boolean(),
  }),
  run: async (input) => {
    return {
      metric: input.metric,
      readingCount: 0,
      average: 'N/A',
      isNormal: true,
    }
  },
}

// 7. parse_report_text
export const parseReportTextTool: Tool = {
  name: 'parse_report_text',
  description:
    'Deterministic rule-based parser that extracts biomarker names, values, units, and printed reference ranges from report text.',
  allowedAgents: ['report'],
  timeoutMs: 4000,
  inputSchema: z.object({
    text: z.string().min(1, 'Pasted text cannot be empty'),
  }),
  outputSchema: z.object({
    results: z.array(
      z.object({
        rawName: z.string(),
        value: z.number(),
        unit: z.string().nullable().optional(),
        printedLow: z.number().nullable().optional(),
        printedHigh: z.number().nullable().optional(),
        rawLine: z.string(),
      })
    ),
    unparsed: z.array(z.string()),
  }),
  run: async (input) => {
    return parseReportText(input.text)
  },
}

// 8. save_report_values
export const saveReportValuesTool: Tool = {
  name: 'save_report_values',
  description:
    'Persists structured report metadata and evaluated biomarker values to reports and report_values database tables.',
  allowedAgents: ['report'],
  timeoutMs: 8000,
  inputSchema: z.object({
    title: z.string().min(1),
    sourceType: z.enum(['file', 'text']),
    summary: z.any(),
    values: z.array(
      z.object({
        test_name: z.string(),
        value_numeric: z.number().nullable().optional(),
        value_text: z.string().nullable().optional(),
        unit: z.string().nullable().optional(),
        reference_low: z.number().nullable().optional(),
        reference_high: z.number().nullable().optional(),
        status: z.string(),
        explanation: z.string().optional(),
      })
    ),
  }),
  outputSchema: z.object({
    saved: z.boolean(),
    reportId: z.string(),
  }),
  run: async (input, context) => {
    const supabase = context.supabaseClient
    const userId = context.userId

    if (!supabase || !userId) {
      // Ephemeral ID for tests or guest mode without persistent database
      const fallbackId = `rep-${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 7)}`
      return { saved: false, reportId: fallbackId }
    }

    try {
      const { data: newReport, error: reportErr } = await supabase
        .from('reports')
        .insert({
          user_id: userId,
          title: input.title,
          source_type: input.sourceType,
          raw_text_deleted_at: new Date().toISOString(),
          summary: input.summary,
        })
        .select('id')
        .single()

      if (reportErr || !newReport) {
        console.warn('[save_report_values] Error inserting report:', reportErr)
        return { saved: false, reportId: `err-${Date.now().toString(36)}` }
      }

      const rowsToInsert = input.values.map((v: any) => ({
        report_id: newReport.id,
        user_id: userId,
        test_name: v.test_name,
        value_numeric: v.value_numeric,
        value_text: v.value_text || (v.value_numeric != null ? String(v.value_numeric) : ''),
        unit: v.unit || null,
        reference_low: v.reference_low,
        reference_high: v.reference_high,
        status: v.status,
        explanation: v.explanation || '',
        corrected_by_user: false,
      }))

      const { error: valErr } = await supabase.from('report_values').insert(rowsToInsert)
      if (valErr) {
        console.warn('[save_report_values] Error inserting report values:', valErr)
      }

      return { saved: !valErr, reportId: newReport.id }
    } catch (err) {
      console.warn('[save_report_values] Database exception:', err)
      return { saved: false, reportId: `err-${Date.now().toString(36)}` }
    }
  },
}

// Register all initial tools
defaultToolRegistry.register(retrieveGuidelinesTool)
defaultToolRegistry.register(lookupReferenceRangeTool)
defaultToolRegistry.register(getProfileContextTool)
defaultToolRegistry.register(saveMessageTool)
defaultToolRegistry.register(checkDrugInteractionTool)
defaultToolRegistry.register(getTrendsTool)
defaultToolRegistry.register(parseReportTextTool)
defaultToolRegistry.register(saveReportValuesTool)

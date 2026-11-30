import { getGeminiClient, getGeminiModel } from './gemini'
import { getGroqApiKey, callGroq } from './groq'
import { GoogleGenAI } from '@google/genai'
import { getModelTier, getAgentOutputTokenCap } from './costControls'

export interface AIUsageMetrics {
  inputTokens?: number
  outputTokens?: number
  totalTokens?: number
  modelName?: string
}

let latestAIUsage: AIUsageMetrics = {}

export function getLatestAIUsage(): AIUsageMetrics {
  return latestAIUsage
}

export function resetLatestAIUsage(): void {
  latestAIUsage = {}
}

/**
 * Invokes Gemini with JSON response MIME type and 20s timeout.
 */
export async function callGemini(
  client: GoogleGenAI,
  model: string,
  contents: { role: string; parts: { text: string }[] }[],
  systemInstruction: string,
  task: 'triage' | 'medication' | 'report' = 'triage'
): Promise<string> {
  const maxOutputTokens = getAgentOutputTokenCap(task)
  const response = await client.models.generateContent({
    model,
    contents,
    config: {
      systemInstruction,
      responseMimeType: 'application/json',
      temperature: 0.3,
      maxOutputTokens,
      thinkingConfig: {
        thinkingBudget: 0,
      },
      httpOptions: {
        timeout: 20000,
      },
      abortSignal: AbortSignal.timeout(20000),
    },
  })

  latestAIUsage = {
    inputTokens: response.usageMetadata?.promptTokenCount,
    outputTokens: response.usageMetadata?.candidatesTokenCount,
    totalTokens: response.usageMetadata?.totalTokenCount,
    modelName: model,
  }

  return response.text || ''
}

/**
 * Generates an AI response using the dual-engine strategy:
 * 1. Groq as the high-speed primary engine (~300ms latency)
 * 2. Automatic graceful fallback to Google Gemini if Groq is unconfigured or unavailable
 */
export async function generateAIResponse(
  messages: Array<{ role: string; content: string }>,
  systemPrompt: string,
  task: 'triage' | 'medication' | 'report' = 'triage'
): Promise<string> {
  if (getGroqApiKey()) {
    try {
      const groqRes = await callGroq(messages, systemPrompt)
      latestAIUsage = {
        modelName: process.env.GROQ_MODEL || 'openai/gpt-oss-120b',
      }
      return groqRes
    } catch (groqErr) {
      const errName = groqErr instanceof Error ? groqErr.name : 'GroqError'
      const errMsg = groqErr instanceof Error ? groqErr.message : String(groqErr)
      console.warn(
        `[SafeSteps AI Engine] Groq engine fallback to Gemini (Type: ${errName}, Message: ${errMsg})`
      )
    }
  }

  const client = getGeminiClient()
  const model = getModelTier(task)
  const contents = messages.map((msg) => ({
    role: msg.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: msg.content }],
  }))

  return await callGemini(client, model, contents, systemPrompt, task)
}

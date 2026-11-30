/**
 * SafeSteps Trends Specialist Agent
 *
 * Generates calm, educational, non-diagnostic longitudinal summaries from
 * pre-computed deterministic statistics.
 *
 * HARD SAFETY & PRIVACY RULES:
 * 1. NEVER receives raw patient notes (Caldicott Data Minimization).
 * 2. Receives ONLY mathematical metrics, counts, direction, and range statuses.
 * 3. Never diagnoses, never alters doses, never makes medical predictions.
 * 4. Must produce exactly 3 plain sentences + 2 doctor discussion points.
 * 5. Passes all output through checkOutput guardrail before delivery.
 * 6. In-memory caching keyed by user, metric, date range, and latest reading ID.
 */

import fs from 'fs/promises'
import path from 'path'
import { TrendStatistics } from '@/trends/types'
import { checkOutput } from '@/safety/guardrail'
import { wrapUntrustedContent } from '@/safety/wrapUntrusted'
import { getGeminiClient, getGeminiModel } from '@/lib/gemini'

export interface TrendsAgentInput {
  stats: TrendStatistics
  userId?: string | null
  language?: 'en' | 'ta' | 'hi'
  overrideModelCall?: (prompt: string, systemInstruction?: string) => Promise<string>
}

export interface TrendsAgentResult {
  summary: string
  sentences: [string, string, string]
  doctorTalkingPoints: [string, string]
  handled_by: 'Trends'
  agent: 'trends'
  cached: boolean
  metric: string
  dateRange: string
  timestamp: string
}

interface CacheEntry {
  result: TrendsAgentResult
  cachedAt: number
}

// In-memory cache: key -> CacheEntry
const trendsSummaryCache = new Map<string, CacheEntry>()

/**
 * Builds a deterministic cache key that automatically invalidates when readings change.
 */
function buildCacheKey(stats: TrendStatistics, userId?: string | null, language: string = 'en'): string {
  const uid = userId || 'anonymous'
  const latestId = stats.latest ? stats.latest.id : 'no_readings'
  const latestTs = stats.latest ? stats.latest.measured_at : 'no_ts'
  return `${uid}:${stats.metric}:${stats.dateRange}:${stats.count}:${latestId}:${latestTs}:${language}`
}

/**
 * Explicit cache invalidator (e.g. called when a reading is created or deleted).
 */
export function invalidateTrendsCache(userId?: string | null, metric?: string): void {
  const uid = userId || 'anonymous'
  for (const key of trendsSummaryCache.keys()) {
    if (key.startsWith(uid)) {
      if (!metric || key.includes(`:${metric}:`)) {
        trendsSummaryCache.delete(key)
      }
    }
  }
}

/**
 * Deterministic fallback generator when model is unavailable or output violates safety guardrails.
 */
function generateDeterministicTrendsSummary(
  stats: TrendStatistics,
  metricLabel: string
): { summary: string; sentences: [string, string, string]; doctorTalkingPoints: [string, string] } {
  const directionText =
    stats.direction === 'up'
      ? 'trended upward'
      : stats.direction === 'down'
        ? 'trended downward'
        : 'remained relatively steady'

  const timeText =
    stats.dateRange === '7d'
      ? 'last 7 days'
      : stats.dateRange === '30d'
        ? 'last 30 days'
        : stats.dateRange === '90d'
          ? 'last 90 days'
          : stats.dateRange === '1y'
            ? 'past year'
            : 'recorded timeframe'

  // Sentence 1: Trajectory
  const sentence1 = `Your ${metricLabel} readings have ${directionText} over the ${timeText}.`

  // Sentence 2: Range conformity
  const sentence2 =
    stats.percentageOutsideRange === 0
      ? 'All of your recorded readings were within your target educational range.'
      : `${stats.percentageInsideRange}% of readings were within target boundaries, with ${stats.percentageOutsideRange}% recorded outside the target.`

  // Sentence 3: Key highlight figure
  let sentence3 = ''
  if (stats.metric === 'bp') {
    sentence3 = `Your recorded average was ${stats.averagePrimary}/${stats.averageSecondary} ${stats.targetRange.unit}.`
  } else {
    sentence3 = `Your recorded average was ${stats.averagePrimary} ${stats.targetRange.unit}, with a highest reading of ${stats.maxPrimary} ${stats.targetRange.unit}.`
  }

  const sentences: [string, string, string] = [sentence1, sentence2, sentence3]
  const summary = sentences.join(' ')

  const doctorTalkingPoints: [string, string] = [
    `Share this summary of ${stats.count} readings at your next routine healthcare review.`,
    `Discuss whether your target boundary of ${stats.targetRange.minPrimary}-${stats.targetRange.maxPrimary} ${stats.targetRange.unit} is tailored to your personal health plan.`,
  ]

  return { summary, sentences, doctorTalkingPoints }
}

/**
 * Human-friendly metric names for clinical educational summaries.
 */
const METRIC_LABELS: Record<string, string> = {
  bp: 'blood pressure',
  glucose: 'blood glucose',
  weight: 'body weight',
  temperature: 'body temperature',
  hba1c: 'HbA1c',
  haemoglobin: 'haemoglobin',
}

/**
 * Runs the SafeSteps Trends Agent.
 */
export async function runTrendsAgent(input: TrendsAgentInput): Promise<TrendsAgentResult> {
  const { stats, userId, language = 'en', overrideModelCall } = input
  const metricLabel = METRIC_LABELS[stats.metric] || stats.metric

  // 1. Check in-memory cache
  const cacheKey = buildCacheKey(stats, userId, language)
  const cached = trendsSummaryCache.get(cacheKey)
  if (cached) {
    return {
      ...cached.result,
      cached: true,
    }
  }

  // 2. Handle zero readings case deterministically
  if (stats.count === 0) {
    const emptySentences: [string, string, string] = [
      `No readings have been recorded for ${metricLabel} in the selected time range.`,
      'Adding regular readings helps visualize trends and changes over time.',
      'You can log a measurement manually or import values from your lab reports.',
    ]
    const emptyResult: TrendsAgentResult = {
      summary: emptySentences.join(' '),
      sentences: emptySentences,
      doctorTalkingPoints: [
        `Ask your doctor what monitoring schedule is recommended for your ${metricLabel}.`,
        'Confirm what personal target ranges your healthcare provider recommends for you.',
      ],
      handled_by: 'Trends',
      agent: 'trends',
      cached: false,
      metric: stats.metric,
      dateRange: stats.dateRange,
      timestamp: new Date().toISOString(),
    }
    trendsSummaryCache.set(cacheKey, {
      result: emptyResult,
      cachedAt: Date.now(),
    })
    return emptyResult
  }

  // 3. Load prompt template
  let systemPrompt = ''
  try {
    const promptPath = path.join(process.cwd(), 'src', 'prompts', 'trends.txt')
    systemPrompt = await fs.readFile(promptPath, 'utf8')
  } catch (err) {
    console.error('Failed to load src/prompts/trends.txt, using fallback system instruction', err)
    systemPrompt =
      'You are the SafeSteps health education trends engine. Provide 3 calm non-diagnostic sentences and 2 doctor questions in JSON format.'
  }

  // 4. Construct Caldicott-compliant prompt (Zero Raw Notes, strictly statistical)
  const promptData = {
    metric: stats.metric,
    metric_label: metricLabel,
    date_range: stats.dateRange,
    reading_count: stats.count,
    direction: stats.direction,
    average_primary: stats.averagePrimary,
    average_secondary: stats.averageSecondary,
    min_primary: stats.minPrimary,
    max_primary: stats.maxPrimary,
    percentage_in_range: stats.percentageInsideRange,
    percentage_outside_range: stats.percentageOutsideRange,
    needs_attention_count: stats.needsAttentionCount,
    target_range: {
      min: stats.targetRange.minPrimary,
      max: stats.targetRange.maxPrimary,
      min_secondary: stats.targetRange.minSecondary,
      max_secondary: stats.targetRange.maxSecondary,
      unit: stats.targetRange.unit,
      label: stats.targetRange.label,
    },
    language,
  }

  const userPrompt = `Generate a calm, educational trend summary for these computed statistical health readings.
Return ONLY valid JSON matching the requested schema.

STATISTICAL INPUT:
${wrapUntrustedContent(promptData, 'EXTERNAL_DATA')}`

  let parsedResponse: any = null

  try {
    let rawText = ''
    if (overrideModelCall) {
      rawText = await overrideModelCall(userPrompt, systemPrompt)
    } else {
      const client = getGeminiClient()
      const model = getGeminiModel()
      const response = await client.models.generateContent({
        model,
        contents: [
          { role: 'user', parts: [{ text: userPrompt }] }
        ],
        config: {
          systemInstruction: systemPrompt,
          temperature: 0.1,
          responseMimeType: 'application/json',
        },
      })
      rawText = response.text || ''
    }

    // Parse JSON
    const cleanedText = rawText.replace(/```json/g, '').replace(/```/g, '').trim()
    parsedResponse = JSON.parse(cleanedText)
  } catch (err) {
    console.warn('Trends agent model call failed or returned invalid JSON. Falling back to deterministic stats summary.', err)
  }

  // 5. Validate structure and Guardrail Safety Check
  let finalSentences: [string, string, string]
  let finalTalkingPoints: [string, string]

  if (
    parsedResponse &&
    Array.isArray(parsedResponse.sentences) &&
    parsedResponse.sentences.length >= 3 &&
    Array.isArray(parsedResponse.doctorTalkingPoints) &&
    parsedResponse.doctorTalkingPoints.length >= 2
  ) {
    finalSentences = [
      String(parsedResponse.sentences[0]).trim(),
      String(parsedResponse.sentences[1]).trim(),
      String(parsedResponse.sentences[2]).trim(),
    ]
    finalTalkingPoints = [
      String(parsedResponse.doctorTalkingPoints[0]).trim(),
      String(parsedResponse.doctorTalkingPoints[1]).trim(),
    ]

    // Verify Output Guardrail
    const combinedText = [...finalSentences, ...finalTalkingPoints].join(' ')
    const guardrailCheck = checkOutput(combinedText)
    if (!guardrailCheck.safe) {
      console.warn('Trends agent output tripped safety guardrail:', guardrailCheck.reason)
      const fallback = generateDeterministicTrendsSummary(stats, metricLabel)
      finalSentences = fallback.sentences
      finalTalkingPoints = fallback.doctorTalkingPoints
    }
  } else {
    const fallback = generateDeterministicTrendsSummary(stats, metricLabel)
    finalSentences = fallback.sentences
    finalTalkingPoints = fallback.doctorTalkingPoints
  }

  const finalResult: TrendsAgentResult = {
    summary: finalSentences.join(' '),
    sentences: finalSentences,
    doctorTalkingPoints: finalTalkingPoints,
    handled_by: 'Trends',
    agent: 'trends',
    cached: false,
    metric: stats.metric,
    dateRange: stats.dateRange,
    timestamp: new Date().toISOString(),
  }

  // Cache result
  trendsSummaryCache.set(cacheKey, {
    result: finalResult,
    cachedAt: Date.now(),
  })

  return finalResult
}

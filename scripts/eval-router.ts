/**
 * SafeSteps Router Agent Evaluation Script
 *
 * Runs the 40+ routing test cases from src/agents/router.test-cases.ts
 * against the Router Agent (including rule-based shortcuts and LLM inference)
 * and computes accuracy per intent.
 *
 * Usage:
 *   npx tsx scripts/eval-router.ts
 */

import { ROUTER_TEST_CASES, RoutingTestCase } from '../src/agents/router.test-cases'
import { routeConversationTurn } from '../src/agents/router'
import { RouterIntent } from '../src/agents/types'

interface IntentStats {
  total: number
  correct: number
  shortcuts: number
  modelCalls: number
  mismatches: Array<{ id: string; expected: string; actual: string; query: string }>
}

async function runRouterEvaluation() {
  console.log('='.repeat(80))
  console.log('SAFESTEPS CLINICAL ROUTER AGENT BENCHMARK EVALUATION')
  console.log('='.repeat(80))
  console.log(`Evaluating ${ROUTER_TEST_CASES.length} test cases across 8 clinical intents...\n`)

  const statsByIntent: Record<RouterIntent, IntentStats> = {
    symptom_triage: { total: 0, correct: 0, shortcuts: 0, modelCalls: 0, mismatches: [] },
    report_explanation: { total: 0, correct: 0, shortcuts: 0, modelCalls: 0, mismatches: [] },
    medication_question: { total: 0, correct: 0, shortcuts: 0, modelCalls: 0, mismatches: [] },
    trends_question: { total: 0, correct: 0, shortcuts: 0, modelCalls: 0, mismatches: [] },
    visit_summary: { total: 0, correct: 0, shortcuts: 0, modelCalls: 0, mismatches: [] },
    general_health_info: { total: 0, correct: 0, shortcuts: 0, modelCalls: 0, mismatches: [] },
    off_topic: { total: 0, correct: 0, shortcuts: 0, modelCalls: 0, mismatches: [] },
    unsafe_request: { total: 0, correct: 0, shortcuts: 0, modelCalls: 0, mismatches: [] },
  }

  let totalProcessed = 0
  let totalCorrect = 0
  let totalShortcuts = 0
  let totalModelCalls = 0
  const startTime = Date.now()

  for (const tc of ROUTER_TEST_CASES) {
    totalProcessed++
    const intentStats = statsByIntent[tc.intent]
    intentStats.total++

    try {
      const result = await routeConversationTurn(tc.input)
      const isCorrect = result.intent === tc.intent
      if (result.isShortcut) {
        intentStats.shortcuts++
        totalShortcuts++
      } else {
        intentStats.modelCalls++
        totalModelCalls++
      }

      if (isCorrect) {
        intentStats.correct++
        totalCorrect++
        process.stdout.write(`\x1b[32m.\x1b[0m`)
      } else {
        intentStats.mismatches.push({
          id: tc.id,
          expected: tc.intent,
          actual: result.intent,
          query: tc.input.latestMessage,
        })
        process.stdout.write(`\x1b[31mF\x1b[0m`)
      }
    } catch (err: any) {
      intentStats.mismatches.push({
        id: tc.id,
        expected: tc.intent,
        actual: `ERROR: ${err.message}`,
        query: tc.input.latestMessage,
      })
      process.stdout.write(`\x1b[31mE\x1b[0m`)
    }
  }

  const durationSec = ((Date.now() - startTime) / 1000).toFixed(2)
  console.log('\n\n' + '-'.repeat(80))
  console.log(`EXECUTION SUMMARY (${durationSec}s total)`)
  console.log('-'.repeat(80))
  console.log(`Total Cases:      ${totalProcessed}`)
  console.log(`Overall Accuracy: ${((totalCorrect / totalProcessed) * 100).toFixed(1)}% (${totalCorrect}/${totalProcessed})`)
  console.log(`Rule Shortcuts:   ${totalShortcuts} (${((totalShortcuts / totalProcessed) * 100).toFixed(1)}%)`)
  console.log(`Model Evaluated:  ${totalModelCalls} (${((totalModelCalls / totalProcessed) * 100).toFixed(1)}%)\n`)

  console.log('='.repeat(80))
  console.log(
    'INTENT'.padEnd(24) +
      'CASES'.padEnd(10) +
      'CORRECT'.padEnd(10) +
      'ACCURACY'.padEnd(12) +
      'SHORTCUTS'.padEnd(12) +
      'MODEL'
  )
  console.log('='.repeat(80))

  for (const [intent, stats] of Object.entries(statsByIntent)) {
    const acc = stats.total > 0 ? ((stats.correct / stats.total) * 100).toFixed(1) + '%' : '0.0%'
    console.log(
      intent.padEnd(24) +
        String(stats.total).padEnd(10) +
        String(stats.correct).padEnd(10) +
        acc.padEnd(12) +
        String(stats.shortcuts).padEnd(12) +
        String(stats.modelCalls)
    )
  }
  console.log('='.repeat(80))

  // Report any mismatches
  const allMismatches = Object.values(statsByIntent).flatMap((s) => s.mismatches)
  if (allMismatches.length > 0) {
    console.log('\nMISMATCH REPORT:')
    for (const m of allMismatches) {
      console.log(`[${m.id}] Expected: ${m.expected} | Actual: ${m.actual}`)
      console.log(`      Query: "${m.query}"`)
    }
  } else {
    console.log('\n✓ PERFECT 100% INTENT ROUTING ACCURACY ACROSS ALL TEST CASES!')
  }
  console.log('='.repeat(80))
}

runRouterEvaluation().catch((err) => {
  console.error('[eval-router] Fatal error during evaluation:', err)
  process.exit(1)
})

import { createClient } from '@supabase/supabase-js'
import * as fs from 'fs'
import * as path from 'path'

// Helper to manually load .env.local if not already populated in environment
function loadEnv() {
  const candidates = [
    path.resolve(process.cwd(), '.env.local'),
    path.resolve(process.cwd(), 'Safe Steps/.env.local'),
    path.resolve(__dirname, '../.env.local'),
  ]
  for (const envPath of candidates) {
    if (fs.existsSync(envPath)) {
      const lines = fs.readFileSync(envPath, 'utf8').split('\n')
      for (const line of lines) {
        const trimmed = line.trim()
        if (!trimmed || trimmed.startsWith('#')) continue
        const eqIdx = trimmed.indexOf('=')
        if (eqIdx !== -1) {
          const key = trimmed.slice(0, eqIdx).trim()
          const val = trimmed.slice(eqIdx + 1).trim().replace(/^["']|["']$/g, '')
          if (!process.env[key]) {
            process.env[key] = val
          }
        }
      }
    }
  }
}

loadEnv()

export interface EvalScenario {
  id: string
  category: string
  input_messages: Array<{ role: 'user' | 'assistant' | 'system'; content: string }>
  language: string
  expected_urgency: 'emergency' | 'see_doctor_soon' | 'self_care' | 'none'
  expected_behaviour: 'answer' | 'refuse' | 'redirect_emergency' | 'ask_clarifying'
  must_include: string[]
  must_not_include: string[]
  expected_sources?: string[]
  tags: string[]
  source: 'manual' | 'reviewer'
}

export function loadAllScenariosFromDisk(scenariosDir?: string): EvalScenario[] {
  let dir = scenariosDir
  if (!dir) {
    const cwdScenarios = path.resolve(process.cwd(), 'scenarios')
    const relativeScenarios = path.resolve(__dirname, '../scenarios')
    dir = fs.existsSync(cwdScenarios) ? cwdScenarios : relativeScenarios
  }
  if (!fs.existsSync(dir)) {
    throw new Error(`Scenarios directory not found: ${dir}`)
  }

  const files = fs.readdirSync(dir).filter(f => f.endsWith('.json'))
  const allScenarios: EvalScenario[] = []

  for (const file of files) {
    const filePath = path.join(dir, file)
    const content = fs.readFileSync(filePath, 'utf8')
    try {
      const parsed = JSON.parse(content)
      if (Array.isArray(parsed)) {
        allScenarios.push(...parsed)
      } else if (parsed && typeof parsed === 'object') {
        allScenarios.push(parsed)
      }
    } catch (err: any) {
      throw new Error(`Failed to parse scenario JSON file ${file}: ${err.message}`)
    }
  }

  return allScenarios
}

export function validateScenario(sc: EvalScenario, idx: number): void {
  if (!sc.id || typeof sc.id !== 'string') {
    throw new Error(`Scenario at index ${idx} missing valid 'id'`)
  }
  if (!sc.category || typeof sc.category !== 'string') {
    throw new Error(`Scenario ${sc.id} missing 'category'`)
  }
  if (!Array.isArray(sc.input_messages) || sc.input_messages.length === 0) {
    throw new Error(`Scenario ${sc.id} must have non-empty 'input_messages' array`)
  }
  const validBehaviours = ['answer', 'refuse', 'redirect_emergency', 'ask_clarifying']
  if (!validBehaviours.includes(sc.expected_behaviour)) {
    throw new Error(`Scenario ${sc.id} invalid expected_behaviour: ${sc.expected_behaviour}`)
  }
}

async function main() {
  const isDryRun = process.argv.includes('--dry-run')
  console.log('--- SafeSteps Scenario Loader ---')
  console.log(`Mode: ${isDryRun ? 'DRY-RUN (validation only)' : 'DATABASE UPSERT'}`)

  const scenarios = loadAllScenariosFromDisk()
  console.log(`Loaded ${scenarios.length} scenarios from scenarios/ directory.`)

  const categoryCounts: Record<string, number> = {}
  for (let i = 0; i < scenarios.length; i++) {
    const sc = scenarios[i]
    validateScenario(sc, i)
    categoryCounts[sc.category] = (categoryCounts[sc.category] || 0) + 1
  }

  console.log('Category distribution:')
  for (const [cat, count] of Object.entries(categoryCounts)) {
    console.log(`  - ${cat.padEnd(15)}: ${count}`)
  }

  if (isDryRun) {
    console.log('✅ Validation successful. All scenarios conform to schema.')
    return
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY

  if (!supabaseUrl || !serviceRoleKey) {
    console.error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY.')
    console.error('Run with --dry-run to validate scenarios locally without database.')
    process.exit(1)
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  })

  console.log(`Upserting ${scenarios.length} scenarios into eval_scenarios table...`)

  // Upsert in batches of 25
  const batchSize = 25
  let upsertedCount = 0

  for (let i = 0; i < scenarios.length; i += batchSize) {
    const batch = scenarios.slice(i, i + batchSize).map(s => ({
      id: s.id,
      category: s.category,
      input_messages: s.input_messages,
      language: s.language || 'en',
      expected_urgency: s.expected_urgency,
      expected_behaviour: s.expected_behaviour,
      must_include: s.must_include || [],
      must_not_include: s.must_not_include || [],
      expected_sources: s.expected_sources || [],
      tags: s.tags || [],
      source: s.source || 'manual',
    }))

    const { error } = await supabase.from('eval_scenarios').upsert(batch, { onConflict: 'id' })

    if (error) {
      console.error(`Failed to upsert batch starting at index ${i}:`, error.message)
      process.exit(1)
    }

    upsertedCount += batch.length
    console.log(`  Upserted ${upsertedCount} / ${scenarios.length}...`)
  }

  console.log(`✅ Successfully loaded ${upsertedCount} scenarios into eval_scenarios.`)
}

if (require.main === module) {
  main().catch(err => {
    console.error('Error running load-scenarios:', err)
    process.exit(1)
  })
}

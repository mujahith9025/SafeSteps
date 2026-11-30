import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { normaliseTestName } from '@/reports/normalise'
import { invalidateTrendsCache } from '@/agents/trends'
import { MetricType } from '@/trends/types'
import { validatePlausibility } from '@/trends/validation'

export async function POST(req: NextRequest) {
  try {
    const supabase = await createClient()
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized. Please sign in.' }, { status: 401 })
    }

    const body = await req.json()
    const { reportId } = body

    if (!reportId || typeof reportId !== 'string') {
      return NextResponse.json({ error: 'Report ID is required.' }, { status: 400 })
    }

    // Fetch report
    const { data: report, error: reportError } = await supabase
      .from('reports')
      .select('id, user_id, title, created_at')
      .eq('id', reportId)
      .eq('user_id', user.id)
      .single()

    if (reportError || !report) {
      return NextResponse.json({ error: 'Report not found or access denied.' }, { status: 404 })
    }

    // Fetch report values
    const { data: reportValues, error: valuesError } = await supabase
      .from('report_values')
      .select('*')
      .eq('report_id', reportId)
      .eq('user_id', user.id)

    if (valuesError || !reportValues || reportValues.length === 0) {
      return NextResponse.json(
        { error: 'No biomarker values found in this report.' },
        { status: 404 }
      )
    }

    // Check which readings are already imported from this report
    const { data: existingReadings } = await supabase
      .from('health_readings')
      .select('metric, report_id')
      .eq('report_id', reportId)
      .eq('user_id', user.id)

    const alreadyImportedMetrics = new Set((existingReadings || []).map((r) => r.metric))

    const readingsToInsert: any[] = []
    const importedMetrics: string[] = []

    for (const val of reportValues) {
      if (val.value_numeric === null || isNaN(val.value_numeric)) continue

      const raw = val.test_name.toLowerCase().trim()
      const canon = normaliseTestName(val.test_name)
      const id = canon?.id || ''

      let metric: MetricType | null = null
      let unit = val.unit || ''

      if (
        id.includes('glucose') ||
        raw.includes('glucose') ||
        raw.includes('sugar') ||
        raw === 'fbs' ||
        raw === 'rbs' ||
        raw === 'ppbs'
      ) {
        metric = 'glucose'
        unit = unit || 'mg/dL'
      } else if (id === 'hba1c' || raw.includes('hba1c') || raw.includes('a1c')) {
        metric = 'hba1c'
        unit = unit || '%'
      } else if (
        id === 'haemoglobin' ||
        raw.includes('hemoglobin') ||
        raw.includes('haemoglobin') ||
        raw === 'hb' ||
        raw === 'hgb'
      ) {
        metric = 'haemoglobin'
        unit = unit || 'g/dL'
      } else if (raw.includes('weight') || raw.includes('body weight')) {
        metric = 'weight'
        unit = unit || 'kg'
      }

      if (metric && !alreadyImportedMetrics.has(metric)) {
        // Plausibility check
        const plausibility = validatePlausibility(metric, val.value_numeric, null, unit)
        if (plausibility.valid) {
          readingsToInsert.push({
            user_id: user.id,
            metric,
            value_primary: val.value_numeric,
            value_secondary: null,
            unit,
            measured_at: report.created_at || new Date().toISOString(),
            source: 'report',
            report_id: report.id,
            notes: `Imported from lab report: ${report.title}`,
          })
          alreadyImportedMetrics.add(metric)
          importedMetrics.push(metric)
        }
      }
    }

    if (readingsToInsert.length === 0) {
      return NextResponse.json({
        message: 'No new supported metrics to import or metrics already imported.',
        importedCount: 0,
        importedMetrics: [],
      })
    }

    const { error: insertError } = await supabase
      .from('health_readings')
      .insert(readingsToInsert)

    if (insertError) {
      console.error('[API /api/trends/import-report] Insert error:', insertError)
      return NextResponse.json(
        { error: 'Failed to import report metrics to health trends.' },
        { status: 500 }
      )
    }

    // Invalidate cache for affected metrics
    for (const m of importedMetrics) {
      invalidateTrendsCache(user.id, m)
    }

    return NextResponse.json({
      success: true,
      importedCount: readingsToInsert.length,
      importedMetrics,
    })
  } catch (error: any) {
    console.error('[API /api/trends/import-report] Unexpected error:', error)
    return NextResponse.json(
      { error: error?.message || 'Failed to import report values.' },
      { status: 500 }
    )
  }
}

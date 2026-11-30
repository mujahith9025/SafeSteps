import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { healthReadingInputSchema } from '@/trends/validation'
import { checkEmergencyEscalation, determineReadingStatus } from '@/trends/ranges'
import { computeTrendStatistics } from '@/trends/stats'
import { invalidateTrendsCache, runTrendsAgent } from '@/agents/trends'
import { DateRangePreset, HealthReading, MetricType } from '@/trends/types'

export async function GET(req: NextRequest) {
  try {
    const supabase = await createClient()
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized. Please sign in.' }, { status: 401 })
    }

    const searchParams = req.nextUrl.searchParams
    const metric = (searchParams.get('metric') || 'bp') as MetricType
    const dateRange = (searchParams.get('range') || '30d') as DateRangePreset
    const includeSummary = searchParams.get('summary') === 'true'

    // Fetch readings for user and metric
    const { data: dbReadings, error: dbError } = await supabase
      .from('health_readings')
      .select('*')
      .eq('user_id', user.id)
      .eq('metric', metric)
      .order('measured_at', { ascending: false })

    if (dbError) {
      console.error('[API /api/trends GET] DB Error:', dbError)
      return NextResponse.json(
        { error: 'Failed to retrieve health readings from database.' },
        { status: 500 }
      )
    }

    const readings: HealthReading[] = (dbReadings || []).map((r) => ({
      ...r,
      status: determineReadingStatus(r),
    }))

    // Calculate deterministic stats
    const stats = computeTrendStatistics(readings, metric, dateRange)

    // Optionally generate or retrieve cached agent summary
    let agentSummary = null
    if (includeSummary && stats.count > 0) {
      agentSummary = await runTrendsAgent({
        stats,
        userId: user.id,
      })
    }

    return NextResponse.json({
      metric,
      dateRange,
      readings,
      stats,
      summary: agentSummary,
    })
  } catch (error: any) {
    console.error('[API /api/trends GET] Unexpected error:', error)
    return NextResponse.json(
      { error: error?.message || 'Internal server error while loading trends.' },
      { status: 500 }
    )
  }
}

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
    const parsed = healthReadingInputSchema.safeParse(body)

    if (!parsed.success) {
      const issues = parsed.error.issues.map((i) => i.message)
      return NextResponse.json(
        { error: issues[0] || 'Invalid reading values.', issues },
        { status: 400 }
      )
    }

    const data = parsed.data

    // Check daily rate limit: max 5 readings per metric per day
    const measuredDate = new Date(data.measured_at)
    const startOfDay = new Date(measuredDate)
    startOfDay.setUTCHours(0, 0, 0, 0)
    const endOfDay = new Date(measuredDate)
    endOfDay.setUTCHours(23, 59, 59, 999)

    const { count: dailyCount, error: countError } = await supabase
      .from('health_readings')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', user.id)
      .eq('metric', data.metric)
      .gte('measured_at', startOfDay.toISOString())
      .lte('measured_at', endOfDay.toISOString())

    if (countError) {
      console.warn('[API /api/trends POST] Rate limit check query error:', countError)
    } else if (typeof dailyCount === 'number' && dailyCount >= 5) {
      return NextResponse.json(
        {
          error:
            'You have reached the maximum limit of 5 readings per metric per day to prevent data clutter.',
        },
        { status: 429 }
      )
    }

    // Evaluate reading status and emergency escalation
    const status = determineReadingStatus(data)
    const escalation = checkEmergencyEscalation(
      data.metric,
      data.value_primary,
      data.value_secondary,
      data.unit
    )

    // Insert reading into database
    const insertPayload = {
      user_id: user.id,
      metric: data.metric,
      value_primary: data.value_primary,
      value_secondary: data.value_secondary ?? null,
      unit: data.unit,
      measured_at: data.measured_at,
      source: data.source,
      report_id: data.report_id ?? null,
      notes: data.notes ? data.notes.slice(0, 200) : null,
    }

    const { data: inserted, error: insertError } = await supabase
      .from('health_readings')
      .insert(insertPayload)
      .select()
      .single()

    if (insertError) {
      console.error('[API /api/trends POST] Insert error:', insertError)
      return NextResponse.json(
        { error: 'Failed to record health reading in database.' },
        { status: 500 }
      )
    }

    // Invalidate cached AI summaries for this metric
    invalidateTrendsCache(user.id, data.metric)

    return NextResponse.json(
      {
        reading: {
          ...inserted,
          status,
        },
        escalation,
      },
      { status: 201 }
    )
  } catch (error: any) {
    console.error('[API /api/trends POST] Error:', error)
    return NextResponse.json(
      { error: error?.message || 'Failed to save health reading.' },
      { status: 500 }
    )
  }
}

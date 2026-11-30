import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { determineReadingStatus } from '@/trends/ranges'
import { computeTrendStatistics } from '@/trends/stats'
import { runTrendsAgent } from '@/agents/trends'
import { DateRangePreset, HealthReading, MetricType } from '@/trends/types'
import { generateTrendsPdf } from '@/lib/pdfTrends'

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

    // Fetch readings
    const { data: dbReadings, error: dbError } = await supabase
      .from('health_readings')
      .select('*')
      .eq('user_id', user.id)
      .eq('metric', metric)
      .order('measured_at', { ascending: false })

    if (dbError) {
      console.error('[API /api/trends/pdf GET] DB Error:', dbError)
      return NextResponse.json({ error: 'Failed to fetch readings for PDF.' }, { status: 500 })
    }

    const readings: HealthReading[] = (dbReadings || []).map((r) => ({
      ...r,
      status: determineReadingStatus(r),
    }))

    const stats = computeTrendStatistics(readings, metric, dateRange)

    // Generate agent summary for PDF
    let agentSummary = null
    try {
      agentSummary = await runTrendsAgent({
        stats,
        userId: user.id,
      })
    } catch (agentErr) {
      console.warn('Failed to generate agent summary for PDF, proceeding with stats only', agentErr)
    }

    // Generate PDF Buffer
    const pdfBuffer = await generateTrendsPdf({
      stats,
      readings,
      agentSummary,
      patientName: user.user_metadata?.full_name || 'Patient',
      language: 'en',
    })

    return new NextResponse(new Uint8Array(pdfBuffer), {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="safesteps-${metric}-trends.pdf"`,
        'Cache-Control': 'no-store',
      },
    })
  } catch (error: any) {
    console.error('[API /api/trends/pdf GET] Unexpected error:', error)
    return NextResponse.json(
      { error: error?.message || 'Failed to generate Trends PDF.' },
      { status: 500 }
    )
  }
}

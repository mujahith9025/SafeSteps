import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { createAdminClient } from '@/lib/supabase/admin'
import {
  calculateMedicineEventsForDate,
  DEFAULT_TIMEZONE,
  GENERIC_NOTIFICATION,
} from '@/lib/reminders'
import { UserMedicineRecord } from '@/medications/validation'

const cronQuerySchema = z.object({
  key: z.string().optional(),
}).strict()

export async function GET(req: NextRequest) {
  return handleCron(req)
}

export async function POST(req: NextRequest) {
  return handleCron(req)
}

async function handleCron(req: NextRequest) {
  try {
    // 1. Authorization check (Fail-Closed)
    const cronSecret = process.env.CRON_SECRET
    const authHeader = req.headers.get('authorization')
    const vercelCronHeader = req.headers.get('x-vercel-cron')
    const keyQuery = req.nextUrl.searchParams.get('key')
    cronQuerySchema.parse({ key: keyQuery || undefined })

    if (!cronSecret) {
      return NextResponse.json(
        { error: 'Unauthorized: CRON_SECRET must be configured to invoke cron jobs.' },
        { status: 401 }
      )
    }

    const isBearerValid = authHeader === `Bearer ${cronSecret}`
    const isQueryValid = keyQuery === cronSecret
    const isVercelCron = vercelCronHeader === '1' // Vercel Cron sends x-vercel-cron: 1

    if (!isBearerValid && !isQueryValid && !isVercelCron) {
      return NextResponse.json({ error: 'Unauthorized cron invocation.' }, { status: 401 })
    }

    const supabase = createAdminClient()

    // 2. Fetch all active medicines with reminders enabled
    const { data: medicines, error: fetchErr } = await supabase
      .from('user_medicines')
      .select('*')
      .eq('reminders_enabled', true)
      .eq('paused', false)

    if (fetchErr) {
      console.error('[API /api/cron/reminders] Error fetching active medicines:', fetchErr)
      return NextResponse.json({ error: 'Database query failed.', details: fetchErr.message }, { status: 500 })
    }

    const activeMeds: UserMedicineRecord[] = medicines || []

    // 3. Compute target calendar date in default timezone (Asia/Kolkata)
    const now = new Date()
    const formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: DEFAULT_TIMEZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    })
    const todayStr = formatter.format(now) // YYYY-MM-DD

    let eventsCreated = 0

    // 4. For each medicine, calculate schedule candidates and check idempotency
    for (const med of activeMeds) {
      const candidates = calculateMedicineEventsForDate(med, todayStr, DEFAULT_TIMEZONE)

      for (const cand of candidates) {
        // Idempotency: Check if an event already exists for this medicine and timestamp
        const { data: existing } = await supabase
          .from('reminder_events')
          .select('id')
          .eq('medicine_id', cand.medicineId)
          .eq('scheduled_for', cand.scheduledFor)
          .maybeSingle()

        if (!existing) {
          const { error: insertErr } = await supabase
            .from('reminder_events')
            .insert({
              user_id: cand.userId,
              medicine_id: cand.medicineId,
              scheduled_for: cand.scheduledFor,
              status: 'pending',
              created_at: new Date().toISOString(),
            })

          if (!insertErr) {
            eventsCreated++
          } else {
            console.warn('[API /api/cron/reminders] Failed to insert reminder_event:', insertErr)
          }
        }
      }
    }

    return NextResponse.json({
      success: true,
      processedMedicines: activeMeds.length,
      eventsCreated,
      targetDate: todayStr,
      timeZone: DEFAULT_TIMEZONE,
      notificationTemplate: GENERIC_NOTIFICATION,
      timestamp: new Date().toISOString(),
    })
  } catch (error: any) {
    console.error('[API /api/cron/reminders] Unexpected error:', error)
    return NextResponse.json(
      { error: error?.message || 'Internal cron error' },
      { status: 500 }
    )
  }
}

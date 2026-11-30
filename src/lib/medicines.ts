import { SupabaseClient } from '@supabase/supabase-js'
import {
  UserMedicineRecord,
  UserMedicineInput,
  ReminderEventRecord,
  MAX_MEDICINES_PER_USER,
} from '@/medications/validation'
import { checkInteractions } from '@/medications/checkInteractions'
import { CheckInteractionsResult } from '@/medications/types'

export interface AdherenceSummary {
  taken: number
  skipped: number
  pending: number
  total: number
  percentage: number // 0-100
  history7Days: Array<{
    date: string // YYYY-MM-DD
    dayName: string // Mon, Tue...
    taken: number
    skipped: number
    pending: number
  }>
}

export interface MedicinesPageData {
  medicines: UserMedicineRecord[]
  adherence: AdherenceSummary
  interactionsResult: CheckInteractionsResult | null
  activeCount: number
  pausedCount: number
}

/**
 * Computes adherence summary from reminder events over the past 7 days.
 */
export function calculateAdherenceSummary(
  events: ReminderEventRecord[],
  referenceDate: Date = new Date()
): AdherenceSummary {
  const history7Days: AdherenceSummary['history7Days'] = []
  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

  // Build the last 7 calendar days
  for (let i = 6; i >= 0; i--) {
    const d = new Date(referenceDate)
    d.setDate(d.getDate() - i)
    const dateStr = d.toISOString().split('T')[0]
    const dayName = dayNames[d.getDay()]

    history7Days.push({
      date: dateStr,
      dayName,
      taken: 0,
      skipped: 0,
      pending: 0,
    })
  }

  let totalTaken = 0
  let totalSkipped = 0
  let totalPending = 0

  for (const event of events) {
    const eventDate = event.scheduled_for.split('T')[0]
    const dayBucket = history7Days.find((h) => h.date === eventDate)

    if (event.status === 'taken') {
      totalTaken++
      if (dayBucket) dayBucket.taken++
    } else if (event.status === 'skipped') {
      totalSkipped++
      if (dayBucket) dayBucket.skipped++
    } else if (event.status === 'pending') {
      totalPending++
      if (dayBucket) dayBucket.pending++
    }
  }

  const recordedTotal = totalTaken + totalSkipped
  const percentage =
    recordedTotal > 0 ? Math.round((totalTaken / recordedTotal) * 100) : 100

  return {
    taken: totalTaken,
    skipped: totalSkipped,
    pending: totalPending,
    total: recordedTotal,
    percentage,
    history7Days,
  }
}

/**
 * Fetches user medicines, checks interactions with profile, and computes 7-day adherence.
 */
export async function getMedicinesPageData(
  supabase: SupabaseClient,
  userId: string
): Promise<MedicinesPageData> {
  // 1. Fetch medicines
  const { data: medicinesData, error: medError } = await supabase
    .from('user_medicines')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })

  if (medError) {
    console.error('[getMedicinesPageData] Failed to fetch medicines:', medError)
    throw medError
  }

  const medicines: UserMedicineRecord[] = medicinesData || []

  // 2. Fetch reminder events for past 7 days
  const sevenDaysAgo = new Date()
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7)

  const { data: eventsData } = await supabase
    .from('reminder_events')
    .select('*')
    .eq('user_id', userId)
    .gte('scheduled_for', sevenDaysAgo.toISOString())
    .order('scheduled_for', { ascending: true })

  const adherence = calculateAdherenceSummary(eventsData || [])

  // 3. Fetch user profile for conditions & allergies
  const { data: profile } = await supabase
    .from('profiles')
    .select('conditions, allergies')
    .eq('id', userId)
    .single()

  // 4. Check interactions across user's medicines
  let interactionsResult: CheckInteractionsResult | null = null
  if (medicines.length > 0) {
    const medicineNames = medicines.map((m) => m.name)
    interactionsResult = checkInteractions(medicineNames, {
      conditions: profile?.conditions || [],
      allergies: profile?.allergies || [],
    })
  }

  const activeCount = medicines.filter((m) => !m.paused).length
  const pausedCount = medicines.filter((m) => m.paused).length

  return {
    medicines,
    adherence,
    interactionsResult,
    activeCount,
    pausedCount,
  }
}

/**
 * Creates a new medicine record for the user, enforcing the 30-medicine limit.
 */
export async function createMedicine(
  supabase: SupabaseClient,
  userId: string,
  input: UserMedicineInput
): Promise<UserMedicineRecord> {
  // Count existing medicines
  const { count, error: countError } = await supabase
    .from('user_medicines')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)

  if (countError) {
    throw countError
  }

  if ((count || 0) >= MAX_MEDICINES_PER_USER) {
    throw new Error(
      `Maximum limit of ${MAX_MEDICINES_PER_USER} medicines reached. Please remove an inactive medicine before adding a new one.`
    )
  }

  const { data, error } = await supabase
    .from('user_medicines')
    .insert({
      user_id: userId,
      name: input.name,
      generic_name: input.generic_name || null,
      purpose: input.purpose || null,
      schedule: input.schedule,
      dose_text: input.dose_text || null,
      start_date: input.start_date,
      end_date: input.end_date || null,
      reminders_enabled: input.reminders_enabled ?? true,
      paused: input.paused ?? false,
      notes: input.notes || null,
    })
    .select()
    .single()

  if (error) {
    throw error
  }

  return data
}

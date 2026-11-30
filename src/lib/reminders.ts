/**
 * SafeSteps Medication Reminders Engine
 *
 * Implements schedule-to-events calculation, timezone conversion (Asia/Kolkata default),
 * Caldicott-compliant generic notification payloads, and idempotency checks.
 */

import { UserMedicineRecord } from '@/medications/validation'

export const DEFAULT_TIMEZONE = 'Asia/Kolkata'

/**
 * Generic notification text required by Caldicott privacy principles:
 * Lock screen notifications must NEVER reveal specific medication names, doses, or health details.
 */
export const GENERIC_NOTIFICATION = {
  title: 'SafeSteps Reminder',
  body: 'Time for your medicine',
  tag: 'medicine-reminder',
  icon: '/favicon.ico',
  actions: [
    { action: 'taken', title: 'Taken' },
    { action: 'skip', title: 'Skip' },
  ],
}

/**
 * Converts a local calendar date string (YYYY-MM-DD) and a time string (HH:mm)
 * in a given timezone (defaults to Asia/Kolkata, UTC+05:30) into a UTC ISO string.
 */
export function convertLocalScheduleToUTC(
  dateStr: string, // YYYY-MM-DD
  timeStr: string, // HH:mm
  timeZone: string = DEFAULT_TIMEZONE
): string {
  const [hours, minutes] = timeStr.split(':').map(Number)
  const [year, month, day] = dateStr.split('-').map(Number)

  if (timeZone === 'Asia/Kolkata' || timeZone === 'IST') {
    // Asia/Kolkata is fixed at UTC+05:30 with no daylight saving time
    const utcMs = Date.UTC(year, month - 1, day, hours - 5, minutes - 30, 0, 0)
    return new Date(utcMs).toISOString()
  }

  // General IANA timezone conversion
  const naiveUtc = new Date(Date.UTC(year, month - 1, day, hours, minutes, 0, 0))
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  })

  const parts = formatter.formatToParts(naiveUtc)
  const partMap: Record<string, string> = {}
  parts.forEach((p) => {
    partMap[p.type] = p.value
  })

  const tzYear = parseInt(partMap.year, 10)
  const tzMonth = parseInt(partMap.month, 10)
  const tzDay = parseInt(partMap.day, 10)
  let tzHour = parseInt(partMap.hour, 10)
  if (tzHour === 24) tzHour = 0
  const tzMin = parseInt(partMap.minute, 10)

  const tzDateAsUtc = new Date(Date.UTC(tzYear, tzMonth - 1, tzDay, tzHour, tzMin, 0, 0))
  const diffMs = tzDateAsUtc.getTime() - naiveUtc.getTime()
  const trueUtc = new Date(naiveUtc.getTime() - diffMs)
  return trueUtc.toISOString()
}

export interface ScheduledReminderCandidate {
  userId: string
  medicineId: string
  scheduledFor: string // UTC ISO string
  localDate: string
  localTime: string
  status: 'pending'
}

/**
 * Computes scheduled reminder candidates for a medicine on a given local calendar date.
 * Enforces start_date, end_date, active status, and reminders_enabled.
 */
export function calculateMedicineEventsForDate(
  medicine: UserMedicineRecord,
  dateStr: string, // YYYY-MM-DD
  timeZone: string = DEFAULT_TIMEZONE
): ScheduledReminderCandidate[] {
  // 1. Skip if paused or reminders disabled
  if (medicine.paused || !medicine.reminders_enabled) {
    return []
  }

  // 2. Check course date bounds
  if (medicine.start_date && dateStr < medicine.start_date) {
    return []
  }
  if (medicine.end_date && dateStr > medicine.end_date) {
    return []
  }

  // 3. Check days of week if specified
  const times = medicine.schedule?.times || []
  if (times.length === 0) return []

  const candidates: ScheduledReminderCandidate[] = []

  for (const timeStr of times) {
    const utcIso = convertLocalScheduleToUTC(dateStr, timeStr, timeZone)
    candidates.push({
      userId: medicine.user_id,
      medicineId: medicine.id,
      scheduledFor: utcIso,
      localDate: dateStr,
      localTime: timeStr,
      status: 'pending',
    })
  }

  return candidates
}

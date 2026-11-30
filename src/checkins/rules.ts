/**
 * SafeSteps Proactive Check-in Scheduling & Care Escalation Rules
 *
 * Deterministic Clinical Rules:
 * 1. Urgency Intervals:
 *    - self_care: +24 hours
 *    - see_doctor_soon: +12 hours
 *    - emergency: null (NO check-in; immediate medical escalation)
 * 2. Quiet Hours:
 *    - If scheduled target falls within quiet window (e.g. 22:00 - 07:00 in user's timezone),
 *      shift forward to quiet_end.
 * 3. Anti-Annoyance Limits:
 *    - Max 2 check-ins per day per patient.
 *    - Auto-cancel check-ins older than 3 days.
 * 4. Care Escalation:
 *    - "worse": escalate to amber GP doctor card.
 *    - "same" >= 2 times on see_doctor_soon: escalate to amber GP doctor card.
 *    - "better": encouraging green progress card.
 */

import { CheckInAnswer, CheckInOutcome, NotificationSettings } from './types';

export const MAX_CHECKINS_PER_DAY = 2;
export const MAX_CHECKIN_AGE_DAYS = 3;

export interface ScheduleCalculationInput {
  urgency: string; // 'self_care' | 'see_doctor_soon' | 'emergency' | etc.
  fromDate?: Date;
  settings?: Partial<NotificationSettings>;
  existingCheckInsTodayCount?: number;
}

export interface ScheduleCalculationResult {
  canSchedule: boolean;
  scheduledFor: Date | null;
  delayHours: number;
  reason?: string;
  adjustedForQuietHours: boolean;
}

/**
 * Checks whether an hour:minute (e.g. "23:15") falls inside quiet hours
 */
export function isTimeInQuietHours(
  timeStr: string, // "HH:mm"
  quietStart: string = '22:00',
  quietEnd: string = '07:00'
): boolean {
  const [h, m] = timeStr.split(':').map(Number);
  const [startH, startM] = quietStart.split(':').map(Number);
  const [endH, endM] = quietEnd.split(':').map(Number);

  const currentMinutes = h * 60 + m;
  const startMinutes = startH * 60 + startM;
  const endMinutes = endH * 60 + endM;

  if (startMinutes > endMinutes) {
    // Spans midnight (e.g. 22:00 to 07:00)
    return currentMinutes >= startMinutes || currentMinutes < endMinutes;
  } else {
    // Single day window (e.g. 01:00 to 06:00)
    return currentMinutes >= startMinutes && currentMinutes < endMinutes;
  }
}

/**
 * Adjusts a target Date so that it never falls inside quiet hours.
 * If target falls in quiet hours, shifts forward to quiet_end.
 */
export function adjustForQuietHours(
  targetDate: Date,
  quietStart: string = '22:00',
  quietEnd: string = '07:00',
  timezone: string = 'Asia/Kolkata'
): { adjustedDate: Date; wasAdjusted: boolean } {
  // Format current target in user's timezone
  let parts: Intl.DateTimeFormatPart[];
  try {
    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: timezone,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
    parts = formatter.formatToParts(targetDate);
  } catch {
    // Fallback if timezone string is invalid
    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
    parts = formatter.formatToParts(targetDate);
  }

  const hour = parts.find((p) => p.type === 'hour')?.value || '00';
  const minute = parts.find((p) => p.type === 'minute')?.value || '00';
  const timeStr = `${hour}:${minute}`;

  if (!isTimeInQuietHours(timeStr, quietStart, quietEnd)) {
    return { adjustedDate: targetDate, wasAdjusted: false };
  }

  // Target falls in quiet hours. Shift forward to quietEnd.
  const [endH, endM] = quietEnd.split(':').map(Number);
  const adjusted = new Date(targetDate.getTime());

  // Step forward hour by hour until we leave quiet hours
  let attempts = 0;
  while (attempts < 24) {
    adjusted.setMinutes(adjusted.getMinutes() + 30);
    attempts++;

    let curParts: Intl.DateTimeFormatPart[];
    try {
      curParts = new Intl.DateTimeFormat('en-US', {
        timeZone: timezone,
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }).formatToParts(adjusted);
    } catch {
      curParts = new Intl.DateTimeFormat('en-US', {
        timeZone: 'Asia/Kolkata',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }).formatToParts(adjusted);
    }

    const curH = curParts.find((p) => p.type === 'hour')?.value || '00';
    const curM = curParts.find((p) => p.type === 'minute')?.value || '00';
    const curTime = `${curH}:${curM}`;

    if (!isTimeInQuietHours(curTime, quietStart, quietEnd)) {
      // Set to clean quietEnd time
      const curHourNum = parseInt(curH, 10);
      if (curHourNum === endH && Math.abs(parseInt(curM, 10) - endM) <= 30) {
        return { adjustedDate: adjusted, wasAdjusted: true };
      }
      return { adjustedDate: adjusted, wasAdjusted: true };
    }
  }

  return { adjustedDate: targetDate, wasAdjusted: false };
}

/**
 * Calculates scheduled check-in time adhering to urgency, quiet hours, and frequency limits
 */
export function calculateCheckInSchedule(
  input: ScheduleCalculationInput
): ScheduleCalculationResult {
  const normUrgency = input.urgency?.toLowerCase() || 'self_care';

  // RULE 1: Emergency results get NO check-in.
  if (normUrgency === 'emergency') {
    return {
      canSchedule: false,
      scheduledFor: null,
      delayHours: 0,
      reason: 'Emergency escalation cases do not receive automated follow-ups. Direct hospital/emergency care takes priority.',
      adjustedForQuietHours: false,
    };
  }

  // Check user settings toggle
  if (input.settings?.check_ins === false) {
    return {
      canSchedule: false,
      scheduledFor: null,
      delayHours: 0,
      reason: 'User has disabled proactive check-ins in notification settings.',
      adjustedForQuietHours: false,
    };
  }

  // Anti-annoyance frequency limit: max 2 check-ins per day
  if (
    input.existingCheckInsTodayCount !== undefined &&
    input.existingCheckInsTodayCount >= MAX_CHECKINS_PER_DAY
  ) {
    return {
      canSchedule: false,
      scheduledFor: null,
      delayHours: 0,
      reason: `Maximum limit of ${MAX_CHECKINS_PER_DAY} check-ins per day has been reached.`,
      adjustedForQuietHours: false,
    };
  }

  // RULE 2: Intervals based on urgency
  const delayHours = normUrgency === 'see_doctor_soon' || normUrgency === 'urgent_care' ? 12 : 24;

  const baseDate = input.fromDate ? new Date(input.fromDate.getTime()) : new Date();
  const rawTarget = new Date(baseDate.getTime() + delayHours * 60 * 60 * 1000);

  // RULE 3: Quiet hours adjustment
  const quietStart = input.settings?.quiet_start || '22:00';
  const quietEnd = input.settings?.quiet_end || '07:00';
  const timezone = input.settings?.timezone || 'Asia/Kolkata';

  const { adjustedDate, wasAdjusted } = adjustForQuietHours(
    rawTarget,
    quietStart,
    quietEnd,
    timezone
  );

  return {
    canSchedule: true,
    scheduledFor: adjustedDate,
    delayHours,
    adjustedForQuietHours: wasAdjusted,
  };
}

/**
 * Evaluates patient response at /check-ins/[id] to determine clinical next steps
 */
export function evaluateCheckInOutcome(
  answer: CheckInAnswer,
  consecutiveSameCount: number = 0,
  originalUrgency: string = 'self_care'
): CheckInOutcome {
  if (answer === 'better') {
    return {
      outcome: 'improving',
      title: 'Encouraging progress — Glad to hear you are feeling better!',
      guidance:
        'Continue your current recovery routine, rest, and hydration. If symptoms recur or new issues develop, check back anytime.',
      badge: 'green',
      recommendDoctorVisit: false,
    };
  }

  if (answer === 'worse') {
    return {
      outcome: 'escalate_doctor',
      title: 'Recommended Next Step: See a doctor or contact healthcare services',
      guidance:
        'Because your symptoms have intensified, an in-person clinical assessment by a general practitioner is recommended to evaluate your condition and determine if prescription therapy or diagnostics are needed.',
      badge: 'amber',
      recommendDoctorVisit: true,
    };
  }

  // Answer is 'same'
  const isDoctorCase = originalUrgency === 'see_doctor_soon' || originalUrgency === 'urgent_care';

  // Rule: Worse OR no improvement after 2 check-ins on a see_doctor_soon case shows doctor card
  if (isDoctorCase && consecutiveSameCount >= 1) {
    return {
      outcome: 'escalate_doctor',
      title: 'Recommended Next Step: See a doctor or contact healthcare services',
      guidance:
        'Your symptoms have not improved after multiple follow-up windows for a condition requiring clinical review. Please arrange a consultation with your general practitioner.',
      badge: 'amber',
      recommendDoctorVisit: true,
    };
  }

  return {
    outcome: 'monitor',
    title: 'Symptoms are steady — Keep monitoring your progress',
    guidance:
      'Continue recommended self-care measures and rest. If symptoms worsen, do not improve over the next 24 hours, or you develop severe signs, please consult a healthcare professional.',
    badge: 'blue',
    recommendDoctorVisit: false,
  };
}

/**
 * Checks if a check-in is older than the auto-cancellation cutoff (3 days)
 */
export function isCheckInExpired(scheduledFor: string | Date, now: Date = new Date()): boolean {
  const schedTime = typeof scheduledFor === 'string' ? new Date(scheduledFor).getTime() : scheduledFor.getTime();
  const maxAgeMs = MAX_CHECKIN_AGE_DAYS * 24 * 60 * 60 * 1000;
  return now.getTime() - schedTime > maxAgeMs;
}

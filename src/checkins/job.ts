/**
 * SafeSteps Check-ins Scheduled Processing Job
 *
 * CRITICAL REQUIREMENTS:
 * 1. Idempotency: Running twice must NEVER duplicate notifications or check-in dispatches.
 *    Atomically transitions status from 'scheduled' -> 'sent'.
 * 2. Auto-Cancellation: Check-ins older than 3 days (72 hours) are automatically cancelled.
 * 3. Quiet Hours Check: Even if due, check-ins are not dispatched during patient quiet hours
 *    and are rescheduled to quiet_end.
 * 4. Privacy: All dispatched notifications use strictly generic copy with zero clinical terms.
 */

import { createAdminClient } from '@/lib/supabase/admin';
import { isCheckInExpired, isTimeInQuietHours, adjustForQuietHours } from './rules';
import { dispatchCheckInAlert } from '@/notifications/service';
import { CheckIn, NotificationSettings, PushSubscriptionRecord } from './types';

export interface JobExecutionReport {
  timestamp: string;
  processedCount: number;
  sentCount: number;
  cancelledExpiredCount: number;
  quietHoursRescheduledCount: number;
  errors: string[];
}

/**
 * Core idempotent processing function for due check-ins
 */
export async function processDueCheckIns(
  referenceTime: Date = new Date()
): Promise<JobExecutionReport> {
  const supabase = createAdminClient();
  const report: JobExecutionReport = {
    timestamp: referenceTime.toISOString(),
    processedCount: 0,
    sentCount: 0,
    cancelledExpiredCount: 0,
    quietHoursRescheduledCount: 0,
    errors: [],
  };

  try {
    // 1. Fetch all check-ins with status 'scheduled' and scheduled_for <= referenceTime
    const { data: dueCheckIns, error } = await supabase
      .from('check_ins')
      .select('*')
      .eq('status', 'scheduled')
      .lte('scheduled_for', referenceTime.toISOString())
      .limit(100);

    if (error) {
      report.errors.push(`Failed to query due check-ins: ${error.message}`);
      return report;
    }

    if (!dueCheckIns || dueCheckIns.length === 0) {
      return report;
    }

    report.processedCount = dueCheckIns.length;

    for (const checkIn of dueCheckIns as CheckIn[]) {
      // 2. Auto-cancel if older than 3 days
      if (isCheckInExpired(checkIn.scheduled_for, referenceTime)) {
        await supabase
          .from('check_ins')
          .update({
            status: 'cancelled',
            updated_at: referenceTime.toISOString(),
          })
          .eq('id', checkIn.id)
          .eq('status', 'scheduled'); // Concurrency guard

        report.cancelledExpiredCount++;
        continue;
      }

      // 3. Fetch user settings for quiet hours and notification preferences
      const { data: settingsData } = await supabase
        .from('notification_settings')
        .select('*')
        .eq('user_id', checkIn.user_id)
        .single();

      const settings = (settingsData || {
        medicine_reminders: true,
        check_ins: true,
        browser_push: false,
        email: false,
        quiet_start: '22:00',
        quiet_end: '07:00',
        timezone: 'Asia/Kolkata',
      }) as NotificationSettings;

      // Check if user turned off check-ins
      if (!settings.check_ins) {
        await supabase
          .from('check_ins')
          .update({
            status: 'cancelled',
            updated_at: referenceTime.toISOString(),
          })
          .eq('id', checkIn.id);
        report.cancelledExpiredCount++;
        continue;
      }

      // 4. Quiet hours check
      const timezone = settings.timezone || 'Asia/Kolkata';
      const quietStart = settings.quiet_start || '22:00';
      const quietEnd = settings.quiet_end || '07:00';

      let parts: Intl.DateTimeFormatPart[];
      try {
        parts = new Intl.DateTimeFormat('en-US', {
          timeZone: timezone,
          hour: '2-digit',
          minute: '2-digit',
          hour12: false,
        }).formatToParts(referenceTime);
      } catch {
        parts = new Intl.DateTimeFormat('en-US', {
          timeZone: 'Asia/Kolkata',
          hour: '2-digit',
          minute: '2-digit',
          hour12: false,
        }).formatToParts(referenceTime);
      }

      const curH = parts.find((p) => p.type === 'hour')?.value || '00';
      const curM = parts.find((p) => p.type === 'minute')?.value || '00';
      const timeStr = `${curH}:${curM}`;

      if (isTimeInQuietHours(timeStr, quietStart, quietEnd)) {
        // Reschedule forward to quiet_end
        const { adjustedDate } = adjustForQuietHours(
          referenceTime,
          quietStart,
          quietEnd,
          timezone
        );

        await supabase
          .from('check_ins')
          .update({
            scheduled_for: adjustedDate.toISOString(),
            updated_at: referenceTime.toISOString(),
          })
          .eq('id', checkIn.id)
          .eq('status', 'scheduled');

        report.quietHoursRescheduledCount++;
        continue;
      }

      // 5. ATOMIC IDEMPOTENCY GUARD:
      // Transition status from 'scheduled' -> 'sent'.
      // If another worker or instance already processed this row, update returns 0 rows.
      const { data: updatedRows, error: updateError } = await supabase
        .from('check_ins')
        .update({
          status: 'sent',
          updated_at: referenceTime.toISOString(),
        })
        .eq('id', checkIn.id)
        .eq('status', 'scheduled')
        .select('id');

      if (updateError || !updatedRows || updatedRows.length === 0) {
        // Row was already claimed or updated by a concurrent runner
        continue;
      }

      // 6. Fetch user push subscriptions
      const { data: pushSubs } = await supabase
        .from('push_subscriptions')
        .select('*')
        .eq('user_id', checkIn.user_id);

      // 7. Dispatch notifications (In-app, push, email)
      await dispatchCheckInAlert(
        checkIn.user_id,
        checkIn.id,
        settings,
        (pushSubs || []) as PushSubscriptionRecord[]
      );

      report.sentCount++;
    }
  } catch (err: any) {
    report.errors.push(err.message || 'Unexpected job exception');
  }

  return report;
}

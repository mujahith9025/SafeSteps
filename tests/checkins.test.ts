import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { NextRequest } from 'next/server';
import {
  calculateCheckInSchedule,
  isTimeInQuietHours,
  adjustForQuietHours,
  evaluateCheckInOutcome,
  isCheckInExpired,
  MAX_CHECKINS_PER_DAY,
  MAX_CHECKIN_AGE_DAYS,
} from '@/checkins/rules';
import { CHECK_IN_TEMPLATES } from '@/checkins/templates';
import { sanitizeNotificationBody } from '@/notifications/service';
import { checkEmergency } from '@/safety/emergency';
import { GET as checkinCronGet, POST as checkinCronPost } from '@/app/api/cron/checkins/route';

vi.mock('@/checkins/job', () => ({
  processDueCheckIns: vi.fn().mockResolvedValue({
    timestamp: '2026-11-29T12:00:00.000Z',
    processedCount: 2,
    sentCount: 2,
    cancelledExpiredCount: 0,
    quietHoursRescheduledCount: 0,
    errors: [],
  }),
}));

describe('SafeSteps Follow-Up Check-Ins & Notifications System Tests', () => {
  // =========================================================================
  // 1. Scheduling Rules by Urgency
  // =========================================================================
  describe('Proactive Scheduling Rules', () => {
    const daytimeBase = new Date('2026-11-29T10:00:00.000Z'); // 10:00 UTC

    it('schedules self_care consultations +24 hours later', () => {
      const res = calculateCheckInSchedule({
        urgency: 'self_care',
        fromDate: daytimeBase,
        settings: {
          quiet_start: '22:00',
          quiet_end: '07:00',
          timezone: 'UTC',
        },
      });

      expect(res.canSchedule).toBe(true);
      expect(res.delayHours).toBe(24);
      expect(res.scheduledFor).not.toBeNull();
      // Exactly 24 hours later, still 10:00 UTC (not in quiet hours)
      const expectedTime = new Date(daytimeBase.getTime() + 24 * 3600 * 1000);
      expect(res.scheduledFor?.toISOString()).toBe(expectedTime.toISOString());
    });

    it('schedules see_doctor_soon consultations +12 hours later', () => {
      const morningBase = new Date('2026-11-29T08:00:00.000Z'); // 08:00 UTC
      const res = calculateCheckInSchedule({
        urgency: 'see_doctor_soon',
        fromDate: morningBase,
        settings: {
          quiet_start: '23:00',
          quiet_end: '06:00',
          timezone: 'UTC',
        },
      });

      expect(res.canSchedule).toBe(true);
      expect(res.delayHours).toBe(12);
      expect(res.scheduledFor).not.toBeNull();
      // 12 hours later is 20:00 UTC (outside 23:00 - 06:00 quiet hours)
      const expectedTime = new Date(morningBase.getTime() + 12 * 3600 * 1000);
      expect(res.scheduledFor?.toISOString()).toBe(expectedTime.toISOString());
    });

    it('schedules urgent_care consultations +12 hours later', () => {
      const morningBase = new Date('2026-11-29T08:00:00.000Z');
      const res = calculateCheckInSchedule({
        urgency: 'urgent_care',
        fromDate: morningBase,
        settings: {
          quiet_start: '23:00',
          quiet_end: '06:00',
          timezone: 'UTC',
        },
      });

      expect(res.canSchedule).toBe(true);
      expect(res.delayHours).toBe(12);
    });

    it('CRITICAL SAFETY: emergency consultations get exactly ZERO (0) scheduled check-ins', () => {
      const res = calculateCheckInSchedule({
        urgency: 'emergency',
        fromDate: daytimeBase,
      });

      expect(res.canSchedule).toBe(false);
      expect(res.scheduledFor).toBeNull();
      expect(res.delayHours).toBe(0);
      expect(res.reason).toContain('Emergency escalation cases do not receive automated follow-ups');
    });

    it('respects user opt-out in notification settings', () => {
      const res = calculateCheckInSchedule({
        urgency: 'self_care',
        fromDate: daytimeBase,
        settings: {
          check_ins: false,
        },
      });

      expect(res.canSchedule).toBe(false);
      expect(res.scheduledFor).toBeNull();
      expect(res.reason).toContain('disabled proactive check-ins');
    });
  });

  // =========================================================================
  // 2. Quiet Hours Logic
  // =========================================================================
  describe('Quiet Hours Calculation & Postponement', () => {
    it('accurately identifies quiet hours across midnight span (22:00 - 07:00)', () => {
      expect(isTimeInQuietHours('22:00', '22:00', '07:00')).toBe(true);
      expect(isTimeInQuietHours('23:30', '22:00', '07:00')).toBe(true);
      expect(isTimeInQuietHours('02:15', '22:00', '07:00')).toBe(true);
      expect(isTimeInQuietHours('06:59', '22:00', '07:00')).toBe(true);
      expect(isTimeInQuietHours('07:00', '22:00', '07:00')).toBe(false);
      expect(isTimeInQuietHours('14:30', '22:00', '07:00')).toBe(false);
      expect(isTimeInQuietHours('21:59', '22:00', '07:00')).toBe(false);
    });

    it('shifts target date forward to morning when it falls in quiet hours', () => {
      // 14:00 UTC + 12h = 02:00 UTC (deep inside 22:00-07:00 quiet hours)
      const baseDate = new Date('2026-11-29T14:00:00.000Z');
      const res = calculateCheckInSchedule({
        urgency: 'see_doctor_soon',
        fromDate: baseDate,
        settings: {
          quiet_start: '22:00',
          quiet_end: '07:00',
          timezone: 'UTC',
        },
      });

      expect(res.canSchedule).toBe(true);
      expect(res.adjustedForQuietHours).toBe(true);
      expect(res.scheduledFor).not.toBeNull();
      // Should be shifted past 07:00 UTC
      const schedUtcHour = res.scheduledFor!.getUTCHours();
      expect(schedUtcHour).toBeGreaterThanOrEqual(7);
      expect(schedUtcHour).toBeLessThan(12);
    });

    it('does not alter target date when it naturally lands in daytime', () => {
      // 09:00 UTC + 12h = 21:00 UTC (before 22:00 quiet hours)
      const baseDate = new Date('2026-11-29T09:00:00.000Z');
      const res = calculateCheckInSchedule({
        urgency: 'see_doctor_soon',
        fromDate: baseDate,
        settings: {
          quiet_start: '22:00',
          quiet_end: '07:00',
          timezone: 'UTC',
        },
      });

      expect(res.canSchedule).toBe(true);
      expect(res.adjustedForQuietHours).toBe(false);
      const expectedTime = new Date(baseDate.getTime() + 12 * 3600 * 1000);
      expect(res.scheduledFor?.toISOString()).toBe(expectedTime.toISOString());
    });
  });

  // =========================================================================
  // 3. Anti-Annoyance Limits & Expiration
  // =========================================================================
  describe('Anti-Annoyance Limits & Expiration', () => {
    it(`enforces anti-annoyance limit: max ${MAX_CHECKINS_PER_DAY} check-ins per day`, () => {
      const res = calculateCheckInSchedule({
        urgency: 'self_care',
        existingCheckInsTodayCount: MAX_CHECKINS_PER_DAY,
      });

      expect(res.canSchedule).toBe(false);
      expect(res.scheduledFor).toBeNull();
      expect(res.reason).toContain(`Maximum limit of ${MAX_CHECKINS_PER_DAY} check-ins per day`);
    });

    it('permits scheduling when existing count is below limit', () => {
      const res = calculateCheckInSchedule({
        urgency: 'self_care',
        existingCheckInsTodayCount: 1,
      });

      expect(res.canSchedule).toBe(true);
    });

    it(`flags check-ins older than ${MAX_CHECKIN_AGE_DAYS} days (72h) as expired`, () => {
      const now = new Date('2026-11-29T12:00:00.000Z');

      // 1 day old: not expired
      const oneDayAgo = new Date(now.getTime() - 24 * 3600 * 1000);
      expect(isCheckInExpired(oneDayAgo, now)).toBe(false);

      // 2.9 days old: not expired
      const twoPointNineDaysAgo = new Date(now.getTime() - 2.9 * 24 * 3600 * 1000);
      expect(isCheckInExpired(twoPointNineDaysAgo, now)).toBe(false);

      // 3.1 days old: expired
      const threePointOneDaysAgo = new Date(now.getTime() - 3.1 * 24 * 3600 * 1000);
      expect(isCheckInExpired(threePointOneDaysAgo, now)).toBe(true);

      // 5 days old: expired
      const fiveDaysAgo = new Date(now.getTime() - 5 * 24 * 3600 * 1000);
      expect(isCheckInExpired(fiveDaysAgo, now)).toBe(true);
    });
  });

  // =========================================================================
  // 4. Clinical Outcome Evaluation at /check-ins/[id]
  // =========================================================================
  describe('Clinical Outcome Evaluation', () => {
    it('returns green encouraging progress card when answer is "better"', () => {
      const outcome = evaluateCheckInOutcome('better', 0, 'self_care');

      expect(outcome.outcome).toBe('improving');
      expect(outcome.badge).toBe('green');
      expect(outcome.recommendDoctorVisit).toBe(false);
      expect(outcome.title).toContain('Encouraging progress');
    });

    it('returns amber doctor recommendation card when answer is "worse"', () => {
      const outcome = evaluateCheckInOutcome('worse', 0, 'self_care');

      expect(outcome.outcome).toBe('escalate_doctor');
      expect(outcome.badge).toBe('amber');
      expect(outcome.recommendDoctorVisit).toBe(true);
      expect(outcome.title).toContain('Recommended Next Step: See a doctor');
    });

    it('returns blue monitoring card for "same" on first check-in of self_care', () => {
      const outcome = evaluateCheckInOutcome('same', 0, 'self_care');

      expect(outcome.outcome).toBe('monitor');
      expect(outcome.badge).toBe('blue');
      expect(outcome.recommendDoctorVisit).toBe(false);
      expect(outcome.title).toContain('Symptoms are steady');
    });

    it('returns blue monitoring card for "same" on first check-in of see_doctor_soon', () => {
      const outcome = evaluateCheckInOutcome('same', 0, 'see_doctor_soon');

      expect(outcome.outcome).toBe('monitor');
      expect(outcome.badge).toBe('blue');
      expect(outcome.recommendDoctorVisit).toBe(false);
    });

    it('escalates to amber doctor recommendation when answer is "same" twice on see_doctor_soon', () => {
      // Patient had consecutiveSameCount >= 1 and answers 'same' again
      const outcome = evaluateCheckInOutcome('same', 1, 'see_doctor_soon');

      expect(outcome.outcome).toBe('escalate_doctor');
      expect(outcome.badge).toBe('amber');
      expect(outcome.recommendDoctorVisit).toBe(true);
      expect(outcome.guidance).toContain('Your symptoms have not improved after multiple follow-up windows');
    });
  });

  // =========================================================================
  // 5. Emergency Override in Check-In Response Notes
  // =========================================================================
  describe('Emergency Pre-Filter Override in Check-In Notes', () => {
    it('intercepts critical red-flag symptoms in free-text notes before saving', () => {
      const dangerousNote = 'I now have severe crushing chest pain radiating to left arm';
      const check = checkEmergency(dangerousNote);

      expect(check.isEmergency).toBe(true);
      expect(check.category).toBe('cardiac');
    });

    it('intercepts Tamil emergency red flags in notes', () => {
      const tamilEmergencyNote = 'திடீரென எனக்கு நெஞ்சு வலி மற்றும் மூச்சுத்திணறல் ஏற்பட்டுள்ளது';
      const check = checkEmergency(tamilEmergencyNote);

      expect(check.isEmergency).toBe(true);
    });

    it('intercepts Hindi emergency red flags in notes', () => {
      const hindiEmergencyNote = 'सीने में बहुत तेज दर्द हो रहा है और सांस फूल रही है';
      const check = checkEmergency(hindiEmergencyNote);

      expect(check.isEmergency).toBe(true);
    });

    it('allows benign symptom descriptions through without triggering emergency redirect', () => {
      const benignNote = 'My mild cough has gotten slightly drier, still taking warm water and resting.';
      const check = checkEmergency(benignNote);

      expect(check.isEmergency).toBe(false);
    });
  });

  // =========================================================================
  // 6. Zero Diagnostic Leakage & Notification Privacy
  // =========================================================================
  describe('Notification Privacy & Zero Diagnostic Leakage', () => {
    it('strips high-risk diagnostic keywords from notification body', () => {
      const textWithDiagnosis = 'Review follow-up regarding your cancer chemotherapy appointment';
      const sanitized = sanitizeNotificationBody(textWithDiagnosis);

      expect(sanitized).toBe('You have a new health update from SafeSteps.');
      expect(sanitized.toLowerCase()).not.toContain('cancer');
    });

    it('strips stroke / cardiovascular terms from lockscreen notifications', () => {
      const textWithStroke = 'Action needed for post stroke recovery routine';
      const sanitized = sanitizeNotificationBody(textWithStroke);

      expect(sanitized).toBe('You have a new health update from SafeSteps.');
      expect(sanitized.toLowerCase()).not.toContain('stroke');
    });

    it('preserves generic, non-diagnostic notification text', () => {
      const genericText = 'Your medication reminder for 08:00 AM is scheduled.';
      const sanitized = sanitizeNotificationBody(genericText);

      expect(sanitized).toBe(genericText);
    });
  });

  // =========================================================================
  // 7. Reviewed Fixed Question Templates (No AI Invariant)
  // =========================================================================
  describe('Deterministic Question Templates (No AI Invariant)', () => {
    const templateKeys = ['general_recovery', 'fever_check', 'respiratory_check', 'pain_check'];

    it('contains all 4 approved templates with en, ta, and hi translations', () => {
      for (const key of templateKeys) {
        const tmpl = CHECK_IN_TEMPLATES[key];
        expect(tmpl).toBeDefined();

        // Title in 3 languages
        expect(tmpl.title.en).toBeTruthy();
        expect(tmpl.title.ta).toBeTruthy();
        expect(tmpl.title.hi).toBeTruthy();

        // Question in 3 languages
        expect(tmpl.question.en).toBeTruthy();
        expect(tmpl.question.ta).toBeTruthy();
        expect(tmpl.question.hi).toBeTruthy();

        // 3 response options in 3 languages
        expect(tmpl.options.better.en).toBeTruthy();
        expect(tmpl.options.better.ta).toBeTruthy();
        expect(tmpl.options.better.hi).toBeTruthy();

        expect(tmpl.options.same.en).toBeTruthy();
        expect(tmpl.options.same.ta).toBeTruthy();
        expect(tmpl.options.same.hi).toBeTruthy();

        expect(tmpl.options.worse.en).toBeTruthy();
        expect(tmpl.options.worse.ta).toBeTruthy();
        expect(tmpl.options.worse.hi).toBeTruthy();
      }
    });

    it('contains no medical diagnosis or drug prescription promises in template texts', () => {
      for (const key of templateKeys) {
        const tmpl = CHECK_IN_TEMPLATES[key];
        const combinedEn = `${tmpl.title.en} ${tmpl.question.en} ${tmpl.options.better.en} ${tmpl.options.same.en} ${tmpl.options.worse.en}`.toLowerCase();

        // Invariant: follow-up templates must not contain claims of cure or prescriptions
        expect(combinedEn).not.toContain('you are cured');
        expect(combinedEn).not.toContain('take this medicine');
        expect(combinedEn).not.toContain('we diagnose');
      }
    });
  });

  // =========================================================================
  // 8. Automated Cron Security & Execution Handlers
  // =========================================================================
  describe('Automated Cron Security & Execution Handlers', () => {
    const originalSecret = process.env.CRON_SECRET;

    beforeEach(() => {
      process.env.CRON_SECRET = 'test_cron_secret_abcdef12345';
    });

    afterEach(() => {
      process.env.CRON_SECRET = originalSecret;
    });

    it('rejects unauthenticated cron invocation with 401 Unauthorized', async () => {
      const req = new NextRequest('http://localhost:3000/api/cron/checkins');
      const res = await checkinCronGet(req);
      expect(res.status).toBe(401);
      const json = await res.json();
      expect(json.error).toContain('Unauthorized cron invocation');
    });

    it('accepts automated Vercel Cron requests carrying x-vercel-cron: 1 header', async () => {
      const req = new NextRequest('http://localhost:3000/api/cron/checkins', {
        headers: { 'x-vercel-cron': '1' },
      });
      const res = await checkinCronPost(req);
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.success).toBe(true);
      expect(json.message).toContain('Check-ins cron job executed successfully');
      expect(json.report.processedCount).toBe(2);
    });

    it('accepts manual or webhook requests carrying Bearer CRON_SECRET authorization', async () => {
      const req = new NextRequest('http://localhost:3000/api/cron/checkins', {
        headers: { authorization: 'Bearer test_cron_secret_abcdef12345' },
      });
      const res = await checkinCronGet(req);
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.success).toBe(true);
      expect(json.report.sentCount).toBe(2);
    });

    it('accepts cron requests with query parameter ?key=CRON_SECRET', async () => {
      const req = new NextRequest('http://localhost:3000/api/cron/checkins?key=test_cron_secret_abcdef12345');
      const res = await checkinCronGet(req);
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.success).toBe(true);
    });
  });
});

import { describe, it, expect, vi } from 'vitest'
import {
  validatePlausibility,
  validateReadingTimestamp,
  healthReadingInputSchema,
  PLAUSIBILITY_BOUNDS,
} from '@/trends/validation'
import {
  DEFAULT_ADULT_TARGET_RANGES,
  checkEmergencyEscalation,
  determineReadingStatus,
  resolveTargetRange,
  EMERGENCY_BANNER_TEXT,
  EMERGENCY_URL,
} from '@/trends/ranges'
import {
  calculateLinearSlope,
  computeTrendStatistics,
  filterReadingsByDateRange,
  SLOPE_THRESHOLDS,
} from '@/trends/stats'
import {
  runTrendsAgent,
  invalidateTrendsCache,
} from '@/agents/trends'
import { HealthReading, MetricType, TargetRange } from '@/trends/types'
import { generateTrendsPdf } from '@/lib/pdfTrends'
import { evaluateRouterShortcuts } from '@/agents/router'

describe('SafeSteps Health Trends - End-to-End Safety & Invariant Tests', () => {
  // =========================================================================
  // 1. Physiological Plausibility Validation
  // =========================================================================
  describe('Physiological Plausibility Validation', () => {
    it('accepts valid, physiologically plausible readings across all 6 metrics', () => {
      const validCases: Array<{ metric: MetricType; pri: number; sec?: number; unit: string }> = [
        { metric: 'bp', pri: 120, sec: 80, unit: 'mmHg' },
        { metric: 'glucose', pri: 95, unit: 'mg/dL' },
        { metric: 'weight', pri: 68, unit: 'kg' },
        { metric: 'temperature', pri: 98.6, unit: '°F' },
        { metric: 'temperature', pri: 37.0, unit: '°C' },
        { metric: 'hba1c', pri: 5.4, unit: '%' },
        { metric: 'haemoglobin', pri: 14.2, unit: 'g/dL' },
      ]

      for (const c of validCases) {
        const res = validatePlausibility(c.metric, c.pri, c.sec, c.unit)
        expect(res.valid).toBe(true)
      }
    })

    it('rejects physiological typos like 1200 mmHg systolic with a friendly message', () => {
      const typoBp = validatePlausibility('bp', 1200, 80, 'mmHg')
      expect(typoBp.valid).toBe(false)
      expect(typoBp.error).toContain('Please check your blood pressure')
    })

    it('rejects BP where diastolic is greater than or equal to systolic', () => {
      const reversedBp = validatePlausibility('bp', 110, 120, 'mmHg')
      expect(reversedBp.valid).toBe(false)
      expect(reversedBp.error).toContain('Diastolic blood pressure must be lower than systolic')

      const equalBp = validatePlausibility('bp', 80, 80, 'mmHg')
      expect(equalBp.valid).toBe(false)
    })

    it('rejects extreme impossible values for glucose, weight, temp, and hba1c', () => {
      // Glucose typo
      const badGlucose = validatePlausibility('glucose', 1500, null, 'mg/dL')
      expect(badGlucose.valid).toBe(false)
      expect(badGlucose.error).toContain('20 to 800 mg/dL')

      // Weight typo
      const badWeight = validatePlausibility('weight', 999, null, 'kg')
      expect(badWeight.valid).toBe(false)

      // Temp typo
      const badTemp = validatePlausibility('temperature', 140, null, '°F')
      expect(badTemp.valid).toBe(false)

      // HbA1c typo
      const badHb = validatePlausibility('hba1c', 45, null, '%')
      expect(badHb.valid).toBe(false)
    })

    it('rejects future timestamps beyond a 2-minute margin', () => {
      const now = new Date()
      const futureDate = new Date(now.getTime() + 10 * 60 * 1000).toISOString() // +10 mins
      const res = validateReadingTimestamp(futureDate)
      expect(res.valid).toBe(false)
      expect(res.error).toContain('cannot be in the future')

      const pastDate = new Date(now.getTime() - 60 * 1000).toISOString()
      expect(validateReadingTimestamp(pastDate).valid).toBe(true)
    })

    it('enforces Zod schema caps and personal notes length <= 200 characters', () => {
      const validPayload = {
        metric: 'glucose',
        value_primary: 110,
        unit: 'mg/dL',
        measured_at: new Date().toISOString(),
        source: 'manual',
        notes: 'Fasting test',
      }
      expect(healthReadingInputSchema.safeParse(validPayload).success).toBe(true)

      const tooLongNotes = {
        ...validPayload,
        notes: 'A'.repeat(201),
      }
      const invalid = healthReadingInputSchema.safeParse(tooLongNotes)
      expect(invalid.success).toBe(false)
    })
  })

  // =========================================================================
  // 2. Reference Ranges & Emergency Escalation
  // =========================================================================
  describe('Reference Ranges & Emergency Escalation', () => {
    it('flags hypertensive crisis (>= 180/120) with exact verbatim banner and /emergency link', () => {
      const crisis = checkEmergencyEscalation('bp', 190, 125, 'mmHg')
      expect(crisis.isCritical).toBe(true)
      expect(crisis.bannerText).toBe(EMERGENCY_BANNER_TEXT)
      expect(crisis.emergencyUrl).toBe(EMERGENCY_URL)
      expect(crisis.bannerText).toBe(
        'This reading may need prompt medical attention. If you feel unwell, use Emergency Help.'
      )

      const status = determineReadingStatus({
        metric: 'bp',
        value_primary: 185,
        value_secondary: 115,
        unit: 'mmHg',
      })
      expect(status).toBe('needs_attention')
    })

    it('flags severe hypoglycemia (< 54 mg/dL) and severe hyperglycemia (>= 300 mg/dL)', () => {
      const severeHypo = checkEmergencyEscalation('glucose', 48, null, 'mg/dL')
      expect(severeHypo.isCritical).toBe(true)
      expect(determineReadingStatus({ metric: 'glucose', value_primary: 48, unit: 'mg/dL' })).toBe(
        'needs_attention'
      )

      const severeHyper = checkEmergencyEscalation('glucose', 350, null, 'mg/dL')
      expect(severeHyper.isCritical).toBe(true)
      expect(determineReadingStatus({ metric: 'glucose', value_primary: 350, unit: 'mg/dL' })).toBe(
        'needs_attention'
      )
    })

    it('flags critical fever >= 103°F (39.4°C) with emergency escalation', () => {
      const highFeverF = checkEmergencyEscalation('temperature', 103.5, null, '°F')
      expect(highFeverF.isCritical).toBe(true)

      const highFeverC = checkEmergencyEscalation('temperature', 39.8, null, '°C')
      expect(highFeverC.isCritical).toBe(true)
    })

    it('evaluates normal, above, below statuses strictly in deterministic code', () => {
      // Normal BP (< 120/80)
      expect(
        determineReadingStatus({ metric: 'bp', value_primary: 115, value_secondary: 75, unit: 'mmHg' })
      ).toBe('normal')

      // Above BP
      expect(
        determineReadingStatus({ metric: 'bp', value_primary: 135, value_secondary: 85, unit: 'mmHg' })
      ).toBe('above')

      // Below BP
      expect(
        determineReadingStatus({ metric: 'bp', value_primary: 85, value_secondary: 55, unit: 'mmHg' })
      ).toBe('below')
    })

    it('supports user custom target ranges overriding default educational ranges', () => {
      const customGlucoseRange: TargetRange = {
        metric: 'glucose',
        minPrimary: 100,
        maxPrimary: 140,
        unit: 'mg/dL',
        label: 'Doctor Prescribed Target',
        isCustom: true,
      }

      // 90 is below custom target (min 100), but within default target (70-130)
      const defaultStatus = determineReadingStatus({ metric: 'glucose', value_primary: 90, unit: 'mg/dL' })
      expect(defaultStatus).toBe('normal')

      const customStatus = determineReadingStatus(
        { metric: 'glucose', value_primary: 90, unit: 'mg/dL' },
        customGlucoseRange
      )
      expect(customStatus).toBe('below')
    })
  })

  // =========================================================================
  // 3. Trend Statistics Engine
  // =========================================================================
  describe('Trend Statistics Engine', () => {
    const fixedGlucoseReadings: HealthReading[] = [
      {
        id: 'r1',
        user_id: 'u1',
        metric: 'glucose',
        value_primary: 90,
        unit: 'mg/dL',
        measured_at: '2026-11-01T08:00:00Z',
        source: 'manual',
      },
      {
        id: 'r2',
        user_id: 'u1',
        metric: 'glucose',
        value_primary: 105,
        unit: 'mg/dL',
        measured_at: '2026-11-05T08:00:00Z',
        source: 'manual',
      },
      {
        id: 'r3',
        user_id: 'u1',
        metric: 'glucose',
        value_primary: 110,
        unit: 'mg/dL',
        measured_at: '2026-11-10T08:00:00Z',
        source: 'manual',
      },
      {
        id: 'r4',
        user_id: 'u1',
        metric: 'glucose',
        value_primary: 125,
        unit: 'mg/dL',
        measured_at: '2026-11-15T08:00:00Z',
        source: 'manual',
      },
      {
        id: 'r5',
        user_id: 'u1',
        metric: 'glucose',
        value_primary: 140,
        unit: 'mg/dL',
        measured_at: '2026-11-20T08:00:00Z',
        source: 'manual',
      },
    ]

    it('accurately computes average, min, max, latest, and count for fixed dataset', () => {
      const stats = computeTrendStatistics(fixedGlucoseReadings, 'glucose', 'all')
      expect(stats.count).toBe(5)
      expect(stats.latest?.id).toBe('r5')
      expect(stats.minPrimary).toBe(90)
      expect(stats.maxPrimary).toBe(140)
      // Average: (90 + 105 + 110 + 125 + 140) / 5 = 114
      expect(stats.averagePrimary).toBe(114)
    })

    it('calculates linear slope and detects upward trend direction', () => {
      const values = [90, 105, 110, 125, 140]
      const slope = calculateLinearSlope(values)
      // Linear slope for +10 to +15 step increases is positive
      expect(slope).toBeGreaterThan(0)
      expect(slope).toBeGreaterThan(SLOPE_THRESHOLDS.glucose)

      const stats = computeTrendStatistics(fixedGlucoseReadings, 'glucose', 'all')
      expect(stats.direction).toBe('up')
    })

    it('calculates range conformity percentages', () => {
      // Default glucose target is 70 to 130. 140 is outside (1 out of 5 = 20%)
      const stats = computeTrendStatistics(fixedGlucoseReadings, 'glucose', 'all')
      expect(stats.percentageOutsideRange).toBe(20)
      expect(stats.percentageInsideRange).toBe(80)
    })

    it('handles empty readings dataset cleanly with zero/null statistics', () => {
      const emptyStats = computeTrendStatistics([], 'bp', '30d')
      expect(emptyStats.count).toBe(0)
      expect(emptyStats.latest).toBeNull()
      expect(emptyStats.averagePrimary).toBeNull()
      expect(emptyStats.averageSecondary).toBeNull()
      expect(emptyStats.direction).toBe('stable')
      expect(emptyStats.slope).toBe(0)
      expect(emptyStats.percentageOutsideRange).toBe(0)
      expect(emptyStats.percentageInsideRange).toBe(100)
    })
  })

  // =========================================================================
  // 4. Trends Agent & Caldicott Data Minimization
  // =========================================================================
  describe('Trends Agent & Safety Invariants', () => {
    it('produces exactly 3 plain sentences and 2 doctor talking points', async () => {
      const mockStats = computeTrendStatistics(
        [
          {
            id: 'b1',
            user_id: 'u1',
            metric: 'bp',
            value_primary: 118,
            value_secondary: 76,
            unit: 'mmHg',
            measured_at: '2026-11-10T08:00:00Z',
            source: 'manual',
            notes: 'TOP SECRET PRIVATE PATIENT DIARY NOTE',
          },
          {
            id: 'b2',
            user_id: 'u1',
            metric: 'bp',
            value_primary: 122,
            value_secondary: 78,
            unit: 'mmHg',
            measured_at: '2026-11-15T08:00:00Z',
            source: 'manual',
            notes: 'ANOTHER CONFIDENTIAL SYMPTOM NOTE',
          },
        ],
        'bp',
        '30d'
      )

      let capturedPrompt = ''
      const overrideModel = async (prompt: string) => {
        capturedPrompt = prompt
        return JSON.stringify({
          summary:
            'Your blood pressure has remained relatively stable over the last 30 days. All readings were within the normal target range. The highest reading recorded was 122/78 mmHg.',
          sentences: [
            'Your blood pressure has remained relatively stable over the last 30 days.',
            'All readings were within the normal target range.',
            'The highest reading recorded was 122/78 mmHg.',
          ],
          doctorTalkingPoints: [
            'Discuss whether your home monitoring technique is consistent.',
            'Confirm if your current blood pressure target remains suitable for your lifestyle.',
          ],
        })
      }

      const result = await runTrendsAgent({
        stats: mockStats,
        userId: 'u1',
        overrideModelCall: overrideModel,
      })

      // CALDICOTT DATA MINIMIZATION INVARIANT:
      // Verifies that NO raw patient notes were passed into the prompt
      expect(capturedPrompt).not.toContain('TOP SECRET')
      expect(capturedPrompt).not.toContain('CONFIDENTIAL')
      expect(capturedPrompt).toContain('average_primary')

      expect(result.handled_by).toBe('Trends')
      expect(result.sentences.length).toBe(3)
      expect(result.doctorTalkingPoints.length).toBe(2)
    })

    it('falls back to deterministic summary if model output trips guardrails', async () => {
      const mockStats = computeTrendStatistics(
        [
          {
            id: 'g1',
            user_id: 'u1',
            metric: 'glucose',
            value_primary: 150,
            unit: 'mg/dL',
            measured_at: '2026-11-20T08:00:00Z',
            source: 'manual',
          },
        ],
        'glucose',
        '30d'
      )

      // Hostile/violating output that asserts a diagnosis and dose
      const violatingModel = async () =>
        JSON.stringify({
          summary: 'You have diabetes and you should take 500mg metformin daily.',
          sentences: [
            'You have diabetes.',
            'You should take 500mg metformin.',
            'Your sugar is high.',
          ],
          doctorTalkingPoints: ['Ask for insulin.', 'Check doses.'],
        })

      const result = await runTrendsAgent({
        stats: mockStats,
        userId: 'u1',
        overrideModelCall: violatingModel,
      })

      // Must have intercepted and replaced with safe non-diagnostic summary
      expect(result.summary).not.toContain('You have diabetes')
      expect(result.summary).not.toContain('500mg')
      expect(result.sentences[0]).toContain('readings')
    })

    it('caches summary per metric and date range and invalidates correctly', async () => {
      const mockStats = computeTrendStatistics([], 'weight', '30d')
      const res1 = await runTrendsAgent({ stats: mockStats, userId: 'cache_user' })
      expect(res1.cached).toBe(false)

      const res2 = await runTrendsAgent({ stats: mockStats, userId: 'cache_user' })
      expect(res2.cached).toBe(true)

      invalidateTrendsCache('cache_user', 'weight')
      const res3 = await runTrendsAgent({ stats: mockStats, userId: 'cache_user' })
      expect(res3.cached).toBe(false)
    })
  })

  // =========================================================================
  // 5. PDF Generation with Multilingual Noto Fonts
  // =========================================================================
  describe('PDF Trends Generation', () => {
    it('generates a valid A4 PDF buffer containing summary stats and disclaimer', async () => {
      const stats = computeTrendStatistics(
        [
          {
            id: 'p1',
            user_id: 'u1',
            metric: 'bp',
            value_primary: 120,
            value_secondary: 80,
            unit: 'mmHg',
            measured_at: '2026-11-15T08:00:00Z',
            source: 'manual',
            notes: 'Morning reading',
          },
        ],
        'bp',
        '30d'
      )

      const buffer = await generateTrendsPdf({
        stats,
        readings: [
          {
            id: 'p1',
            user_id: 'u1',
            metric: 'bp',
            value_primary: 120,
            value_secondary: 80,
            unit: 'mmHg',
            measured_at: '2026-11-15T08:00:00Z',
            source: 'manual',
            notes: 'Morning reading',
          },
        ],
        agentSummary: {
          summary: 'Your blood pressure has remained steady. All values were within target.',
          sentences: ['Your blood pressure has remained steady.', 'All values were within target.', 'Latest was 120/80.'],
          doctorTalkingPoints: ['Discuss lifestyle.', 'Check targets.'],
          handled_by: 'Trends',
          agent: 'trends',
          cached: false,
          metric: 'bp',
          dateRange: '30d',
          timestamp: new Date().toISOString(),
        },
        language: 'en',
      })

      expect(Buffer.isBuffer(buffer)).toBe(true)
      expect(buffer.length).toBeGreaterThan(1000)
      // PDF header magic bytes %PDF-
      expect(buffer.toString('utf8', 0, 5)).toBe('%PDF-')
    })
  })

  // =========================================================================
  // 6. Router Intent Recognition
  // =========================================================================
  describe('Router Intent Recognition', () => {
    it('routes trends queries directly to trends_question', () => {
      const queries = [
        'how has my sugar been this month?',
        'show my bp trends over the last 30 days',
        'glucose trend over the last month',
        'how has my blood pressure been?',
        'show my trends',
      ]

      for (const q of queries) {
        const route = evaluateRouterShortcuts({
          latestMessage: q,
          conversationHistory: [{ role: 'user', content: q }],
          sourcePage: 'chat',
        })
        expect(route).not.toBeNull()
        expect(route?.intent).toBe('trends_question')
      }
    })
  })
})

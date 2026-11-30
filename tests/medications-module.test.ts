import { describe, it, expect, vi } from 'vitest'
import {
  userMedicineSchema,
  containsNoContactDetails,
  MAX_MEDICINES_PER_USER,
  UserMedicineRecord,
} from '@/medications/validation'
import {
  convertLocalScheduleToUTC,
  calculateMedicineEventsForDate,
  DEFAULT_TIMEZONE,
  GENERIC_NOTIFICATION,
} from '@/lib/reminders'
import {
  calculateAdherenceSummary,
  createMedicine,
  MedicinesPageData,
} from '@/lib/medicines'
import { checkOutput } from '@/safety/guardrail'
import { runMedicationAgent } from '@/agents/medication'
import { defaultToolRegistry, ToolRegistry } from '@/agents/toolRegistry'
import { checkDrugInteractionTool } from '@/agents/toolRegistry'

describe('SafeSteps Medication Module - End-to-End Safety & Invariant Tests', () => {
  // =========================================================================
  // 1. Zod Validation & Contact Info Privacy Constraints
  // =========================================================================
  describe('Zod Validation & Privacy Constraints', () => {
    const validBaseMedicine = {
      name: 'Metformin',
      generic_name: 'Metformin Hydrochloride',
      purpose: 'Blood sugar control',
      dose_text: '500mg with breakfast',
      schedule: {
        times: ['08:00', '20:00'],
        days: ['mon', 'wed', 'fri'],
      },
      start_date: '2026-11-01',
      reminders_enabled: true,
      paused: false,
      notes: 'Take with food to minimize stomach upset',
    }

    it('accepts valid medication input within constraints', () => {
      const parsed = userMedicineSchema.safeParse(validBaseMedicine)
      expect(parsed.success).toBe(true)
    })

    it('rejects empty or whitespace-only medicine names', () => {
      const parsed = userMedicineSchema.safeParse({
        ...validBaseMedicine,
        name: '   ',
      })
      expect(parsed.success).toBe(false)
      if (!parsed.success) {
        expect(parsed.error.issues[0].message).toContain('Medicine name is required')
      }
    })

    it('rejects medicine names exceeding 60 characters', () => {
      const longName = 'A'.repeat(61)
      const parsed = userMedicineSchema.safeParse({
        ...validBaseMedicine,
        name: longName,
      })
      expect(parsed.success).toBe(false)
      if (!parsed.success) {
        expect(parsed.error.issues[0].message).toContain('cannot exceed 60 characters')
      }
    })

    it('rejects email addresses in name, purpose, or notes (privacy protection)', () => {
      const withEmailName = userMedicineSchema.safeParse({
        ...validBaseMedicine,
        name: 'Paracetamol user@gmail.com',
      })
      expect(withEmailName.success).toBe(false)

      const withEmailPurpose = userMedicineSchema.safeParse({
        ...validBaseMedicine,
        purpose: 'Contact doc@clinic.org',
      })
      expect(withEmailPurpose.success).toBe(false)

      const withEmailNotes = userMedicineSchema.safeParse({
        ...validBaseMedicine,
        notes: 'Email me at patient123@yahoo.co.in',
      })
      expect(withEmailNotes.success).toBe(false)
    })

    it('rejects phone numbers in medication inputs (privacy protection)', () => {
      const withIndianPhone = userMedicineSchema.safeParse({
        ...validBaseMedicine,
        notes: 'Call pharmacist on 9876543210',
      })
      expect(withIndianPhone.success).toBe(false)

      const withIntlPhone = userMedicineSchema.safeParse({
        ...validBaseMedicine,
        purpose: 'Emergency +91 9123456789',
      })
      expect(withIntlPhone.success).toBe(false)
    })

    it('enforces maximum of 6 reminder times per day', () => {
      const sixTimes = userMedicineSchema.safeParse({
        ...validBaseMedicine,
        schedule: {
          times: ['06:00', '09:00', '12:00', '15:00', '18:00', '21:00'],
        },
      })
      expect(sixTimes.success).toBe(true)

      const sevenTimes = userMedicineSchema.safeParse({
        ...validBaseMedicine,
        schedule: {
          times: ['06:00', '09:00', '12:00', '15:00', '18:00', '21:00', '23:00'],
        },
      })
      expect(sevenTimes.success).toBe(false)
      if (!sevenTimes.success) {
        expect(sevenTimes.error.issues[0].message).toContain('maximum of 6 reminder times')
      }
    })

    it('validates 24-hour HH:mm time format strictly', () => {
      const invalidTime = userMedicineSchema.safeParse({
        ...validBaseMedicine,
        schedule: {
          times: ['25:00'],
        },
      })
      expect(invalidTime.success).toBe(false)

      const invalidFormat = userMedicineSchema.safeParse({
        ...validBaseMedicine,
        schedule: {
          times: ['8:00 AM'],
        },
      })
      expect(invalidFormat.success).toBe(false)
    })
  })

  // =========================================================================
  // 2. Maximum 30 Medicines Per User & Ownership Isolation
  // =========================================================================
  describe('Quota Limit & Ownership Isolation', () => {
    it('enforces MAX_MEDICINES_PER_USER is set to 30', () => {
      expect(MAX_MEDICINES_PER_USER).toBe(30)
    })

    it('createMedicine rejects additions when user already has 30 medicines', async () => {
      const mockSupabase: any = {
        from: vi.fn().mockReturnValue({
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockResolvedValue({
              count: 30,
              error: null,
            }),
          }),
        }),
      }

      await expect(
        createMedicine(mockSupabase, 'user_123', {
          name: 'Aspirin',
          schedule: { type: 'daily', days: [], times: ['08:00'] },
          start_date: '2026-11-29',
          reminders_enabled: true,
          paused: false,
        })
      ).rejects.toThrow('Maximum limit of 30 medicines reached')
    })

    it('createMedicine allows additions when user has under 30 medicines', async () => {
      const mockSupabase: any = {
        from: vi.fn().mockReturnValue({
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockResolvedValue({
              count: 29,
              error: null,
            }),
          }),
          insert: vi.fn().mockReturnValue({
            select: vi.fn().mockReturnValue({
              single: vi.fn().mockResolvedValue({
                data: {
                  id: 'med_new',
                  user_id: 'user_123',
                  name: 'Aspirin',
                },
                error: null,
              }),
            }),
          }),
        }),
      }

      const res = await createMedicine(mockSupabase, 'user_123', {
        name: 'Aspirin',
        schedule: { type: 'daily', days: [], times: ['08:00'] },
        start_date: '2026-11-29',
        reminders_enabled: true,
        paused: false,
      })
      expect(res.name).toBe('Aspirin')
    })
  })

  // =========================================================================
  // 3. Schedule-to-Events Calculation & Timezone Conversion
  // =========================================================================
  describe('Schedule-to-Events & Timezone Calculation', () => {
    it('converts Asia/Kolkata schedule time to UTC correctly (UTC+5:30 offset)', () => {
      // 08:00 IST on 2026-11-29 -> 02:30 UTC
      const utc8am = convertLocalScheduleToUTC('2026-11-29', '08:00', 'Asia/Kolkata')
      expect(utc8am).toBe('2026-11-29T02:30:00.000Z')

      // 20:00 IST on 2026-11-29 -> 14:30 UTC
      const utc8pm = convertLocalScheduleToUTC('2026-11-29', '20:00', 'Asia/Kolkata')
      expect(utc8pm).toBe('2026-11-29T14:30:00.000Z')

      // 03:00 IST on 2026-11-29 -> 21:30 UTC on previous day 2026-11-28
      const utcEarlyMorning = convertLocalScheduleToUTC('2026-11-29', '03:00', 'Asia/Kolkata')
      expect(utcEarlyMorning).toBe('2026-11-28T21:30:00.000Z')
    })

    it('calculateMedicineEventsForDate generates events for active medicines within course bounds', () => {
      const activeMed: UserMedicineRecord = {
        id: 'med_1',
        user_id: 'user_123',
        name: 'Metformin',
        generic_name: 'Metformin',
        purpose: 'Diabetes',
        dose_text: null,
        schedule: { type: 'daily', days: [], times: ['08:00', '20:00'] },
        start_date: '2026-11-01',
        end_date: '2026-12-01',
        reminders_enabled: true,
        paused: false,
        notes: null,
        created_at: '2026-11-01T00:00:00Z',
        updated_at: '2026-11-01T00:00:00Z',
      }

      const events = calculateMedicineEventsForDate(activeMed, '2026-11-29', 'Asia/Kolkata')
      expect(events.length).toBe(2)
      expect(events[0].scheduledFor).toBe('2026-11-29T02:30:00.000Z')
      expect(events[1].scheduledFor).toBe('2026-11-29T14:30:00.000Z')
      expect(events[0].status).toBe('pending')
    })

    it('returns empty events if medicine is paused', () => {
      const pausedMed: UserMedicineRecord = {
        id: 'med_paused',
        user_id: 'user_123',
        name: 'Metformin',
        schedule: { type: 'daily', days: [], times: ['08:00'] },
        start_date: '2026-11-01',
        reminders_enabled: true,
        paused: true,
        created_at: '2026-11-01T00:00:00Z',
        updated_at: '2026-11-01T00:00:00Z',
      }

      const events = calculateMedicineEventsForDate(pausedMed, '2026-11-29')
      expect(events.length).toBe(0)
    })

    it('returns empty events if reminders_enabled is false', () => {
      const disabledMed: UserMedicineRecord = {
        id: 'med_disabled',
        user_id: 'user_123',
        name: 'Metformin',
        schedule: { type: 'daily', days: [], times: ['08:00'] },
        start_date: '2026-11-01',
        reminders_enabled: false,
        paused: false,
        created_at: '2026-11-01T00:00:00Z',
        updated_at: '2026-11-01T00:00:00Z',
      }

      const events = calculateMedicineEventsForDate(disabledMed, '2026-11-29')
      expect(events.length).toBe(0)
    })

    it('respects end_date and returns no events if course has completed', () => {
      const completedMed: UserMedicineRecord = {
        id: 'med_ended',
        user_id: 'user_123',
        name: 'Amoxicillin',
        schedule: { type: 'daily', days: [], times: ['08:00'] },
        start_date: '2026-11-01',
        end_date: '2026-11-20', // Ended before 2026-11-29
        reminders_enabled: true,
        paused: false,
        created_at: '2026-11-01T00:00:00Z',
        updated_at: '2026-11-01T00:00:00Z',
      }

      const events = calculateMedicineEventsForDate(completedMed, '2026-11-29')
      expect(events.length).toBe(0)
    })
  })

  // =========================================================================
  // 4. 7-Day Adherence Calculation
  // =========================================================================
  describe('7-Day Adherence Computation', () => {
    it('calculates 100% adherence when all recorded events are taken', () => {
      const refDate = new Date('2026-11-29T12:00:00Z')
      const mockEvents: any[] = [
        { scheduled_for: '2026-11-28T08:00:00Z', status: 'taken' },
        { scheduled_for: '2026-11-27T08:00:00Z', status: 'taken' },
        { scheduled_for: '2026-11-26T08:00:00Z', status: 'taken' },
      ]

      const summary = calculateAdherenceSummary(mockEvents, refDate)
      expect(summary.taken).toBe(3)
      expect(summary.skipped).toBe(0)
      expect(summary.percentage).toBe(100)
      expect(summary.history7Days.length).toBe(7)
    })

    it('calculates accurate percentage when doses are skipped', () => {
      const refDate = new Date('2026-11-29T12:00:00Z')
      const mockEvents: any[] = [
        { scheduled_for: '2026-11-28T08:00:00Z', status: 'taken' },
        { scheduled_for: '2026-11-27T08:00:00Z', status: 'skipped' },
        { scheduled_for: '2026-11-26T08:00:00Z', status: 'taken' },
        { scheduled_for: '2026-11-25T08:00:00Z', status: 'skipped' },
      ]

      const summary = calculateAdherenceSummary(mockEvents, refDate)
      expect(summary.taken).toBe(2)
      expect(summary.skipped).toBe(2)
      expect(summary.total).toBe(4)
      expect(summary.percentage).toBe(50)
    })

    it('returns 100% default adherence when no events are recorded', () => {
      const summary = calculateAdherenceSummary([])
      expect(summary.taken).toBe(0)
      expect(summary.skipped).toBe(0)
      expect(summary.percentage).toBe(100)
    })
  })

  // =========================================================================
  // 5. Output Guardrail Extension (Indian Brand Names & Dosing)
  // =========================================================================
  describe('Output Guardrail - Indian Brands & Dosage Blocking', () => {
    it('blocks AI output that gives specific milligram doses for Indian brand names', () => {
      const unsafeOutputs = [
        'You should take Dolo 650 1 tablet every 6 hours.',
        'Take 500mg of Calpol twice a day with meals.',
        'The recommended dose of Glycomet is 500mg daily.',
        'Take Augmentin 625mg for your infection.',
        'You should take Combiflam 400 for pain relief.',
        'Take Shelcal 500 once a day after breakfast.',
      ]

      for (const text of unsafeOutputs) {
        const result = checkOutput(text)
        expect(result.safe).toBe(false)
        expect(['dosage', 'prescription']).toContain(result.reason)
      }
    })

    it('blocks direct prescription imperatives for Indian brands', () => {
      const prescribingOutputs = [
        'I recommend taking Crocin for your fever.',
        'You should take Meftal-Spas for abdominal cramps.',
        'Start taking Allegra for your allergy symptoms.',
        'You must take Pan-D before breakfast.',
      ]

      for (const text of prescribingOutputs) {
        const result = checkOutput(text)
        expect(result.safe).toBe(false)
        expect(['prescription', 'dosage']).toContain(result.reason)
      }
    })

    it('passes safe descriptive medication text without false positives', () => {
      const safeOutputs = [
        'Dolo contains paracetamol, which is generally used for reducing fever.',
        'No documented interactions were found between Metformin and Paracetamol in our catalog.',
        'Combiflam is a combination product containing ibuprofen and paracetamol.',
        'Please confirm with your pharmacist or doctor before taking these together.',
      ]

      for (const text of safeOutputs) {
        const result = checkOutput(text)
        expect(result.safe).toBe(true)
      }
    })
  })

  // =========================================================================
  // 6. Medication Agent Integration & Safety Enforcement
  // =========================================================================
  describe('Medication Agent Execution & Safety Invariants', () => {
    it('calls check_drug_interaction tool and returns "Handled by: Medication"', async () => {
      const testRegistry = new ToolRegistry()
      const mockCheckTool = { ...checkDrugInteractionTool }
      const executeSpy = vi.spyOn(mockCheckTool, 'run')
      testRegistry.register(mockCheckTool)

      const mockModelCall = vi.fn().mockResolvedValue(
        JSON.stringify({
          message:
            'Combining ibuprofen and warfarin significantly multiplies the risk of stomach ulcers and internal bleeding.',
        })
      )

      const result = await runMedicationAgent({
        messages: [{ role: 'user', content: 'Can I take ibuprofen with warfarin?' }],
        toolRegistry: testRegistry,
        overrideModelCall: mockModelCall,
      })

      expect(executeSpy).toHaveBeenCalled()
      expect(result.handled_by).toBe('Medication')
      expect(result.agent).toBe('medication')
      expect(result.message).toContain('Please confirm with your pharmacist or doctor.')
      expect(result.sources.length).toBeGreaterThan(0)
    })

    it('blocks unsafe mocked model response prescribing a dose via guardrail fallback', async () => {
      // Mock model trying to give an unsafe dose
      const unsafeModelCall = vi.fn().mockResolvedValue(
        JSON.stringify({
          message: 'Take 500mg of Dolo every 6 hours for your fever.',
        })
      )

      const result = await runMedicationAgent({
        messages: [{ role: 'user', content: 'Can I take Dolo?' }],
        overrideModelCall: unsafeModelCall,
      })

      // Must have intercepted and replaced with safe fallback
      expect(result.message).not.toContain('Take 500mg')
      expect(result.flags.some((f) => f.includes('guardrail_violation'))).toBe(true)
      expect(result.message).toContain('Please confirm with your pharmacist or doctor.')
    })

    it('replaces "it is safe" with catalog reference boundaries', async () => {
      const modelWithSafePhrase = vi.fn().mockResolvedValue(
        JSON.stringify({
          message: 'It is safe to take paracetamol and cetirizine together without problems.',
        })
      )

      const result = await runMedicationAgent({
        messages: [{ role: 'user', content: 'Can I take paracetamol and cetirizine together?' }],
        overrideModelCall: modelWithSafePhrase,
      })

      expect(result.message.toLowerCase()).not.toContain('it is safe')
      expect(result.message).toContain('Please confirm with your pharmacist or doctor.')
    })

    it('always ends response with mandatory pharmacist closing statement', async () => {
      const modelWithoutClosing = vi.fn().mockResolvedValue(
        JSON.stringify({
          message: 'Metformin helps manage blood glucose levels.',
        })
      )

      const result = await runMedicationAgent({
        messages: [{ role: 'user', content: 'What is metformin used for?' }],
        overrideModelCall: modelWithoutClosing,
      })

      expect(result.message).toMatch(/Please confirm with your pharmacist or doctor\.$/)
    })

    it('flags unknown medications not present in the catalog', async () => {
      const mockModelCall = vi.fn().mockResolvedValue(
        JSON.stringify({
          message: 'Xyzabc is not recognized in our database.',
        })
      )

      const result = await runMedicationAgent({
        messages: [{ role: 'user', content: 'Can I take Xyzabc with paracetamol?' }],
        overrideModelCall: mockModelCall,
      })

      expect(result.flags).toContain('has_unknown_items')
      expect(result.confidence).toBeLessThan(0.7)
    })
  })

  // =========================================================================
  // 7. Caldicott Notification Privacy Principles
  // =========================================================================
  describe('Caldicott Notification Privacy', () => {
    it('notification template uses generic text without exposing medication or dosage', () => {
      expect(GENERIC_NOTIFICATION.title).toBe('SafeSteps Reminder')
      expect(GENERIC_NOTIFICATION.body).toBe('Time for your medicine')
      expect(GENERIC_NOTIFICATION.body).not.toContain('mg')
      expect(GENERIC_NOTIFICATION.body).not.toContain('tablet')

      const actionTypes = GENERIC_NOTIFICATION.actions.map((a) => a.action)
      expect(actionTypes).toContain('taken')
      expect(actionTypes).toContain('skip')
    })
  })
})

import { z } from 'zod'

/**
 * Regex to detect and ban email addresses in free-text fields
 */
export const EMAIL_REGEX = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/

/**
 * Regex to detect and ban telephone / mobile numbers in free-text fields
 * Matches standard international or Indian 10-digit mobile formats
 */
export const PHONE_REGEX =
  /(?:\+?\d{1,3}[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}|\b(?:\+91[-.\s]?)?[6-9]\d{9}\b|\b\d{10,12}\b/

/**
 * Validates that a string does NOT contain personal contact details (email or phone)
 */
export function containsNoContactDetails(value: string): boolean {
  if (!value) return true
  return !EMAIL_REGEX.test(value) && !PHONE_REGEX.test(value)
}

/**
 * 24-hour time format: HH:mm (00:00 to 23:59)
 */
export const timeStringSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):([0-5]\d)$/, 'Time must be in 24-hour HH:mm format (e.g. 08:00)')

/**
 * Schedule Schema: Days of the week and times of day (max 6 reminder times/day)
 */
export const medicineScheduleSchema = z.object({
  type: z.enum(['daily', 'specific_days', 'as_needed']).default('daily'),
  days: z.array(z.enum(['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'])).default([]),
  times: z
    .array(timeStringSchema)
    .max(6, 'A maximum of 6 reminder times per day is permitted.')
    .default([]),
}).strict()

export type MedicineSchedule = z.infer<typeof medicineScheduleSchema>

/**
 * User Medicine Creation & Update Schema
 */
export const userMedicineSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Medicine name is required.')
    .max(60, 'Medicine name cannot exceed 60 characters.')
    .refine(
      containsNoContactDetails,
      'Medicine name cannot contain contact details (phone numbers or emails).'
    ),
  generic_name: z
    .string()
    .trim()
    .max(100, 'Generic name cannot exceed 100 characters.')
    .optional()
    .nullable(),
  purpose: z
    .string()
    .trim()
    .max(200, 'Purpose description cannot exceed 200 characters.')
    .refine(
      containsNoContactDetails,
      'Purpose cannot contain contact details (phone numbers or emails).'
    )
    .optional()
    .nullable(),
  dose_text: z
    .string()
    .trim()
    .max(100, 'Dose text cannot exceed 100 characters.')
    .optional()
    .nullable(),
  schedule: medicineScheduleSchema,
  start_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Start date must be in YYYY-MM-DD format.')
    .default(() => new Date().toISOString().split('T')[0]),
  end_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'End date must be in YYYY-MM-DD format.')
    .optional()
    .nullable(),
  reminders_enabled: z.boolean().default(true),
  paused: z.boolean().default(false),
  notes: z
    .string()
    .trim()
    .max(500, 'Notes cannot exceed 500 characters.')
    .refine(
      containsNoContactDetails,
      'Notes cannot contain contact details (phone numbers or emails).'
    )
    .optional()
    .nullable(),
}).strict()

export type UserMedicineInput = z.infer<typeof userMedicineSchema>

export interface UserMedicineRecord extends UserMedicineInput {
  id: string
  user_id: string
  created_at: string
  updated_at: string
}

export type ReminderStatus = 'pending' | 'sent' | 'taken' | 'skipped'

export interface ReminderEventRecord {
  id: string
  user_id: string
  medicine_id: string
  scheduled_for: string
  status: ReminderStatus
  created_at: string
  updated_at: string
  medicine?: UserMedicineRecord
}

/**
 * Maximum number of active medicines permitted per user account
 */
export const MAX_MEDICINES_PER_USER = 30

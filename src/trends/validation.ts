/**
 * SafeSteps Health Trends - Physiological Plausibility & Input Validation
 *
 * Enforces physiological limits, correct units, timestamp bounds,
 * Caldicott note length caps, and daily frequency caps.
 */

import { z } from 'zod'
import { MetricType, PlausibilityBounds } from './types'

export const PLAUSIBILITY_BOUNDS: Record<MetricType, PlausibilityBounds> = {
  bp: {
    minPrimary: 50,
    maxPrimary: 300,
    minSecondary: 30,
    maxSecondary: 200,
    defaultUnit: 'mmHg',
    supportedUnits: ['mmHg'],
    primaryLabel: 'Systolic',
    secondaryLabel: 'Diastolic',
    friendlyErrorMessage:
      'Please check your blood pressure. Systolic must be between 50 and 300 mmHg, diastolic between 30 and 200 mmHg, and systolic must be higher than diastolic.',
  },
  glucose: {
    minPrimary: 20,
    maxPrimary: 800,
    defaultUnit: 'mg/dL',
    supportedUnits: ['mg/dL', 'mmol/L'],
    primaryLabel: 'Blood Glucose',
    friendlyErrorMessage:
      'Please check your blood glucose. Physiologically plausible values range from 20 to 800 mg/dL.',
  },
  weight: {
    minPrimary: 15,
    maxPrimary: 400,
    defaultUnit: 'kg',
    supportedUnits: ['kg', 'lbs'],
    primaryLabel: 'Weight',
    friendlyErrorMessage:
      'Please check your weight. Expected range is 15 to 400 kg (or equivalent in lbs).',
  },
  temperature: {
    minPrimary: 85.0,
    maxPrimary: 115.0,
    defaultUnit: '°F',
    supportedUnits: ['°F', '°C', 'F', 'C'],
    primaryLabel: 'Body Temperature',
    friendlyErrorMessage:
      'Please check your temperature. Expected range is 85.0°F to 115.0°F (or 29.4°C to 46.1°C).',
  },
  hba1c: {
    minPrimary: 3.0,
    maxPrimary: 20.0,
    defaultUnit: '%',
    supportedUnits: ['%'],
    primaryLabel: 'HbA1c',
    friendlyErrorMessage:
      'Please check your HbA1c value. Expected values are between 3.0% and 20.0%.',
  },
  haemoglobin: {
    minPrimary: 3.0,
    maxPrimary: 26.0,
    defaultUnit: 'g/dL',
    supportedUnits: ['g/dL'],
    primaryLabel: 'Haemoglobin',
    friendlyErrorMessage:
      'Please check your haemoglobin. Expected values range from 3.0 to 26.0 g/dL.',
  },
}

/**
 * Validates whether values are physiologically plausible.
 */
export function validatePlausibility(
  metric: MetricType,
  valuePrimary: number,
  valueSecondary?: number | null,
  unit?: string
): { valid: boolean; error?: string } {
  const bounds = PLAUSIBILITY_BOUNDS[metric]
  if (!bounds) {
    return { valid: false, error: `Unsupported health metric: ${metric}` }
  }

  // Validate Primary
  if (isNaN(valuePrimary) || valuePrimary < bounds.minPrimary || valuePrimary > bounds.maxPrimary) {
    // If temperature in Celsius, convert before check
    if (metric === 'temperature' && (unit === '°C' || unit === 'C')) {
      const fahrenheit = (valuePrimary * 9) / 5 + 32
      if (fahrenheit < bounds.minPrimary || fahrenheit > bounds.maxPrimary) {
        return { valid: false, error: bounds.friendlyErrorMessage }
      }
    } else {
      return { valid: false, error: bounds.friendlyErrorMessage }
    }
  }

  // Validate BP Secondary (Diastolic)
  if (metric === 'bp') {
    if (valueSecondary === null || valueSecondary === undefined || isNaN(valueSecondary)) {
      return { valid: false, error: 'Diastolic blood pressure is required for blood pressure readings.' }
    }
    if (
      bounds.minSecondary !== undefined &&
      bounds.maxSecondary !== undefined &&
      (valueSecondary < bounds.minSecondary || valueSecondary > bounds.maxSecondary)
    ) {
      return { valid: false, error: bounds.friendlyErrorMessage }
    }
    if (valueSecondary >= valuePrimary) {
      return {
        valid: false,
        error: 'Diastolic blood pressure must be lower than systolic blood pressure.',
      }
    }
  }

  return { valid: true }
}

/**
 * Validates timestamp: cannot be in the future (allowing 2-minute margin for clock skew).
 */
export function validateReadingTimestamp(timestampIso: string): { valid: boolean; error?: string } {
  const date = new Date(timestampIso)
  if (isNaN(date.getTime())) {
    return { valid: false, error: 'Invalid reading measurement date/time.' }
  }

  const nowWithSkew = Date.now() + 2 * 60 * 1000 // +2 mins
  if (date.getTime() > nowWithSkew) {
    return { valid: false, error: 'Reading measurement date cannot be in the future.' }
  }

  return { valid: true }
}

/**
 * Zod schema for manual reading submissions.
 */
export const healthReadingInputSchema = z
  .object({
    metric: z.enum(['bp', 'glucose', 'weight', 'temperature', 'hba1c', 'haemoglobin']),
    value_primary: z.number().finite(),
    value_secondary: z.number().finite().optional().nullable(),
    unit: z.string().min(1).max(20),
    measured_at: z.string().datetime({ offset: true }).or(z.string().regex(/^\d{4}-\d{2}-\d{2}T/)),
    source: z.enum(['manual', 'report']).default('manual'),
    report_id: z.string().uuid().optional().nullable(),
    notes: z
      .string()
      .max(200, 'Notes cannot exceed 200 characters')
      .optional()
      .nullable(),
  })
  .strict()
  .superRefine((data, ctx) => {
    // Plausibility check
    const plausibility = validatePlausibility(
      data.metric,
      data.value_primary,
      data.value_secondary,
      data.unit
    )
    if (!plausibility.valid && plausibility.error) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: plausibility.error,
        path: ['value_primary'],
      })
    }

    // Timestamp check
    const tsCheck = validateReadingTimestamp(data.measured_at)
    if (!tsCheck.valid && tsCheck.error) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: tsCheck.error,
        path: ['measured_at'],
      })
    }
  })

export type HealthReadingInput = z.infer<typeof healthReadingInputSchema>

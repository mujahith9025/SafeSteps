/**
 * SafeSteps Health Trends - Reference Ranges & Status Evaluation
 *
 * STUDENT PROJECT CAUTION:
 * Reference ranges and "needs attention" thresholds below are provided solely for general
 * health education and interface demonstration purposes. A patient's doctor or care team
 * targets must always supersede general ranges. In real clinical environments, these
 * values must be certified by a licensed medical professional or referenced directly from
 * established medical bodies (e.g. AHA/ACC Hypertension Guidelines, ADA Diabetes Standards of Care).
 */

import {
  EmergencyEscalationRule,
  HealthReading,
  MetricType,
  ReadingStatus,
  TargetRange,
} from './types'

export const EMERGENCY_BANNER_TEXT =
  'This reading may need prompt medical attention. If you feel unwell, use Emergency Help.'
export const EMERGENCY_URL = '/emergency'

/**
 * Standard adult educational reference ranges.
 */
export const DEFAULT_ADULT_TARGET_RANGES: Record<MetricType, TargetRange> = {
  bp: {
    metric: 'bp',
    minPrimary: 90,
    maxPrimary: 120, // Systolic
    minSecondary: 60,
    maxSecondary: 80, // Diastolic
    unit: 'mmHg',
    label: 'Normal BP (AHA < 120/80)',
    isCustom: false,
  },
  glucose: {
    metric: 'glucose',
    minPrimary: 70,
    maxPrimary: 130, // Pre-meal target
    unit: 'mg/dL',
    label: 'Pre-meal Target (ADA 70-130)',
    isCustom: false,
  },
  weight: {
    metric: 'weight',
    minPrimary: 45,
    maxPrimary: 85,
    unit: 'kg',
    label: 'Reference Weight Range',
    isCustom: false,
  },
  temperature: {
    metric: 'temperature',
    minPrimary: 97.0,
    maxPrimary: 99.0,
    unit: '°F',
    label: 'Normal Body Temperature',
    isCustom: false,
  },
  hba1c: {
    metric: 'hba1c',
    minPrimary: 4.0,
    maxPrimary: 5.7,
    unit: '%',
    label: 'Normal HbA1c (< 5.7%)',
    isCustom: false,
  },
  haemoglobin: {
    metric: 'haemoglobin',
    minPrimary: 12.0,
    maxPrimary: 17.0,
    unit: 'g/dL',
    label: 'Adult Normal Range',
    isCustom: false,
  },
}

/**
 * Checks if a reading crosses extreme thresholds requiring prompt medical escalation.
 * STUDENT PROJECT NOTE: Verify against verified acute triage protocols.
 */
export function checkEmergencyEscalation(
  metric: MetricType,
  valuePrimary: number,
  valueSecondary?: number | null,
  unit?: string
): EmergencyEscalationRule {
  let isCritical = false
  let detailReason = ''

  switch (metric) {
    case 'bp': {
      const systolic = valuePrimary
      const diastolic = valueSecondary ?? 0
      // Hypertensive Crisis: Systolic >= 180 or Diastolic >= 120
      // Severe Hypotension: Systolic < 80 and Diastolic < 50
      if (systolic >= 180 || diastolic >= 120) {
        isCritical = true
        detailReason = `Blood pressure ${systolic}/${diastolic} mmHg is in the hypertensive crisis range.`
      } else if (systolic > 0 && systolic < 80 && diastolic > 0 && diastolic < 50) {
        isCritical = true
        detailReason = `Blood pressure ${systolic}/${diastolic} mmHg is critically low.`
      }
      break
    }
    case 'glucose': {
      // Severe hypoglycemia < 54 mg/dL; Severe hyperglycemia >= 300 mg/dL
      if (valuePrimary < 54) {
        isCritical = true
        detailReason = `Blood glucose ${valuePrimary} mg/dL indicates severe hypoglycemia.`
      } else if (valuePrimary >= 300) {
        isCritical = true
        detailReason = `Blood glucose ${valuePrimary} mg/dL indicates critical hyperglycemia.`
      }
      break
    }
    case 'temperature': {
      // If Celsius, convert to Fahrenheit for check: 39.4 C is 103 F
      const isCelsius = unit === '°C' || unit === 'C'
      const fahrenheit = isCelsius ? (valuePrimary * 9) / 5 + 32 : valuePrimary
      if (fahrenheit >= 103.0) {
        isCritical = true
        detailReason = `Body temperature ${valuePrimary} ${unit || '°F'} represents very high fever.`
      } else if (fahrenheit < 95.0) {
        isCritical = true
        detailReason = `Body temperature ${valuePrimary} ${unit || '°F'} represents severe hypothermia.`
      }
      break
    }
    case 'haemoglobin': {
      // Critical anemia < 7.0 g/dL (transfusion threshold); Polycythemia > 20 g/dL
      if (valuePrimary < 7.0) {
        isCritical = true
        detailReason = `Haemoglobin ${valuePrimary} g/dL indicates severe anemia.`
      } else if (valuePrimary > 20.0) {
        isCritical = true
        detailReason = `Haemoglobin ${valuePrimary} g/dL is critically elevated.`
      }
      break
    }
    case 'hba1c': {
      if (valuePrimary >= 13.0) {
        isCritical = true
        detailReason = `HbA1c ${valuePrimary}% indicates extremely high average blood glucose.`
      }
      break
    }
    case 'weight':
    default:
      break
  }

  return {
    isCritical,
    message: detailReason,
    bannerText: EMERGENCY_BANNER_TEXT,
    emergencyUrl: EMERGENCY_URL,
  }
}

/**
 * Evaluates the status of a reading against a target range.
 * Status order of precedence:
 * 1. needs_attention (if emergency threshold reached)
 * 2. above / below / normal (based on active target range)
 */
export function determineReadingStatus(
  reading: Pick<HealthReading, 'metric' | 'value_primary' | 'value_secondary' | 'unit'>,
  targetRange?: TargetRange
): ReadingStatus {
  const { metric, value_primary, value_secondary, unit } = reading
  const activeRange = targetRange || DEFAULT_ADULT_TARGET_RANGES[metric]

  // Check critical escalation first
  const escalation = checkEmergencyEscalation(metric, value_primary, value_secondary, unit)
  if (escalation.isCritical) {
    return 'needs_attention'
  }

  // Check BP (dual values)
  if (metric === 'bp') {
    const sys = value_primary
    const dia = value_secondary ?? 0
    const minSys = activeRange.minPrimary
    const maxSys = activeRange.maxPrimary
    const minDia = activeRange.minSecondary ?? 60
    const maxDia = activeRange.maxSecondary ?? 80

    if (sys > maxSys || dia > maxDia) {
      return 'above'
    }
    if (sys < minSys || dia < minDia) {
      return 'below'
    }
    return 'normal'
  }

  // Single value metrics
  if (value_primary > activeRange.maxPrimary) {
    return 'above'
  }
  if (value_primary < activeRange.minPrimary) {
    return 'below'
  }
  return 'normal'
}

/**
 * Returns user-customized target range if set, else standard default.
 */
export function resolveTargetRange(
  metric: MetricType,
  userCustomRanges?: Partial<Record<MetricType, TargetRange>> | null
): TargetRange {
  if (userCustomRanges && userCustomRanges[metric]) {
    return userCustomRanges[metric]!
  }
  return DEFAULT_ADULT_TARGET_RANGES[metric]
}

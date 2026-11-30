/**
 * SafeSteps Health Trends & Telemetry Types
 *
 * Types for longitudinal biomarker readings, range boundaries,
 * statistical metrics, and emergency thresholds.
 */

export type MetricType =
  | 'bp'
  | 'glucose'
  | 'weight'
  | 'temperature'
  | 'hba1c'
  | 'haemoglobin'

export type ReadingSource = 'manual' | 'report'

export type ReadingStatus = 'normal' | 'above' | 'below' | 'needs_attention'

export type TrendDirection = 'up' | 'down' | 'stable'

export type DateRangePreset = '7d' | '30d' | '90d' | '1y' | 'all'

export interface HealthReading {
  id: string
  user_id: string
  metric: MetricType
  value_primary: number
  value_secondary?: number | null // Diastolic for BP
  unit: string
  measured_at: string // ISO timestamp
  source: ReadingSource
  report_id?: string | null
  notes?: string | null
  created_at?: string
  status?: ReadingStatus
}

export interface TargetRange {
  metric: MetricType
  minPrimary: number
  maxPrimary: number
  minSecondary?: number
  maxSecondary?: number
  unit: string
  label: string
  isCustom?: boolean
}

export interface PlausibilityBounds {
  minPrimary: number
  maxPrimary: number
  minSecondary?: number
  maxSecondary?: number
  defaultUnit: string
  supportedUnits: string[]
  primaryLabel: string
  secondaryLabel?: string
  friendlyErrorMessage: string
}

export interface EmergencyEscalationRule {
  isCritical: boolean
  message: string
  bannerText: string
  emergencyUrl: string
}

export interface TrendStatistics {
  metric: MetricType
  dateRange: DateRangePreset
  count: number
  latest: HealthReading | null
  averagePrimary: number | null
  averageSecondary: number | null
  minPrimary: number | null
  maxPrimary: number | null
  minSecondary: number | null
  maxSecondary: number | null
  direction: TrendDirection
  slope: number
  percentageOutsideRange: number
  percentageInsideRange: number
  needsAttentionCount: number
  targetRange: TargetRange
}

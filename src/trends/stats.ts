/**
 * SafeSteps Health Trends - Statistical Calculation Engine
 *
 * Deterministic computation of summary statistics, linear regression slope,
 * trend direction, and range conformity percentages.
 *
 * All mathematical outcomes are strictly calculated in code, never by LLMs.
 */

import { determineReadingStatus, resolveTargetRange } from './ranges'
import {
  DateRangePreset,
  HealthReading,
  MetricType,
  TargetRange,
  TrendDirection,
  TrendStatistics,
} from './types'

/**
 * Slope threshold per metric for classifying trend direction.
 * Any linear slope whose absolute value is below the threshold is classified as 'stable'.
 */
export const SLOPE_THRESHOLDS: Record<MetricType, number> = {
  bp: 1.5, // mmHg
  glucose: 2.0, // mg/dL
  weight: 0.2, // kg
  temperature: 0.2, // °F
  hba1c: 0.1, // %
  haemoglobin: 0.2, // g/dL
}

/**
 * Filters readings based on a selected date range preset.
 */
export function filterReadingsByDateRange(
  readings: HealthReading[],
  preset: DateRangePreset,
  referenceDate: Date = new Date()
): HealthReading[] {
  if (preset === 'all') {
    return readings
  }

  const nowMs = referenceDate.getTime()
  let days = 30

  switch (preset) {
    case '7d':
      days = 7
      break
    case '30d':
      days = 30
      break
    case '90d':
      days = 90
      break
    case '1y':
      days = 365
      break
  }

  const cutoffMs = nowMs - days * 24 * 60 * 60 * 1000
  return readings.filter((r) => {
    const readingTime = new Date(r.measured_at).getTime()
    return readingTime >= cutoffMs && readingTime <= nowMs + 5 * 60 * 1000 // allow small clock skew
  })
}

/**
 * Calculates standard simple linear regression slope:
 * slope = (N * sum(xy) - sum(x) * sum(y)) / (N * sum(x^2) - (sum(x))^2)
 * Where x is reading index 0..(n-1) and y is reading value.
 */
export function calculateLinearSlope(values: number[]): number {
  const n = values.length
  if (n < 2) return 0

  let sumX = 0
  let sumY = 0
  let sumXY = 0
  let sumXX = 0

  for (let i = 0; i < n; i++) {
    const x = i
    const y = values[i]
    sumX += x
    sumY += y
    sumXY += x * y
    sumXX += x * x
  }

  const denominator = n * sumXX - sumX * sumX
  if (denominator === 0) return 0

  return (n * sumXY - sumX * sumY) / denominator
}

/**
 * Computes deterministic statistics for health readings.
 */
export function computeTrendStatistics(
  readings: HealthReading[],
  metric: MetricType,
  dateRange: DateRangePreset = '30d',
  userCustomRanges?: Partial<Record<MetricType, TargetRange>> | null
): TrendStatistics {
  const targetRange = resolveTargetRange(metric, userCustomRanges)

  // Filter by date range
  const filtered = filterReadingsByDateRange(readings, dateRange)

  // Sort chronologically ascending
  const sorted = [...filtered].sort(
    (a, b) => new Date(a.measured_at).getTime() - new Date(b.measured_at).getTime()
  )

  const count = sorted.length

  if (count === 0) {
    return {
      metric,
      dateRange,
      count: 0,
      latest: null,
      averagePrimary: null,
      averageSecondary: null,
      minPrimary: null,
      maxPrimary: null,
      minSecondary: null,
      maxSecondary: null,
      direction: 'stable',
      slope: 0,
      percentageOutsideRange: 0,
      percentageInsideRange: 100,
      needsAttentionCount: 0,
      targetRange,
    }
  }

  const latest = sorted[sorted.length - 1]

  // Primary values
  const primaryValues = sorted.map((r) => r.value_primary)
  const sumPrimary = primaryValues.reduce((acc, v) => acc + v, 0)
  const minPrimary = Math.min(...primaryValues)
  const maxPrimary = Math.max(...primaryValues)
  const rawAvgPrimary = sumPrimary / count
  const averagePrimary = Number(rawAvgPrimary.toFixed(metric === 'hba1c' ? 2 : 1))

  // Secondary values (BP Diastolic)
  let averageSecondary: number | null = null
  let minSecondary: number | null = null
  let maxSecondary: number | null = null

  if (metric === 'bp') {
    const secondaryValues = sorted
      .map((r) => r.value_secondary)
      .filter((v): v is number => typeof v === 'number')

    if (secondaryValues.length > 0) {
      const sumSecondary = secondaryValues.reduce((acc, v) => acc + v, 0)
      minSecondary = Math.min(...secondaryValues)
      maxSecondary = Math.max(...secondaryValues)
      averageSecondary = Number((sumSecondary / secondaryValues.length).toFixed(1))
    }
  }

  // Linear regression slope & direction
  const slope = Number(calculateLinearSlope(primaryValues).toFixed(2))
  const threshold = SLOPE_THRESHOLDS[metric] || 0.5
  let direction: TrendDirection = 'stable'
  if (slope > threshold) {
    direction = 'up'
  } else if (slope < -threshold) {
    direction = 'down'
  }

  // Range conformity
  let outsideCount = 0
  let needsAttentionCount = 0

  sorted.forEach((r) => {
    const status = determineReadingStatus(r, targetRange)
    if (status === 'needs_attention') {
      needsAttentionCount++
      outsideCount++
    } else if (status === 'above' || status === 'below') {
      outsideCount++
    }
  })

  const percentageOutsideRange = Math.round((outsideCount / count) * 100)
  const percentageInsideRange = 100 - percentageOutsideRange

  return {
    metric,
    dateRange,
    count,
    latest,
    averagePrimary,
    averageSecondary,
    minPrimary,
    maxPrimary,
    minSecondary,
    maxSecondary,
    direction,
    slope,
    percentageOutsideRange,
    percentageInsideRange,
    needsAttentionCount,
    targetRange,
  }
}

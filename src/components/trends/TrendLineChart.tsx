'use client'

import React from 'react'
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceArea,
} from 'recharts'
import { HealthReading, TargetRange, MetricType } from '@/trends/types'

interface TrendLineChartProps {
  readings: HealthReading[]
  metric: MetricType
  targetRange: TargetRange
  height?: number
}

interface ChartDataPoint {
  id: string
  dateLabel: string
  fullDate: string
  primary: number
  secondary?: number | null
  status?: string
  notes?: string | null
  source: string
}

interface CustomTooltipProps {
  active?: boolean
  payload?: any[]
  metric: MetricType
  targetRange: TargetRange
}

function CustomTooltip({ active, payload, metric, targetRange }: CustomTooltipProps) {
  if (!active || !payload || !payload.length) return null
  const pt: ChartDataPoint = payload[0].payload

  return (
    <div className="bg-slate-900/95 text-white p-3 rounded-xl shadow-lg border border-slate-700/80 text-xs backdrop-blur-md max-w-xs">
      <div className="text-slate-400 font-medium mb-1">{pt.fullDate}</div>
      <div className="space-y-1 my-1.5">
        {metric === 'bp' ? (
          <>
            <div className="flex items-center justify-between gap-4">
              <span className="text-teal-300 font-medium flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-teal-400" />
                Systolic:
              </span>
              <span className="font-bold text-white">{pt.primary} mmHg</span>
            </div>
            {pt.secondary !== undefined && pt.secondary !== null && (
              <div className="flex items-center justify-between gap-4">
                <span className="text-sky-300 font-medium flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-sky-400" />
                  Diastolic:
                </span>
                <span className="font-bold text-white">{pt.secondary} mmHg</span>
              </div>
            )}
          </>
        ) : (
          <div className="flex items-center justify-between gap-4">
            <span className="text-teal-300 font-medium">{targetRange.label}:</span>
            <span className="font-bold text-white">
              {pt.primary} {targetRange.unit}
            </span>
          </div>
        )}
      </div>

      {pt.status && (
        <div className="mt-2 pt-1.5 border-t border-slate-800 flex items-center justify-between">
          <span className="text-slate-400">Status:</span>
          <span
            className={`font-semibold capitalize ${
              pt.status === 'normal'
                ? 'text-emerald-400'
                : pt.status === 'needs_attention'
                  ? 'text-rose-400 font-bold'
                  : 'text-amber-400'
            }`}
          >
            {pt.status.replace('_', ' ')}
          </span>
        </div>
      )}

      {pt.notes && (
        <div className="mt-1 text-[11px] text-slate-300 italic line-clamp-2">
          &ldquo;{pt.notes}&rdquo;
        </div>
      )}
    </div>
  )
}

export function TrendLineChart({
  readings,
  metric,
  targetRange,
  height = 340,
}: TrendLineChartProps) {
  // Sort readings chronologically ascending
  const sorted = [...readings].sort(
    (a, b) => new Date(a.measured_at).getTime() - new Date(b.measured_at).getTime()
  )

  const data: ChartDataPoint[] = sorted.map((r) => {
    const d = new Date(r.measured_at)
    return {
      id: r.id,
      dateLabel: d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }),
      fullDate: `${d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })} ${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`,
      primary: r.value_primary,
      secondary: r.value_secondary,
      status: r.status,
      notes: r.notes,
      source: r.source,
    }
  })

  // Calculate dynamic Y-axis domain
  let allValues = data.map((d) => d.primary)
  if (metric === 'bp') {
    const secValues = data
      .map((d) => d.secondary)
      .filter((v): v is number => typeof v === 'number')
    allValues = [...allValues, ...secValues]
  }

  const dataMin = allValues.length > 0 ? Math.min(...allValues) : targetRange.minPrimary
  const dataMax = allValues.length > 0 ? Math.max(...allValues) : targetRange.maxPrimary
  const yMin = Math.max(0, Math.floor(Math.min(dataMin, targetRange.minPrimary) * 0.85))
  const yMax = Math.ceil(Math.max(dataMax, targetRange.maxPrimary) * 1.15)

  return (
    <div className="w-full bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xs">
      {/* Chart Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider">
            Biomarker Progression
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Shaded region indicates recommended target range ({targetRange.minPrimary} -{' '}
            {targetRange.maxPrimary} {targetRange.unit})
          </p>
        </div>

        {/* Legend */}
        <div className="flex items-center gap-3 text-xs">
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-0.5 bg-teal-600 rounded-full" />
            <span className="text-slate-600 dark:text-slate-300 font-medium">
              {metric === 'bp' ? 'Systolic' : 'Measured Value'}
            </span>
          </div>
          {metric === 'bp' && (
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-0.5 bg-sky-600 rounded-full" />
              <span className="text-slate-600 dark:text-slate-300 font-medium">Diastolic</span>
            </div>
          )}
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-3 bg-teal-100 dark:bg-teal-950/60 border border-teal-300 dark:border-teal-800 rounded-xs" />
            <span className="text-slate-500 dark:text-slate-400">Target Range</span>
          </div>
        </div>
      </div>

      {/* Chart Container */}
      {data.length === 0 ? (
        <div
          className="w-full flex flex-col items-center justify-center text-slate-400 dark:text-slate-600 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl"
          style={{ height }}
        >
          <p className="text-sm font-medium">No readings in this date range.</p>
          <p className="text-xs text-slate-400">Log a new reading to start charting.</p>
        </div>
      ) : (
        <div style={{ width: '100%', height }}>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart
              data={data}
              margin={{ top: 12, right: 16, left: -16, bottom: 0 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" strokeOpacity={0.6} />

              <XAxis
                dataKey="dateLabel"
                stroke="#94a3b8"
                fontSize={11}
                tickLine={false}
                axisLine={{ stroke: '#cbd5e1' }}
              />

              <YAxis
                domain={[yMin, yMax]}
                stroke="#94a3b8"
                fontSize={11}
                tickLine={false}
                axisLine={{ stroke: '#cbd5e1' }}
                unit={` ${targetRange.unit}`}
              />

              {/* Shaded Target Range Band */}
              <ReferenceArea
                y1={targetRange.minPrimary}
                y2={targetRange.maxPrimary}
                fill="#0f766e"
                fillOpacity={0.08}
                stroke="#0f766e"
                strokeOpacity={0.25}
                strokeDasharray="4 4"
              />

              <Tooltip content={<CustomTooltip metric={metric} targetRange={targetRange} />} />

              {/* Primary Line (Systolic or Single Value) */}
              <Line
                type="monotone"
                dataKey="primary"
                name={metric === 'bp' ? 'Systolic' : 'Value'}
                stroke="#0f766e"
                strokeWidth={2.5}
                dot={{ r: 4, fill: '#0f766e', strokeWidth: 1.5, stroke: '#ffffff' }}
                activeDot={{ r: 6, fill: '#0f766e', stroke: '#ffffff', strokeWidth: 2 }}
              />

              {/* Secondary Line for BP Diastolic */}
              {metric === 'bp' && (
                <Line
                  type="monotone"
                  dataKey="secondary"
                  name="Diastolic"
                  stroke="#0284c7"
                  strokeWidth={2}
                  strokeDasharray="3 3"
                  dot={{ r: 3.5, fill: '#0284c7', strokeWidth: 1.5, stroke: '#ffffff' }}
                  activeDot={{ r: 5.5, fill: '#0284c7', stroke: '#ffffff', strokeWidth: 2 }}
                />
              )}
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  )
}

'use client'

import React, { useState, useMemo, useEffect } from 'react'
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
import { Table, Eye, EyeOff, FileText, CheckCircle2, AlertTriangle, Info } from 'lucide-react'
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
  const [showTable, setShowTable] = useState(false)
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(() => {
    if (typeof window !== 'undefined') {
      return window.matchMedia('(prefers-reduced-motion: reduce)').matches
    }
    return false
  })

  useEffect(() => {
    if (typeof window === 'undefined') return
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
    const handler = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches)
    mediaQuery.addEventListener('change', handler)
    return () => mediaQuery.removeEventListener('change', handler)
  }, [])

  // Sort readings chronologically ascending
  const sorted = useMemo(() => {
    return [...readings].sort(
      (a, b) => new Date(a.measured_at).getTime() - new Date(b.measured_at).getTime()
    )
  }, [readings])

  const data: ChartDataPoint[] = useMemo(() => {
    return sorted.map((r) => {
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
  }, [sorted])

  // Accessible text alternative summary sentence
  const summarySentence = useMemo(() => {
    if (data.length === 0) return 'No readings logged in this date range.'
    const latest = data[data.length - 1]
    const readingDesc =
      metric === 'bp' && latest.secondary !== null && latest.secondary !== undefined
        ? `${latest.primary}/${latest.secondary} mmHg`
        : `${latest.primary} ${targetRange.unit}`
    return `${data.length} reading${data.length > 1 ? 's' : ''} recorded. Latest reading is ${readingDesc} on ${latest.dateLabel} (Status: ${latest.status ? latest.status.replace('_', ' ') : 'Normal'}). Target range is ${targetRange.minPrimary} - ${targetRange.maxPrimary} ${targetRange.unit}.`
  }, [data, metric, targetRange])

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
    <div className="w-full bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xs flex flex-col gap-4">
      {/* Chart Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider">
            Biomarker Progression
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Shaded band represents recommended target ({targetRange.minPrimary} -{' '}
            {targetRange.maxPrimary} {targetRange.unit})
          </p>
        </div>

        {/* Legend & Table View Toggle Button */}
        <div className="flex items-center gap-3 text-xs flex-wrap">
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

          <button
            type="button"
            onClick={() => setShowTable(!showTable)}
            aria-expanded={showTable}
            aria-controls="chart-accessible-table"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold transition-colors min-h-[44px] cursor-pointer"
          >
            <Table className="w-4 h-4 text-teal-700 dark:text-teal-400" aria-hidden="true" />
            <span>{showTable ? 'Hide data table' : 'Show data table'}</span>
          </button>
        </div>
      </div>

      {/* Text Alternative Summary Sentence (WCAG 2.1 AA Chart Accessibility) */}
      <div
        className="p-3 bg-teal-50/70 dark:bg-teal-950/40 border border-teal-200/60 dark:border-teal-800/60 rounded-xl text-xs text-teal-950 dark:text-teal-200 flex items-start gap-2.5"
        role="region"
        aria-label="Chart summary"
      >
        <Info className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0 mt-0.5" aria-hidden="true" />
        <span className="leading-relaxed font-medium">
          <strong>Text summary:</strong> {summarySentence}
        </span>
      </div>

      {/* Chart Visual Container (min-h-[340px] avoids Layout Shift) */}
      {data.length === 0 ? (
        <div
          className="w-full flex flex-col items-center justify-center text-slate-400 dark:text-slate-600 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl min-h-[340px]"
          style={{ height }}
        >
          <p className="text-sm font-medium">No readings in this date range.</p>
          <p className="text-xs text-slate-400">Log a new reading to start charting.</p>
        </div>
      ) : (
        <div className="w-full min-h-[340px]" style={{ height }}>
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
                isAnimationActive={!prefersReducedMotion}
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
                  isAnimationActive={!prefersReducedMotion}
                  dot={{ r: 3.5, fill: '#0284c7', strokeWidth: 1.5, stroke: '#ffffff' }}
                  activeDot={{ r: 5.5, fill: '#0284c7', stroke: '#ffffff', strokeWidth: 2 }}
                />
              )}
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}

      {/* Accessible Data Table Alternative */}
      {showTable && data.length > 0 && (
        <div id="chart-accessible-table" className="overflow-x-auto mt-2 animate-in fade-in duration-150">
          <table className="w-full text-left text-xs border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <caption className="sr-only">
              Data table of {targetRange.label} readings over time
            </caption>
            <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 font-semibold border-b border-slate-200 dark:border-slate-700">
              <tr>
                <th scope="col" className="p-2.5">Date &amp; Time</th>
                <th scope="col" className="p-2.5">
                  {metric === 'bp' ? 'Reading (Systolic/Diastolic)' : `Reading (${targetRange.unit})`}
                </th>
                <th scope="col" className="p-2.5">Status</th>
                <th scope="col" className="p-2.5">Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.map((row) => (
                <tr key={row.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/40">
                  <td className="p-2.5 font-medium text-slate-900 dark:text-white whitespace-nowrap">
                    {row.fullDate}
                  </td>
                  <td className="p-2.5 font-bold text-slate-900 dark:text-white">
                    {metric === 'bp' && row.secondary !== null && row.secondary !== undefined
                      ? `${row.primary}/${row.secondary} mmHg`
                      : `${row.primary} ${targetRange.unit}`}
                  </td>
                  <td className="p-2.5">
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                        row.status === 'normal'
                          ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                          : row.status === 'needs_attention'
                          ? 'bg-rose-50 text-rose-800 border border-rose-200'
                          : 'bg-amber-50 text-amber-800 border border-amber-200'
                      }`}
                    >
                      {row.status === 'normal' ? (
                        <CheckCircle2 className="w-3 h-3 text-emerald-600" aria-hidden="true" />
                      ) : (
                        <AlertTriangle className="w-3 h-3 text-amber-600" aria-hidden="true" />
                      )}
                      <span>{row.status ? row.status.replace('_', ' ') : 'Normal'}</span>
                    </span>
                  </td>
                  <td className="p-2.5 text-slate-600 dark:text-slate-400">
                    {row.notes || '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

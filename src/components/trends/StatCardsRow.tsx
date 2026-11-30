'use client'

import React from 'react'
import {
  TrendingUp,
  TrendingDown,
  Minus,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Target,
} from 'lucide-react'
import { TrendStatistics } from '@/trends/types'

interface StatCardsRowProps {
  stats: TrendStatistics
}

export function StatCardsRow({ stats }: StatCardsRowProps) {
  const { latest, metric, targetRange } = stats

  // 1. Format Latest Value
  let latestDisplay = '—'
  if (latest) {
    if (metric === 'bp' && latest.value_secondary) {
      latestDisplay = `${latest.value_primary}/${latest.value_secondary}`
    } else {
      latestDisplay = `${latest.value_primary}`
    }
  }

  // 2. Format Average
  let avgDisplay = '—'
  if (stats.averagePrimary !== null) {
    if (metric === 'bp' && stats.averageSecondary !== null) {
      avgDisplay = `${stats.averagePrimary}/${stats.averageSecondary}`
    } else {
      avgDisplay = `${stats.averagePrimary}`
    }
  }

  // 3. Direction config
  const directionConfig = {
    up: {
      label: 'Trending Up',
      color: 'text-amber-600 dark:text-amber-400',
      bgColor: 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-900/50',
      icon: TrendingUp,
    },
    down: {
      label: 'Trending Down',
      color: 'text-sky-600 dark:text-sky-400',
      bgColor: 'bg-sky-50 dark:bg-sky-950/40 border-sky-200 dark:border-sky-900/50',
      icon: TrendingDown,
    },
    stable: {
      label: 'Steady / Stable',
      color: 'text-teal-600 dark:text-teal-400',
      bgColor: 'bg-teal-50 dark:bg-teal-950/40 border-teal-200 dark:border-teal-900/50',
      icon: Minus,
    },
  }[stats.direction]

  const DirIcon = directionConfig.icon

  // Format relative timestamp
  function formatRelativeTime(isoString?: string) {
    if (!isoString) return ''
    const date = new Date(isoString)
    return date.toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    })
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {/* Card 1: Latest Reading */}
      <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-xs flex flex-col justify-between">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
            Latest Reading
          </span>
          {latest?.status && (
            <span
              className={`text-[11px] font-medium px-2 py-0.5 rounded-full flex items-center gap-1 ${
                latest.status === 'normal'
                  ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                  : latest.status === 'needs_attention'
                    ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 font-semibold'
                    : 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
              }`}
            >
              {latest.status === 'normal' ? (
                <CheckCircle2 className="w-3 h-3 text-emerald-600" />
              ) : (
                <AlertTriangle className="w-3 h-3" />
              )}
              {latest.status.replace('_', ' ')}
            </span>
          )}
        </div>
        <div className="mt-3">
          <div className="flex items-baseline gap-1.5">
            <span className="text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
              {latestDisplay}
            </span>
            <span className="text-sm font-semibold text-slate-500 dark:text-slate-400">
              {targetRange.unit}
            </span>
          </div>
          <div className="mt-1 flex items-center gap-1 text-xs text-slate-400 dark:text-slate-500">
            <Clock className="w-3 h-3" />
            <span>{latest ? formatRelativeTime(latest.measured_at) : 'No readings yet'}</span>
          </div>
        </div>
      </div>

      {/* Card 2: Period Average */}
      <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-xs flex flex-col justify-between">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
            Period Average
          </span>
          <span className="text-[11px] font-mono text-slate-400 dark:text-slate-500">
            n = {stats.count}
          </span>
        </div>
        <div className="mt-3">
          <div className="flex items-baseline gap-1.5">
            <span className="text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
              {avgDisplay}
            </span>
            <span className="text-sm font-semibold text-slate-500 dark:text-slate-400">
              {targetRange.unit}
            </span>
          </div>
          <div className="mt-1 flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
            <Target className="w-3 h-3 text-teal-600" />
            <span>
              Target: {targetRange.minPrimary}-{targetRange.maxPrimary}{' '}
              {targetRange.minSecondary !== undefined && `/${targetRange.minSecondary}-${targetRange.maxSecondary}`}{' '}
              {targetRange.unit}
            </span>
          </div>
        </div>
      </div>

      {/* Card 3: Trend Trajectory */}
      <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-xs flex flex-col justify-between">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
            Trajectory
          </span>
          <div
            className={`w-6 h-6 rounded-lg flex items-center justify-center border ${directionConfig.bgColor}`}
          >
            <DirIcon className={`w-3.5 h-3.5 ${directionConfig.color}`} />
          </div>
        </div>
        <div className="mt-3">
          <div className={`text-xl font-bold tracking-tight ${directionConfig.color}`}>
            {directionConfig.label}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {stats.count < 3
              ? 'Add 3+ readings for trajectory'
              : `Linear slope: ${stats.slope > 0 ? '+' : ''}${stats.slope} / reading`}
          </div>
        </div>
      </div>

      {/* Card 4: Target Conformity */}
      <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-xs flex flex-col justify-between">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
            Target Conformity
          </span>
          <span className="text-xs font-bold text-teal-700 dark:text-teal-400">
            {stats.percentageInsideRange}% in range
          </span>
        </div>
        <div className="mt-3">
          <div className="w-full bg-slate-100 dark:bg-slate-800 rounded-full h-2.5 overflow-hidden">
            <div
              className="bg-teal-600 dark:bg-teal-500 h-2.5 rounded-full transition-all duration-300"
              style={{ width: `${stats.percentageInsideRange}%` }}
            />
          </div>
          <div className="mt-2 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>
              {stats.count - Math.round((stats.percentageOutsideRange * stats.count) / 100)} normal
            </span>
            <span>
              {stats.needsAttentionCount > 0 && (
                <span className="text-rose-600 dark:text-rose-400 font-semibold mr-1">
                  {stats.needsAttentionCount} urgent •{' '}
                </span>
              )}
              {Math.round((stats.percentageOutsideRange * stats.count) / 100)} outside
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}

'use client'

import React from 'react'
import { DateRangePreset } from '@/trends/types'

interface DateRangeOption {
  value: DateRangePreset
  label: string
  title: string
}

const RANGE_OPTIONS: DateRangeOption[] = [
  { value: '7d', label: '7D', title: 'Last 7 days' },
  { value: '30d', label: '30D', title: 'Last 30 days' },
  { value: '90d', label: '90D', title: 'Last 90 days' },
  { value: '1y', label: '1Y', title: 'Past year' },
  { value: 'all', label: 'All', title: 'Complete history' },
]

interface DateRangeSelectorProps {
  selectedRange: DateRangePreset
  onSelect: (range: DateRangePreset) => void
}

export function DateRangeSelector({ selectedRange, onSelect }: DateRangeSelectorProps) {
  return (
    <div
      className="inline-flex p-1 bg-slate-100 dark:bg-slate-800/80 rounded-xl border border-slate-200/80 dark:border-slate-700/60"
      role="group"
      aria-label="Select date range"
    >
      {RANGE_OPTIONS.map((opt) => {
        const isSelected = selectedRange === opt.value
        return (
          <button
            key={opt.value}
            type="button"
            title={opt.title}
            aria-pressed={isSelected}
            onClick={() => onSelect(opt.value)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all duration-150 cursor-pointer ${
              isSelected
                ? 'bg-white dark:bg-slate-700 text-teal-800 dark:text-teal-300 shadow-xs ring-1 ring-slate-900/5'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {opt.label}
          </button>
        )
      })}
    </div>
  )
}

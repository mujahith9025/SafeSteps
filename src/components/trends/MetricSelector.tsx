'use client'

import React from 'react'
import {
  Activity,
  Droplet,
  Scale,
  Thermometer,
  Percent,
  HeartPulse,
} from 'lucide-react'
import { MetricType } from '@/trends/types'

interface MetricOption {
  type: MetricType
  label: string
  shortLabel: string
  unit: string
  icon: React.ComponentType<{ className?: string }>
}

const METRIC_OPTIONS: MetricOption[] = [
  {
    type: 'bp',
    label: 'Blood Pressure',
    shortLabel: 'BP',
    unit: 'mmHg',
    icon: Activity,
  },
  {
    type: 'glucose',
    label: 'Blood Glucose',
    shortLabel: 'Sugar',
    unit: 'mg/dL',
    icon: Droplet,
  },
  {
    type: 'weight',
    label: 'Weight',
    shortLabel: 'Weight',
    unit: 'kg',
    icon: Scale,
  },
  {
    type: 'temperature',
    label: 'Temperature',
    shortLabel: 'Temp',
    unit: '°F',
    icon: Thermometer,
  },
  {
    type: 'hba1c',
    label: 'HbA1c',
    shortLabel: 'HbA1c',
    unit: '%',
    icon: Percent,
  },
  {
    type: 'haemoglobin',
    label: 'Haemoglobin',
    shortLabel: 'Hb',
    unit: 'g/dL',
    icon: HeartPulse,
  },
]

interface MetricSelectorProps {
  selectedMetric: MetricType
  onSelect: (metric: MetricType) => void
  readingsCounts?: Partial<Record<MetricType, number>>
}

export function MetricSelector({
  selectedMetric,
  onSelect,
  readingsCounts = {},
}: MetricSelectorProps) {
  return (
    <div className="w-full overflow-x-auto pb-1 scrollbar-thin">
      <div
        className="flex space-x-2 p-1.5 bg-slate-100 dark:bg-slate-800/60 rounded-2xl min-w-max border border-slate-200/80 dark:border-slate-700/60"
        role="tablist"
        aria-label="Health metric tabs"
      >
        {METRIC_OPTIONS.map((opt) => {
          const isSelected = selectedMetric === opt.type
          const Icon = opt.icon
          const count = readingsCounts[opt.type] || 0

          return (
            <button
              key={opt.type}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => onSelect(opt.type)}
              className={`flex items-center gap-2.5 px-3.5 py-2 rounded-xl text-sm font-medium transition-all duration-150 cursor-pointer ${
                isSelected
                  ? 'bg-teal-700 dark:bg-teal-600 text-white shadow-sm ring-1 ring-teal-800/20'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-slate-700/50'
              }`}
            >
              <Icon
                className={`w-4 h-4 ${
                  isSelected ? 'text-white' : 'text-slate-500 dark:text-slate-400'
                }`}
              />
              <span className="whitespace-nowrap">{opt.label}</span>
              <span
                className={`text-[11px] px-1.5 py-0.5 rounded-full font-mono ${
                  isSelected
                    ? 'bg-teal-800/60 text-teal-100'
                    : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-400'
                }`}
              >
                {opt.unit}
              </span>
              {count > 0 && (
                <span
                  className={`text-[10px] w-4 h-4 rounded-full flex items-center justify-center font-bold ${
                    isSelected
                      ? 'bg-white text-teal-700'
                      : 'bg-slate-300 dark:bg-slate-600 text-slate-700 dark:text-slate-200'
                  }`}
                  title={`${count} readings recorded`}
                >
                  {count > 99 ? '99+' : count}
                </span>
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}

'use client'

import React from 'react'
import Link from 'next/link'
import { Plus, FileText, Activity } from 'lucide-react'
import { MetricType } from '@/trends/types'

interface EmptyTrendsStateProps {
  metric: MetricType
  onAddClick: () => void
}

export function EmptyTrendsState({ metric, onAddClick }: EmptyTrendsStateProps) {
  const metricLabels: Record<string, string> = {
    bp: 'blood pressure',
    glucose: 'blood glucose',
    weight: 'body weight',
    temperature: 'body temperature',
    hba1c: 'HbA1c',
    haemoglobin: 'haemoglobin',
  }

  const name = metricLabels[metric] || 'health biomarker'

  return (
    <div className="w-full bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/90 dark:border-slate-800 p-8 sm:p-12 text-center shadow-xs flex flex-col items-center justify-center max-w-2xl mx-auto my-6">
      {/* Visual Vector Illustration */}
      <div className="w-20 h-20 rounded-3xl bg-teal-50 dark:bg-teal-950/50 border border-teal-100 dark:border-teal-900/40 text-teal-700 dark:text-teal-400 flex items-center justify-center mb-5 shadow-xs">
        <Activity className="w-10 h-10 animate-pulse" />
      </div>

      <h3 className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white tracking-tight">
        No readings logged for {name}
      </h3>

      <p className="mt-2 text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-md leading-relaxed">
        Start tracking your {name} over time to monitor longitudinal trends, review recommended target
        ranges, and generate calm summaries for your doctor.
      </p>

      {/* Action Buttons */}
      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={onAddClick}
          className="px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-bold text-xs sm:text-sm transition-transform active:scale-95 cursor-pointer flex items-center gap-2 shadow-sm"
        >
          <Plus className="w-4 h-4" />
          <span>Add your first reading</span>
        </button>

        <Link
          href="/reports"
          className="px-5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-semibold text-xs sm:text-sm transition-colors flex items-center gap-2"
        >
          <FileText className="w-4 h-4 text-purple-600 dark:text-purple-400" />
          <span>Import from lab reports</span>
        </Link>
      </div>
    </div>
  )
}

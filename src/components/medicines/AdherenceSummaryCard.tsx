'use client'

import React from 'react'
import { CheckCircle2, ShieldCheck } from 'lucide-react'
import { AdherenceSummary } from '@/lib/medicines'

interface AdherenceSummaryCardProps {
  adherence: AdherenceSummary
  totalMedicines: number
}

export function AdherenceSummaryCard({ adherence, totalMedicines }: AdherenceSummaryCardProps) {
  return (
    <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-5">
      <div className="flex items-center gap-4">
        <div className="w-12 h-12 rounded-2xl bg-teal-50 border border-teal-100 text-teal-700 flex items-center justify-center shrink-0">
          <CheckCircle2 className="w-6 h-6" />
        </div>
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-base font-semibold text-slate-900">7-Day Adherence: {adherence.percentage}%</h3>
            <span
              className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                adherence.percentage >= 80
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  : adherence.percentage >= 50
                  ? 'bg-amber-50 text-amber-700 border border-amber-200'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              {adherence.taken} taken • {adherence.skipped} skipped
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Computed from recorded dose confirmation events over the past 7 days.
          </p>
        </div>
      </div>

      {/* 7-Day Dot Timeline */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 lg:pb-0">
        {adherence.history7Days.map((day) => {
          const hasEvents = day.taken > 0 || day.skipped > 0
          const isFull = hasEvents && day.skipped === 0
          return (
            <div
              key={day.date}
              className="flex flex-col items-center gap-1 min-w-[36px] bg-slate-50 px-2 py-1.5 rounded-xl border border-slate-100"
              title={`${day.date}: ${day.taken} taken, ${day.skipped} skipped`}
            >
              <span className="text-[10px] font-semibold text-slate-500 uppercase">{day.dayName}</span>
              <div
                className={`w-3 h-3 rounded-full ${
                  isFull
                    ? 'bg-emerald-500'
                    : day.taken > 0
                    ? 'bg-teal-400'
                    : day.skipped > 0
                    ? 'bg-amber-400'
                    : 'bg-slate-200'
                }`}
              />
            </div>
          )
        })}

        <div className="ml-2 pl-3 border-l border-slate-200 flex items-center gap-2">
          <div className="flex flex-col text-right">
            <span className="text-xs font-semibold text-slate-900">{totalMedicines} Prescriptions</span>
            <span className="text-[11px] text-slate-500 flex items-center justify-end gap-1">
              <ShieldCheck className="w-3 h-3 text-teal-600" />
              Verified List
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}

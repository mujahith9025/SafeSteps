'use client'

import React, { useState } from 'react'
import Link from 'next/link'
import { AlertTriangle, ArrowRight, X } from 'lucide-react'
import { CheckInteractionsResult } from '@/medications/types'

interface InteractionAlertBannerProps {
  result: CheckInteractionsResult | null
}

export function InteractionAlertBanner({ result }: InteractionAlertBannerProps) {
  const [dismissed, setDismissed] = useState(false)

  if (dismissed || !result) return null

  const totalFindings =
    result.interactions.length +
    result.duplicate_therapy.length +
    result.allergy_conflicts.length +
    result.condition_cautions.length

  if (totalFindings === 0) return null

  const isCritical = result.has_critical_findings
  const topExplanation =
    result.allergy_conflicts[0]?.explanation ||
    result.interactions[0]?.explanation ||
    result.duplicate_therapy[0]?.detail ||
    result.condition_cautions[0]?.caution

  return (
    <div
      className={`relative overflow-hidden rounded-2xl p-4 sm:p-6 shadow-sm border transition-all duration-300 flex flex-col md:flex-row md:items-center justify-between gap-4 ${
        isCritical
          ? 'bg-gradient-to-r from-red-500/15 via-red-500/10 to-transparent bg-white border-red-200'
          : 'bg-gradient-to-r from-amber-500/15 via-amber-500/10 to-transparent bg-white border-amber-200'
      }`}
    >
      <div className="flex items-start md:items-center gap-4 min-w-0">
        <div
          className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 ${
            isCritical ? 'bg-red-100 text-red-900' : 'bg-amber-100 text-amber-900'
          }`}
        >
          <AlertTriangle className="w-6 h-6" />
        </div>
        <div className="flex flex-col min-w-0">
          <div className="flex items-center gap-2">
            <span
              className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold uppercase tracking-wider ${
                isCritical ? 'bg-red-200 text-red-950' : 'bg-amber-200 text-amber-950'
              }`}
            >
              {isCritical ? 'Important Warning' : 'Notice'}
            </span>
            <h2 className="text-base sm:text-lg font-semibold text-slate-900">
              We found {totalFindings} possible interaction{totalFindings > 1 ? 's' : ''}. Review it.
            </h2>
          </div>
          {topExplanation && (
            <p className="text-sm text-slate-600 mt-1 line-clamp-2 leading-relaxed">
              {topExplanation}
            </p>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0 self-end md:self-center">
        <Link
          href="/medicines/interactions"
          className={`h-11 px-4 rounded-xl font-medium text-sm flex items-center gap-1.5 transition-colors shadow-sm focus:outline-none focus:ring-2 ${
            isCritical
              ? 'bg-red-800 text-white hover:bg-red-900 focus:ring-red-400'
              : 'bg-amber-900 text-amber-50 hover:bg-amber-950 focus:ring-amber-500'
          }`}
        >
          <span>View interaction details</span>
          <ArrowRight className="w-4 h-4" />
        </Link>
        <button
          type="button"
          aria-label="Dismiss banner"
          onClick={() => setDismissed(true)}
          className="w-11 h-11 flex items-center justify-center rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 transition-colors"
          title="Dismiss notification"
        >
          <X className="w-5 h-5" />
        </button>
      </div>
    </div>
  )
}

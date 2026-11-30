'use client'

import React from 'react'
import { Sparkles, MessageCircleQuestion, ShieldCheck, RefreshCw } from 'lucide-react'
import { TrendsAgentResult } from '@/agents/trends'

interface TrendsAISummaryCardProps {
  summary: TrendsAgentResult | null
  isLoading?: boolean
  onRefresh?: () => void
  readingCount: number
}

export function TrendsAISummaryCard({
  summary,
  isLoading = false,
  onRefresh,
  readingCount,
}: TrendsAISummaryCardProps) {
  if (readingCount === 0) {
    return null
  }

  return (
    <div className="rounded-2xl bg-gradient-to-br from-teal-50/80 via-emerald-50/40 to-white dark:from-slate-900 dark:via-teal-950/20 dark:to-slate-900 border border-teal-200/80 dark:border-teal-900/40 p-5 shadow-xs">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-teal-100 dark:border-teal-900/50">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-teal-600/10 dark:bg-teal-500/20 text-teal-700 dark:text-teal-400 flex items-center justify-center">
            <Sparkles className="w-4 h-4" />
          </div>
          <div>
            <h4 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              Clinical Educational Summary
              <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-teal-100 dark:bg-teal-900/60 text-teal-800 dark:text-teal-300">
                Handled by: Trends
              </span>
            </h4>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Plain-language overview synthesized from computed measurements
            </p>
          </div>
        </div>

        {onRefresh && (
          <button
            type="button"
            onClick={onRefresh}
            disabled={isLoading}
            className="flex items-center gap-1.5 text-xs font-medium text-teal-700 dark:text-teal-400 hover:text-teal-800 dark:hover:text-teal-300 p-1.5 rounded-lg hover:bg-teal-100/50 dark:hover:bg-teal-900/40 transition-colors cursor-pointer disabled:opacity-50"
            title="Refresh clinical summary"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Re-analyze</span>
          </button>
        )}
      </div>

      {/* Content */}
      <div className="mt-4 space-y-4">
        {isLoading ? (
          <div className="space-y-2.5 py-4 animate-pulse">
            <div className="h-4 bg-teal-200/50 dark:bg-teal-900/40 rounded-md w-11/12" />
            <div className="h-4 bg-teal-200/40 dark:bg-teal-900/30 rounded-md w-full" />
            <div className="h-4 bg-teal-200/30 dark:bg-teal-900/20 rounded-md w-4/5" />
          </div>
        ) : summary ? (
          <>
            {/* 3 Plain sentences */}
            <div className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed font-normal">
              {summary.summary}
            </div>

            {/* Doctor talking points */}
            {summary.doctorTalkingPoints && summary.doctorTalkingPoints.length > 0 && (
              <div className="p-3.5 rounded-xl bg-white/80 dark:bg-slate-800/60 border border-teal-100/80 dark:border-teal-900/30">
                <div className="flex items-center gap-2 text-xs font-bold text-teal-800 dark:text-teal-300 mb-2">
                  <MessageCircleQuestion className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                  <span>Things to discuss with your doctor:</span>
                </div>
                <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
                  {summary.doctorTalkingPoints.map((point, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <span className="text-teal-600 font-bold">•</span>
                      <span>{point}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </>
        ) : (
          <div className="text-sm text-slate-500 italic py-2">
            Click &ldquo;Re-analyze&rdquo; to generate an educational summary of these readings.
          </div>
        )}

        {/* Caldicott Privacy Note */}
        <div className="pt-2 flex items-center justify-between text-[11px] text-slate-400 dark:text-slate-500 border-t border-slate-200/60 dark:border-slate-800/60">
          <div className="flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-teal-600 dark:text-teal-500" />
            <span>Caldicott Protected: User personal notes are never shared with AI models.</span>
          </div>
          <span className="hidden sm:inline">Non-diagnostic educational reference only</span>
        </div>
      </div>
    </div>
  )
}

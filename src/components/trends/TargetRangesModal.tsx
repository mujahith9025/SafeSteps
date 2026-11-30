'use client'

import React, { useState } from 'react'
import { X, Target, RotateCcw, ShieldCheck, Check } from 'lucide-react'
import { MetricType, TargetRange } from '@/trends/types'
import { DEFAULT_ADULT_TARGET_RANGES } from '@/trends/ranges'
import { useModalA11y } from '@/hooks/useModalA11y'

interface TargetRangesModalProps {
  isOpen: boolean
  onClose: () => void
  metric: MetricType
  currentTargetRange: TargetRange
  onSaveRange: (metric: MetricType, range: TargetRange) => void
}

export function TargetRangesModal({
  isOpen,
  onClose,
  metric,
  currentTargetRange,
  onSaveRange,
}: TargetRangesModalProps) {
  const [minPrimary, setMinPrimary] = useState(currentTargetRange.minPrimary)
  const [maxPrimary, setMaxPrimary] = useState(currentTargetRange.maxPrimary)
  const [minSecondary, setMinSecondary] = useState(currentTargetRange.minSecondary ?? 60)
  const [maxSecondary, setMaxSecondary] = useState(currentTargetRange.maxSecondary ?? 80)
  const [label, setLabel] = useState(currentTargetRange.label || 'My Target Range')

  if (!isOpen) return null

  const defaultRange = DEFAULT_ADULT_TARGET_RANGES[metric]

  const modalRef = useModalA11y<HTMLDivElement>({
    isOpen,
    onClose,
  })

  const handleReset = () => {
    setMinPrimary(defaultRange.minPrimary)
    setMaxPrimary(defaultRange.maxPrimary)
    if (defaultRange.minSecondary !== undefined) setMinSecondary(defaultRange.minSecondary)
    if (defaultRange.maxSecondary !== undefined) setMaxSecondary(defaultRange.maxSecondary)
    setLabel(defaultRange.label)
  }

  const handleSave = () => {
    onSaveRange(metric, {
      metric,
      minPrimary: Number(minPrimary),
      maxPrimary: Number(maxPrimary),
      minSecondary: metric === 'bp' ? Number(minSecondary) : undefined,
      maxSecondary: metric === 'bp' ? Number(maxSecondary) : undefined,
      unit: currentTargetRange.unit,
      label: label.trim() || 'Custom Target',
      isCustom: true,
    })
    onClose()
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-fadeIn" role="presentation">
      <div
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="target-range-title"
        className="w-full max-w-md bg-white dark:bg-slate-900 rounded-3xl p-6 shadow-2xl border border-slate-200 dark:border-slate-800 space-y-5 focus:outline-none"
      >
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-400 flex items-center justify-center">
              <Target className="w-4 h-4" aria-hidden="true" />
            </div>
            <div>
              <h3 id="target-range-title" className="text-base font-bold text-slate-900 dark:text-white">
                Customize Target Range
              </h3>
              <p className="text-xs text-slate-500">
                Adjust the benchmark boundaries for your charts
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="w-11 h-11 min-h-[44px] min-w-[44px] flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 rounded-xl transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Clinical Advisory Banner */}
        <div className="p-3 rounded-xl bg-teal-50/70 dark:bg-teal-950/30 border border-teal-200/60 dark:border-teal-900/40 text-xs text-teal-900 dark:text-teal-200 flex items-start gap-2">
          <ShieldCheck className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
          <p>
            Personal targets prescribed by your doctor or healthcare specialist should always take
            precedence over general educational benchmarks.
          </p>
        </div>

        {/* Form Inputs */}
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Target Label
            </label>
            <input
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
            />
          </div>

          {metric === 'bp' ? (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Min Systolic (mmHg)
                  </label>
                  <input
                    type="number"
                    value={minPrimary}
                    onChange={(e) => setMinPrimary(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Max Systolic (mmHg)
                  </label>
                  <input
                    type="number"
                    value={maxPrimary}
                    onChange={(e) => setMaxPrimary(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Min Diastolic (mmHg)
                  </label>
                  <input
                    type="number"
                    value={minSecondary}
                    onChange={(e) => setMinSecondary(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Max Diastolic (mmHg)
                  </label>
                  <input
                    type="number"
                    value={maxSecondary}
                    onChange={(e) => setMaxSecondary(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm"
                  />
                </div>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Min Target ({currentTargetRange.unit})
                </label>
                <input
                  type="number"
                  step="any"
                  value={minPrimary}
                  onChange={(e) => setMinPrimary(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Max Target ({currentTargetRange.unit})
                </label>
                <input
                  type="number"
                  step="any"
                  value={maxPrimary}
                  onChange={(e) => setMaxPrimary(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm"
                />
              </div>
            </div>
          )}
        </div>

        {/* Modal Actions */}
        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <button
            type="button"
            onClick={handleReset}
            className="flex items-center gap-1.5 text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset to Default</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold transition-colors flex items-center gap-1.5"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Apply Target</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

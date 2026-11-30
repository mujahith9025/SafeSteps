'use client'

import React, { useState } from 'react'
import Link from 'next/link'
import {
  Plus,
  AlertCircle,
  AlertTriangle,
  Clock,
  FilePenLine,
  ShieldCheck,
  X,
  ExternalLink,
} from 'lucide-react'
import { MetricType, TargetRange } from '@/trends/types'
import { PLAUSIBILITY_BOUNDS, validatePlausibility } from '@/trends/validation'
import { checkEmergencyEscalation, EMERGENCY_BANNER_TEXT } from '@/trends/ranges'

interface AddReadingPanelProps {
  metric: MetricType
  targetRange: TargetRange
  onReadingAdded: () => Promise<void>
}

export function AddReadingPanel({
  metric,
  targetRange,
  onReadingAdded,
}: AddReadingPanelProps) {
  const [isOpenMobile, setIsOpenMobile] = useState(false)
  const [valuePrimary, setValuePrimary] = useState<string>('')
  const [valueSecondary, setValueSecondary] = useState<string>('')
  const [unit, setUnit] = useState<string>(targetRange.unit)
  const [measuredAt, setMeasuredAt] = useState<string>(() => {
    const now = new Date()
    now.setMinutes(now.getMinutes() - now.getTimezoneOffset())
    return now.toISOString().slice(0, 16)
  })
  const [notes, setNotes] = useState<string>('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [clientError, setClientError] = useState<string | null>(null)
  const [serverError, setServerError] = useState<string | null>(null)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)

  const bounds = PLAUSIBILITY_BOUNDS[metric]

  // Live Emergency Escalation Check
  const numPrimary = parseFloat(valuePrimary)
  const numSecondary = parseFloat(valueSecondary)
  const escalation = !isNaN(numPrimary)
    ? checkEmergencyEscalation(
        metric,
        numPrimary,
        !isNaN(numSecondary) ? numSecondary : null,
        unit
      )
    : { isCritical: false, bannerText: EMERGENCY_BANNER_TEXT, emergencyUrl: '/emergency' }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setClientError(null)
    setServerError(null)
    setSuccessMessage(null)

    if (isNaN(numPrimary)) {
      setClientError(`Please enter a valid numeric value for ${bounds.primaryLabel}.`)
      return
    }

    if (metric === 'bp' && isNaN(numSecondary)) {
      setClientError('Please enter diastolic blood pressure.')
      return
    }

    // Physiological plausibility check
    const plausibility = validatePlausibility(
      metric,
      numPrimary,
      metric === 'bp' ? numSecondary : null,
      unit
    )
    if (!plausibility.valid && plausibility.error) {
      setClientError(plausibility.error)
      return
    }

    if (notes.length > 200) {
      setClientError('Notes must be at most 200 characters.')
      return
    }

    setIsSubmitting(true)

    try {
      const payload = {
        metric,
        value_primary: numPrimary,
        value_secondary: metric === 'bp' ? numSecondary : null,
        unit,
        measured_at: new Date(measuredAt).toISOString(),
        source: 'manual',
        notes: notes.trim() || null,
      }

      const res = await fetch('/api/trends', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })

      const data = await res.json()

      if (!res.ok) {
        throw new Error(data.error || 'Failed to record health reading.')
      }

      setSuccessMessage('Measurement recorded successfully!')
      setValuePrimary('')
      setValueSecondary('')
      setNotes('')
      await onReadingAdded()
      setIsOpenMobile(false)
    } catch (err: any) {
      setServerError(err.message || 'An error occurred while saving.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const formContent = (
    <form onSubmit={handleSubmit} className="space-y-4">
      {/* Metric Title & Target Reminder */}
      <div className="flex items-center justify-between pb-2 border-b border-slate-200/80 dark:border-slate-800">
        <div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
            <Plus className="w-4 h-4 text-teal-600" />
            <span>Log {bounds.primaryLabel}</span>
          </h3>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            Target: {targetRange.minPrimary} - {targetRange.maxPrimary}{' '}
            {targetRange.minSecondary !== undefined && `/${targetRange.minSecondary} - ${targetRange.maxSecondary}`}{' '}
            {targetRange.unit}
          </span>
        </div>
      </div>

      {/* Emergency Escalation Banner (Triggers on critical thresholds) */}
      {escalation.isCritical && (
        <div
          role="alert"
          className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-300 dark:border-rose-800 text-rose-900 dark:text-rose-200 text-xs flex items-start gap-2.5 animate-fadeIn"
        >
          <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-semibold">{escalation.bannerText}</p>
            <Link
              href={escalation.emergencyUrl}
              className="inline-flex items-center gap-1 font-bold text-rose-700 dark:text-rose-300 underline hover:text-rose-800"
            >
              <span>Open Emergency Help</span>
              <ExternalLink className="w-3 h-3" />
            </Link>
          </div>
        </div>
      )}

      {/* Errors and Alerts */}
      {clientError && (
        <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 text-rose-800 dark:text-rose-300 text-xs flex items-center gap-2">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>{clientError}</span>
        </div>
      )}

      {serverError && (
        <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 text-rose-800 dark:text-rose-300 text-xs flex items-center gap-2">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>{serverError}</span>
        </div>
      )}

      {successMessage && (
        <div className="p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 text-emerald-800 dark:text-emerald-300 text-xs font-medium">
          {successMessage}
        </div>
      )}

      {/* Inputs */}
      {metric === 'bp' ? (
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Systolic (mmHg)
            </label>
            <input
              type="number"
              value={valuePrimary}
              onChange={(e) => setValuePrimary(e.target.value)}
              placeholder="e.g. 120"
              min={bounds.minPrimary}
              max={bounds.maxPrimary}
              required
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Diastolic (mmHg)
            </label>
            <input
              type="number"
              value={valueSecondary}
              onChange={(e) => setValueSecondary(e.target.value)}
              placeholder="e.g. 80"
              min={bounds.minSecondary}
              max={bounds.maxSecondary}
              required
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
            />
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-3 gap-3">
          <div className="col-span-2">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              {bounds.primaryLabel}
            </label>
            <input
              type="number"
              step={metric === 'hba1c' || metric === 'temperature' ? '0.1' : '1'}
              value={valuePrimary}
              onChange={(e) => setValuePrimary(e.target.value)}
              placeholder={`e.g. ${targetRange.minPrimary}`}
              required
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Unit
            </label>
            {bounds.supportedUnits.length > 1 ? (
              <select
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
              >
                {bounds.supportedUnits.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            ) : (
              <div className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800/60 text-slate-500 text-sm font-mono">
                {unit}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Date & Time Picker */}
      <div>
        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1 flex items-center gap-1">
          <Clock className="w-3 h-3 text-slate-400" />
          <span>Measurement Time</span>
        </label>
        <input
          type="datetime-local"
          value={measuredAt}
          onChange={(e) => setMeasuredAt(e.target.value)}
          required
          className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
        />
      </div>

      {/* Notes (Max 200 characters, Caldicott protected) */}
      <div>
        <div className="flex items-center justify-between mb-1">
          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1">
            <FilePenLine className="w-3 h-3 text-slate-400" />
            <span>Personal Note (Optional)</span>
          </label>
          <span className="text-[10px] text-slate-400 font-mono">{notes.length}/200</span>
        </div>
        <textarea
          rows={2}
          maxLength={200}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="e.g., Measured before breakfast, rested 5 mins."
          className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-xs focus:outline-none focus:ring-2 focus:ring-teal-600 resize-none"
        />
        <div className="mt-1 flex items-center gap-1 text-[10px] text-slate-400">
          <ShieldCheck className="w-3 h-3 text-teal-600" />
          <span>Private to you: never sent to AI or outside systems.</span>
        </div>
      </div>

      {/* Submit Button */}
      <button
        type="submit"
        disabled={isSubmitting}
        className="w-full py-2.5 px-4 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-semibold text-sm transition-colors cursor-pointer flex items-center justify-center gap-2 shadow-xs disabled:opacity-50"
      >
        <Plus className="w-4 h-4" />
        <span>{isSubmitting ? 'Saving measurement...' : 'Save Reading'}</span>
      </button>
    </form>
  )

  return (
    <>
      {/* Desktop Card (Docked / Side panel) */}
      <div className="hidden lg:block bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xs">
        {formContent}
      </div>

      {/* Mobile Floating Action Button */}
      <div className="lg:hidden fixed bottom-6 right-6 z-40">
        <button
          type="button"
          onClick={() => setIsOpenMobile(true)}
          className="flex items-center gap-2 px-4 py-3 rounded-full bg-teal-700 text-white font-bold text-sm shadow-lg hover:bg-teal-800 transition-transform active:scale-95 cursor-pointer"
        >
          <Plus className="w-5 h-5" />
          <span>Add Reading</span>
        </button>
      </div>

      {/* Mobile Bottom Sheet Drawer */}
      {isOpenMobile && (
        <div className="lg:hidden fixed inset-0 z-50 flex flex-col justify-end">
          {/* Backdrop */}
          <div
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs transition-opacity"
            onClick={() => setIsOpenMobile(false)}
          />

          {/* Drawer Sheet */}
          <div className="relative w-full bg-white dark:bg-slate-900 rounded-t-3xl p-6 shadow-2xl border-t border-slate-200 dark:border-slate-800 max-h-[90vh] overflow-y-auto animate-slideUp">
            <div className="w-12 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mb-4" />
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                Log New Health Reading
              </span>
              <button
                type="button"
                onClick={() => setIsOpenMobile(false)}
                className="p-1 rounded-full text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {formContent}
          </div>
        </div>
      )}
    </>
  )
}

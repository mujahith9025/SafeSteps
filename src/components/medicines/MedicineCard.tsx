'use client'

import React, { useState, useMemo } from 'react'
import Link from 'next/link'
import {
  Pill,
  Clock,
  MoreVertical,
  Edit2,
  PauseCircle,
  PlayCircle,
  Trash2,
  Bell,
  BellOff,
  Calendar,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react'
import { UserMedicineRecord } from '@/medications/validation'

interface MedicineCardProps {
  medicine: UserMedicineRecord
  hasInteraction?: boolean
  onTogglePause?: (id: string, paused: boolean) => Promise<void>
  onDelete?: (id: string) => Promise<void>
}

export function MedicineCard({
  medicine,
  hasInteraction = false,
  onTogglePause,
  onDelete,
}: MedicineCardProps) {
  const [menuOpen, setMenuOpen] = useState(false)
  const [isUpdating, setIsUpdating] = useState(false)

  const [mountTime] = useState(() => Date.now())

  // Compute finite course progress if both start and end dates exist
  const courseProgress = useMemo(() => {
    if (!medicine.start_date || !medicine.end_date) return null
    const start = new Date(medicine.start_date).getTime()
    const end = new Date(medicine.end_date).getTime()

    if (end > start) {
      const totalDays = Math.max(1, Math.ceil((end - start) / (1000 * 60 * 60 * 24)))
      const currentDay = Math.min(
        totalDays,
        Math.max(1, Math.ceil((mountTime - start) / (1000 * 60 * 60 * 24)))
      )
      const percent = Math.min(100, Math.round((currentDay / totalDays) * 100))
      return { currentDay, totalDays, percent }
    }
    return null
  }, [medicine.start_date, medicine.end_date, mountTime])

  const handlePause = async () => {
    if (!onTogglePause) return
    setIsUpdating(true)
    setMenuOpen(false)
    try {
      await onTogglePause(medicine.id, !medicine.paused)
    } finally {
      setIsUpdating(false)
    }
  }

  const handleDelete = async () => {
    if (!onDelete) return
    if (!window.confirm(`Are you sure you want to remove ${medicine.name}?`)) return
    setIsUpdating(true)
    setMenuOpen(false)
    try {
      await onDelete(medicine.id)
    } finally {
      setIsUpdating(false)
    }
  }

  return (
    <div
      className={`relative flex flex-col justify-between bg-white rounded-2xl p-5 sm:p-6 border shadow-sm hover:shadow-md transition-shadow ${
        medicine.paused ? 'opacity-85 border-slate-200/80 bg-slate-50/60' : 'border-slate-200/90'
      }`}
    >
      <div className="flex flex-col gap-4">
        {/* Card Top Bar: Icon, Title & 3-dot Menu */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3.5 min-w-0">
            <div
              className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 border ${
                medicine.paused
                  ? 'bg-slate-100 text-slate-500 border-slate-200'
                  : hasInteraction
                  ? 'bg-amber-50 text-amber-800 border-amber-200'
                  : 'bg-teal-50 text-teal-700 border-teal-100'
              }`}
            >
              <Pill className="w-6 h-6" />
            </div>

            <div className="flex flex-col min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-semibold text-slate-900 text-base sm:text-lg truncate">
                  {medicine.name}
                </h3>
                {medicine.paused ? (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-700 border border-slate-200">
                    <PauseCircle className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                    Paused
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                    Active
                  </span>
                )}

                {hasInteraction && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-900 border border-amber-200">
                    <AlertCircle className="w-3.5 h-3.5 text-amber-700" aria-hidden="true" />
                    Possible interaction
                  </span>
                )}
              </div>

              {medicine.generic_name && (
                <p className="text-xs text-slate-500 mt-0.5 truncate">
                  {medicine.generic_name}
                  {medicine.dose_text ? ` • ${medicine.dose_text}` : ''}
                </p>
              )}
            </div>
          </div>

          {/* Options Dropdown Menu */}
          <div className="relative">
            <button
              type="button"
              aria-label={`Options for ${medicine.name}`}
              onClick={() => setMenuOpen(!menuOpen)}
              className="w-11 h-11 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-slate-100 text-slate-500 hover:text-slate-800 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 cursor-pointer"
            >
              <MoreVertical className="w-5 h-5" aria-hidden="true" />
            </button>

            {menuOpen && (
              <>
                <div
                  className="fixed inset-0 z-10"
                  onClick={() => setMenuOpen(false)}
                />
                <div className="absolute right-0 top-10 w-44 bg-white rounded-xl shadow-xl border border-slate-200 p-1.5 z-20 flex flex-col gap-0.5">
                  <Link
                    href={`/medicines/${medicine.id}`}
                    className="flex items-center gap-2 px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 rounded-lg transition-colors"
                  >
                    <Edit2 className="w-3.5 h-3.5 text-slate-500" />
                    <span>Edit details</span>
                  </Link>

                  <button
                    type="button"
                    onClick={handlePause}
                    disabled={isUpdating}
                    className="flex items-center gap-2 px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 rounded-lg transition-colors w-full"
                  >
                    {medicine.paused ? (
                      <>
                        <PlayCircle className="w-3.5 h-3.5 text-teal-600" />
                        <span>Resume medicine</span>
                      </>
                    ) : (
                      <>
                        <PauseCircle className="w-3.5 h-3.5 text-amber-600" />
                        <span>Pause reminders</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={handleDelete}
                    disabled={isUpdating}
                    className="flex items-center gap-2 px-3 py-2 text-left text-xs font-medium text-red-600 hover:bg-red-50 rounded-lg transition-colors w-full"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete medicine</span>
                  </button>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Purpose / Indications */}
        {medicine.purpose && (
          <div className="bg-slate-50/80 rounded-xl p-3.5 border border-slate-100">
            <span className="text-[11px] font-semibold uppercase text-teal-700 tracking-wider block mb-1">
              Indications & Action
            </span>
            <p className="text-sm text-slate-700 leading-relaxed">{medicine.purpose}</p>
          </div>
        )}

        {/* Schedule Chips */}
        <div className="flex flex-col gap-1.5">
          <span className="text-[11px] font-semibold uppercase text-slate-400 tracking-wider">
            Schedule protocol
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            {medicine.schedule.times && medicine.schedule.times.length > 0 ? (
              medicine.schedule.times.map((t) => (
                <span
                  key={t}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-teal-50 text-teal-900 border border-teal-100 text-xs font-medium"
                >
                  <Clock className="w-3.5 h-3.5 text-teal-600" />
                  {t}
                </span>
              ))
            ) : (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-slate-100 text-slate-700 text-xs font-medium">
                <Clock className="w-3.5 h-3.5 text-slate-500" />
                As needed (PRN)
              </span>
            )}
          </div>
        </div>

        {/* Finite Course Progress Bar if applicable */}
        {courseProgress && (
          <div className="bg-slate-50 p-3 rounded-xl border border-slate-100 flex flex-col gap-1.5">
            <div className="flex items-center justify-between text-xs font-medium">
              <span className="text-teal-700 flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5" />
                Course day {courseProgress.currentDay} of {courseProgress.totalDays}
              </span>
              <span className="text-slate-500 font-mono">{courseProgress.percent}%</span>
            </div>
            <div className="w-full bg-slate-200 h-2 rounded-full overflow-hidden">
              <div
                className="bg-teal-600 h-full rounded-full transition-all"
                style={{ width: `${courseProgress.percent}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Footer / Reminders Status */}
      <div className="flex items-center justify-between pt-4 mt-4 border-t border-slate-100">
        <div className="flex items-center gap-2">
          {medicine.reminders_enabled && !medicine.paused ? (
            <>
              <Bell className="w-4 h-4 text-teal-600" />
              <span className="text-xs font-medium text-slate-700">Reminders active</span>
            </>
          ) : (
            <>
              <BellOff className="w-4 h-4 text-slate-400" />
              <span className="text-xs font-medium text-slate-400">Reminders off</span>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={handlePause}
          disabled={isUpdating}
          className={`text-xs font-medium px-2.5 py-1 rounded-lg transition-colors ${
            medicine.paused
              ? 'text-teal-700 hover:bg-teal-50'
              : 'text-slate-500 hover:bg-slate-100'
          }`}
        >
          {medicine.paused ? 'Resume' : 'Pause'}
        </button>
      </div>
    </div>
  )
}

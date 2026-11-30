'use client'

import React, { useState } from 'react'
import Link from 'next/link'
import {
  Trash2,
  FileText,
  User,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
} from 'lucide-react'
import { HealthReading } from '@/trends/types'

interface ReadingsTableProps {
  readings: HealthReading[]
  onDelete: (id: string) => Promise<void>
  isDeletingId?: string | null
}

export function ReadingsTable({
  readings,
  onDelete,
  isDeletingId,
}: ReadingsTableProps) {
  const [expandedNoteId, setExpandedNoteId] = useState<string | null>(null)
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)

  // Sort descending by date
  const sorted = [...readings].sort(
    (a, b) => new Date(b.measured_at).getTime() - new Date(a.measured_at).getTime()
  )

  const toggleNote = (id: string) => {
    setExpandedNoteId(expandedNoteId === id ? null : id)
  }

  if (sorted.length === 0) {
    return (
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 p-8 text-center text-slate-400">
        <p className="text-sm font-medium">No readings recorded yet.</p>
        <p className="text-xs text-slate-500 mt-1">Use the panel above to log your first measurement.</p>
      </div>
    )
  }

  return (
    <div className="w-full bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xs overflow-hidden">
      <div className="px-5 py-4 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between">
        <h3 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider">
          Readings Log ({sorted.length})
        </h3>
        <span className="text-xs text-slate-500 dark:text-slate-400">
          Showing latest to oldest
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200/80 dark:border-slate-800 text-slate-500 dark:text-slate-400 uppercase tracking-wider font-semibold">
              <th className="py-3 px-4">Date & Time</th>
              <th className="py-3 px-4">Measurement</th>
              <th className="py-3 px-4">Status</th>
              <th className="py-3 px-4">Source</th>
              <th className="py-3 px-4">Notes</th>
              <th className="py-3 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-slate-700 dark:text-slate-300">
            {sorted.map((r) => {
              const dt = new Date(r.measured_at)
              const dateStr = dt.toLocaleDateString('en-GB', {
                day: 'numeric',
                month: 'short',
                year: 'numeric',
              })
              const timeStr = dt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })

              const isBp = r.metric === 'bp'
              const valDisplay =
                isBp && r.value_secondary
                  ? `${r.value_primary}/${r.value_secondary}`
                  : `${r.value_primary}`

              const isConfirming = confirmDeleteId === r.id
              const isDeleting = isDeletingId === r.id

              return (
                <React.Fragment key={r.id}>
                  <tr className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors">
                    {/* Timestamp */}
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="font-semibold text-slate-900 dark:text-white">{dateStr}</div>
                      <div className="text-[11px] text-slate-400">{timeStr}</div>
                    </td>

                    {/* Measurement */}
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span className="text-sm font-extrabold text-slate-900 dark:text-white mr-1">
                        {valDisplay}
                      </span>
                      <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                        {r.unit}
                      </span>
                    </td>

                    {/* Status */}
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold ${
                          r.status === 'normal'
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : r.status === 'needs_attention'
                              ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 font-bold'
                              : 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                        }`}
                      >
                        {r.status === 'normal' ? (
                          <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                        ) : (
                          <AlertTriangle className="w-3 h-3" />
                        )}
                        {(r.status || 'normal').replace('_', ' ')}
                      </span>
                    </td>

                    {/* Source */}
                    <td className="py-3 px-4 whitespace-nowrap">
                      {r.source === 'report' ? (
                        r.report_id ? (
                          <Link
                            href={`/reports/${r.report_id}`}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-purple-50 dark:bg-purple-950/50 text-purple-700 dark:text-purple-300 hover:underline"
                            title="View source laboratory report"
                          >
                            <FileText className="w-3 h-3" />
                            <span>Lab Report</span>
                          </Link>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-purple-50 dark:bg-purple-950/50 text-purple-700 dark:text-purple-300">
                            <FileText className="w-3 h-3" />
                            <span>Lab Report</span>
                          </span>
                        )
                      ) : (
                        <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400">
                          <User className="w-3 h-3" />
                          <span>Manual</span>
                        </span>
                      )}
                    </td>

                    {/* Notes */}
                    <td className="py-3 px-4 max-w-xs truncate">
                      {r.notes ? (
                        <button
                          type="button"
                          onClick={() => toggleNote(r.id)}
                          className="flex items-center gap-1 text-slate-600 dark:text-slate-300 hover:text-teal-700 dark:hover:text-teal-400 transition-colors text-left"
                        >
                          <span className="truncate max-w-[180px]">{r.notes}</span>
                          {expandedNoteId === r.id ? (
                            <ChevronUp className="w-3 h-3 shrink-0" />
                          ) : (
                            <ChevronDown className="w-3 h-3 shrink-0" />
                          )}
                        </button>
                      ) : (
                        <span className="text-slate-400 dark:text-slate-600">—</span>
                      )}
                    </td>

                    {/* Actions */}
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      {isConfirming ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              onDelete(r.id)
                              setConfirmDeleteId(null)
                            }}
                            disabled={isDeleting}
                            className="px-2 py-1 rounded bg-rose-600 text-white font-semibold hover:bg-rose-700 transition-colors text-[11px]"
                          >
                            {isDeleting ? 'Deleting...' : 'Confirm'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2 py-1 rounded bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-300 text-[11px]"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(r.id)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                          title="Delete this reading"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </td>
                  </tr>

                  {/* Expanded Note Row */}
                  {expandedNoteId === r.id && r.notes && (
                    <tr className="bg-slate-50/50 dark:bg-slate-800/30">
                      <td colSpan={6} className="px-4 py-2 text-xs text-slate-600 dark:text-slate-300">
                        <div className="p-2.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 text-slate-700 dark:text-slate-200 italic">
                          &ldquo;{r.notes}&rdquo;
                        </div>
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}

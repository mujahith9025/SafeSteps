'use client'

import React from 'react'
import Link from 'next/link'
import { Pill, Plus, ArrowRight } from 'lucide-react'

export function EmptyMedicinesState() {
  return (
    <div className="bg-white rounded-2xl p-6 sm:p-8 border border-slate-200/80 shadow-sm flex flex-col justify-between max-w-xl mx-auto my-8">
      <div>
        <div className="flex items-start justify-between mb-5">
          <div className="w-14 h-14 rounded-2xl bg-teal-50 text-teal-800 flex items-center justify-center border border-teal-100">
            <Pill className="w-7 h-7 text-teal-700" />
          </div>
          <span className="px-3 py-1 rounded-full bg-slate-100 text-slate-600 font-medium text-xs">
            Prescriptions & OTC
          </span>
        </div>
        <h3 className="text-xl font-semibold text-slate-900 mb-2">No medicines added yet</h3>
        <p className="text-sm text-slate-600 leading-relaxed mb-6">
          Add your regular prescription or over-the-counter medicines to check for potential
          interactions and get gentle reminders.
        </p>
      </div>

      <div className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center gap-3">
        <Link
          href="/medicines/new"
          className="h-11 px-5 bg-teal-700 hover:bg-teal-800 text-white font-medium text-sm rounded-xl flex items-center justify-center gap-2 transition-colors shadow-sm focus:ring-4 focus:ring-teal-200"
        >
          <Plus className="w-4 h-4" />
          <span>+ Add your first medicine</span>
        </Link>
        <Link
          href="/medicines/interactions"
          className="h-11 px-4 text-teal-700 hover:text-teal-800 font-medium text-sm inline-flex items-center justify-center gap-1.5 transition-colors hover:bg-teal-50/50 rounded-xl"
        >
          <span>Learn how we check interactions</span>
          <ArrowRight className="w-4 h-4" />
        </Link>
      </div>
    </div>
  )
}

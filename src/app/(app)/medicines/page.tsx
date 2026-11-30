'use client'

import React, { useState, useEffect } from 'react'
import Link from 'next/link'
import {
  Pill,
  Plus,
  Search,
  ShieldAlert,
  AlertCircle,
  RefreshCw,
} from 'lucide-react'
import { MedicinesPageData } from '@/lib/medicines'
import { MedicineCard } from '@/components/medicines/MedicineCard'
import { AdherenceSummaryCard } from '@/components/medicines/AdherenceSummaryCard'
import { InteractionAlertBanner } from '@/components/medicines/InteractionAlertBanner'
import { EmptyMedicinesState } from '@/components/medicines/EmptyMedicinesState'

export default function MedicinesPage() {
  const [data, setData] = useState<MedicinesPageData | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [filterTab, setFilterTab] = useState<'all' | 'active' | 'paused'>('all')

  const fetchMedicinesData = async () => {
    try {
      setError(null)
      const res = await fetch('/api/medicines')
      if (!res.ok) {
        if (res.status === 401) {
          setError('Please sign in to view your medication schedule.')
          return
        }
        throw new Error('Failed to load medicines.')
      }
      const json: MedicinesPageData = await res.json()
      setData(json)
    } catch (err: any) {
      console.error('Error fetching medicines:', err)
      setError(err?.message || 'Unable to load medicines at this time.')
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    let active = true
    const load = async () => {
      try {
        const res = await fetch('/api/medicines')
        if (!active) return
        if (!res.ok) {
          if (res.status === 401) {
            setError('Please sign in to view your medication schedule.')
            setIsLoading(false)
            return
          }
          throw new Error('Failed to load medicines.')
        }
        const json: MedicinesPageData = await res.json()
        if (active) {
          setData(json)
          setIsLoading(false)
        }
      } catch (err: any) {
        if (active) {
          setError(err?.message || 'Unable to load medicines at this time.')
          setIsLoading(false)
        }
      }
    }
    load()
    return () => {
      active = false
    }
  }, [])

  const handleTogglePause = async (id: string, paused: boolean) => {
    try {
      const res = await fetch(`/api/medicines/${id}/pause`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ paused }),
      })
      if (!res.ok) throw new Error('Failed to update status.')
      await fetchMedicinesData()
    } catch (err) {
      console.error('Failed to toggle pause:', err)
    }
  }

  const handleDelete = async (id: string) => {
    if (!confirm('Are you sure you want to remove this medication from your schedule?')) {
      return
    }
    try {
      const res = await fetch(`/api/medicines/${id}`, {
        method: 'DELETE',
      })
      if (!res.ok) throw new Error('Failed to delete medicine.')
      await fetchMedicinesData()
    } catch (err) {
      console.error('Failed to delete medicine:', err)
    }
  }

  const allMedicines = data?.medicines || []
  const filteredMedicines = allMedicines.filter((med) => {
    // Tab filter
    if (filterTab === 'active' && med.paused) return false
    if (filterTab === 'paused' && !med.paused) return false

    // Search query filter
    if (!searchQuery.trim()) return true
    const q = searchQuery.toLowerCase()
    const matchName = med.name.toLowerCase().includes(q)
    const matchGeneric = med.generic_name?.toLowerCase().includes(q) ?? false
    const matchPurpose = med.purpose?.toLowerCase().includes(q) ?? false
    return matchName || matchGeneric || matchPurpose
  })

  // Flag medicines that have an interaction or allergy conflict
  const interactingMedNames = new Set<string>()
  if (data?.interactionsResult) {
    for (const item of data.interactionsResult.interactions) {
      interactingMedNames.add(item.medicineA.toLowerCase())
      interactingMedNames.add(item.medicineB.toLowerCase())
    }
    for (const dup of data.interactionsResult.duplicate_therapy) {
      interactingMedNames.add(dup.medicineA.toLowerCase())
      interactingMedNames.add(dup.medicineB.toLowerCase())
    }
    for (const conflict of data.interactionsResult.allergy_conflicts) {
      interactingMedNames.add(conflict.medicine.toLowerCase())
    }
  }

  return (
    <div className="max-w-6xl mx-auto px-4 py-8 space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
              My Medicines
            </h1>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-teal-50 text-teal-800 border border-teal-200">
              {data?.medicines?.length || 0} / 30
            </span>
          </div>
          <p className="text-sm text-slate-500 mt-1">
            Keep track of your active prescriptions, timings, and potential drug interactions.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Link
            href="/medicines/interactions"
            className="h-10 px-4 rounded-xl border border-slate-200 text-slate-700 hover:text-slate-900 hover:bg-slate-50 text-sm font-medium transition-colors flex items-center gap-2"
          >
            <ShieldAlert className="w-4 h-4 text-teal-700" />
            <span>Interaction Checker</span>
          </Link>
          <Link
            href="/medicines/new"
            className="h-10 px-4 bg-teal-700 hover:bg-teal-800 text-white text-sm font-medium rounded-xl transition-colors shadow-sm flex items-center gap-2"
          >
            <Plus className="w-4 h-4" />
            <span>Add Medicine</span>
          </Link>
        </div>
      </div>

      {/* Interaction Alert Banner if critical or cautious findings exist */}
      {data?.interactionsResult && (
        <InteractionAlertBanner result={data.interactionsResult} />
      )}

      {/* 7-Day Adherence Summary Card */}
      {data?.adherence && (
        <AdherenceSummaryCard
          adherence={data.adherence}
          totalMedicines={data.medicines.length}
        />
      )}

      {/* Error display */}
      {error && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-xl text-sm text-red-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-5 h-5 text-red-600 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            onClick={fetchMedicinesData}
            className="px-3 py-1 bg-red-100 hover:bg-red-200 text-red-900 rounded-lg text-xs font-medium flex items-center gap-1"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {/* Loading state skeleton */}
      {isLoading && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 pt-4">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-48 rounded-2xl bg-white border border-slate-200 animate-pulse p-5 space-y-4"
            >
              <div className="flex items-center justify-between">
                <div className="w-10 h-10 rounded-xl bg-slate-100" />
                <div className="w-16 h-5 rounded-full bg-slate-100" />
              </div>
              <div className="space-y-2">
                <div className="w-3/4 h-5 rounded bg-slate-100" />
                <div className="w-1/2 h-3.5 rounded bg-slate-100" />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Content when loaded */}
      {!isLoading && data && (
        <>
          {data.medicines.length === 0 ? (
            <EmptyMedicinesState />
          ) : (
            <>
              {/* Controls: Search & Tabs */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-2">
                <div className="flex items-center p-1 bg-slate-100 rounded-xl w-fit">
                  <button
                    onClick={() => setFilterTab('all')}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-all ${
                      filterTab === 'all'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    All ({data.medicines.length})
                  </button>
                  <button
                    onClick={() => setFilterTab('active')}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-all ${
                      filterTab === 'active'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Active ({data.activeCount})
                  </button>
                  <button
                    onClick={() => setFilterTab('paused')}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-all ${
                      filterTab === 'paused'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Paused ({data.pausedCount})
                  </button>
                </div>

                <div className="relative w-full sm:w-72">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search medication..."
                    className="w-full pl-9 pr-3 py-2 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
                  />
                </div>
              </div>

              {/* Medicine Cards Grid */}
              {filteredMedicines.length === 0 ? (
                <div className="text-center py-12 bg-white rounded-2xl border border-slate-200/80 p-6">
                  <Pill className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                  <p className="text-sm font-medium text-slate-700">No matching medicines found</p>
                  <p className="text-xs text-slate-500 mt-1">
                    Try adjusting your search query or tab filter.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                  {filteredMedicines.map((med) => {
                    const isInteracting =
                      interactingMedNames.has(med.name.toLowerCase()) ||
                      (med.generic_name && interactingMedNames.has(med.generic_name.toLowerCase()))

                    return (
                      <MedicineCard
                        key={med.id}
                        medicine={med}
                        hasInteraction={Boolean(isInteracting)}
                        onTogglePause={handleTogglePause}
                        onDelete={handleDelete}
                      />
                    )
                  })}
                </div>
              )}
            </>
          )}

          {/* Mandatory Safety Notice & Pharmacist Guidance */}
          <div className="mt-10 p-5 rounded-2xl bg-teal-50/50 border border-teal-100/80 flex flex-col sm:flex-row items-start gap-4">
            <div className="w-10 h-10 rounded-xl bg-teal-100 text-teal-800 flex items-center justify-center shrink-0">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div className="space-y-1 text-xs sm:text-sm text-slate-600 leading-relaxed">
              <p className="font-semibold text-slate-900">
                SafeSteps tracks timings only.
              </p>
              <p>
                Never change your prescribed medication doses or timings without consulting your GP or pharmacist.
                If you experience unexpected symptoms, rash, swelling, or difficulty breathing, seek immediate medical attention.
              </p>
            </div>
          </div>
        </>
      )}
    </div>
  )
}

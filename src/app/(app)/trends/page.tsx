'use client'

import React, { useState, useEffect, useCallback } from 'react'
import Link from 'next/link'
import {
  TrendingUp,
  Download,
  SlidersHorizontal,
  AlertCircle,
  FileText,
  HeartPulse,
} from 'lucide-react'
import {
  DateRangePreset,
  HealthReading,
  MetricType,
  TargetRange,
  TrendStatistics,
} from '@/trends/types'
import { resolveTargetRange } from '@/trends/ranges'
import { computeTrendStatistics } from '@/trends/stats'
import { MetricSelector } from '@/components/trends/MetricSelector'
import { DateRangeSelector } from '@/components/trends/DateRangeSelector'
import { StatCardsRow } from '@/components/trends/StatCardsRow'
import dynamic from 'next/dynamic'

const TrendLineChart = dynamic(
  () => import('@/components/trends/TrendLineChart').then((mod) => mod.TrendLineChart),
  {
    ssr: false,
    loading: () => (
      <div className="w-full bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xs min-h-[340px] flex items-center justify-center animate-pulse text-slate-400 text-xs">
        Loading biomarker chart...
      </div>
    ),
  }
)
import { TrendsAISummaryCard } from '@/components/trends/TrendsAISummaryCard'
import { ReadingsTable } from '@/components/trends/ReadingsTable'
import { AddReadingPanel } from '@/components/trends/AddReadingPanel'
import { TargetRangesModal } from '@/components/trends/TargetRangesModal'
import { EmptyTrendsState } from '@/components/trends/EmptyTrendsState'
import { TrendsAgentResult } from '@/agents/trends'

export default function TrendsPage() {
  const [selectedMetric, setSelectedMetric] = useState<MetricType>('bp')
  const [selectedRange, setSelectedRange] = useState<DateRangePreset>('30d')
  const [readings, setReadings] = useState<HealthReading[]>([])
  const [summary, setSummary] = useState<TrendsAgentResult | null>(null)
  const [isLoading, setIsLoading] = useState<boolean>(true)
  const [isSummaryLoading, setIsSummaryLoading] = useState<boolean>(false)
  const [error, setError] = useState<string | null>(null)
  const [isDeletingId, setIsDeletingId] = useState<string | null>(null)
  const [isTargetModalOpen, setIsTargetModalOpen] = useState<boolean>(false)
  const [customRanges, setCustomRanges] = useState<Partial<Record<MetricType, TargetRange>>>({})
  const [isDownloadingPdf, setIsDownloadingPdf] = useState<boolean>(false)

  // Current active target range
  const currentTargetRange = resolveTargetRange(selectedMetric, customRanges)

  // Compute stats on the client
  const stats: TrendStatistics = computeTrendStatistics(
    readings,
    selectedMetric,
    selectedRange,
    customRanges
  )

  // Fetch readings for current metric and range
  const fetchTrendsData = useCallback(
    async (fetchSummary: boolean = true) => {
      const url = `/api/trends?metric=${selectedMetric}&range=${selectedRange}&summary=${fetchSummary}`
      const res = await fetch(url)

      if (!res.ok) {
        if (res.status === 401) {
          throw new Error('Please sign in to view your health trends.')
        }
        throw new Error('Failed to load health readings.')
      }

      return res.json()
    },
    [selectedMetric, selectedRange]
  )

  // Initial and reactive data load
  useEffect(() => {
    let active = true
    const load = async () => {
      try {
        const data = await fetchTrendsData(true)
        if (active) {
          setError(null)
          setReadings(data.readings || [])
          if (data.summary) {
            setSummary(data.summary)
          }
          setIsLoading(false)
        }
      } catch (err: any) {
        if (active) {
          setError(err.message || 'Unable to retrieve trends.')
          setIsLoading(false)
        }
      }
    }
    load()
    return () => {
      active = false
    }
  }, [fetchTrendsData])

  // Explicit re-analysis trigger
  const handleRefreshSummary = async () => {
    setIsSummaryLoading(true)
    try {
      const data = await fetchTrendsData(true)
      setError(null)
      setReadings(data.readings || [])
      if (data.summary) setSummary(data.summary)
    } catch (err: any) {
      setError(err.message || 'Unable to retrieve trends.')
    } finally {
      setIsSummaryLoading(false)
    }
  }

  // Delete reading handler
  const handleDeleteReading = async (id: string) => {
    try {
      setIsDeletingId(id)
      const res = await fetch(`/api/trends/${id}`, { method: 'DELETE' })
      if (!res.ok) {
        throw new Error('Failed to delete reading.')
      }
      setReadings((prev) => prev.filter((r) => r.id !== id))
      const data = await fetchTrendsData(false)
      setReadings(data.readings || [])
    } catch (err: any) {
      console.error('Error deleting reading:', err)
      alert(err.message || 'Failed to delete reading.')
    } finally {
      setIsDeletingId(null)
    }
  }

  // Handle PDF export
  const handleDownloadPdf = async () => {
    try {
      setIsDownloadingPdf(true)
      const url = `/api/trends/pdf?metric=${selectedMetric}&range=${selectedRange}`
      const res = await fetch(url)
      if (!res.ok) {
        throw new Error('Failed to generate Trends PDF.')
      }
      const blob = await res.blob()
      const downloadUrl = window.URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = downloadUrl
      a.download = `safesteps-${selectedMetric}-trends.pdf`
      document.body.appendChild(a)
      a.click()
      a.remove()
      window.URL.revokeObjectURL(downloadUrl)
    } catch (err: any) {
      console.error('Error downloading PDF:', err)
      alert(err.message || 'Could not download Trends PDF.')
    } finally {
      setIsDownloadingPdf(false)
    }
  }

  // Save custom target range
  const handleSaveTargetRange = (metric: MetricType, range: TargetRange) => {
    setCustomRanges((prev) => ({
      ...prev,
      [metric]: range,
    }))
  }

  return (
    <div className="min-h-screen bg-slate-50/60 dark:bg-slate-950 px-4 sm:px-6 lg:px-8 py-8 max-w-7xl mx-auto space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200/80 dark:border-slate-800">
        <div>
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-2xl bg-teal-700 dark:bg-teal-600 text-white flex items-center justify-center shadow-xs">
              <TrendingUp className="w-5 h-5" />
            </div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
              Health Trends & Biomarkers
            </h1>
          </div>
          <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Track longitudinal measurements, benchmark against reference targets, and prepare
            clinical summaries for your GP.
          </p>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setIsTargetModalOpen(true)}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors shadow-xs cursor-pointer"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-teal-600" />
            <span>Target Ranges</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadPdf}
            disabled={isDownloadingPdf || readings.length === 0}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold transition-all shadow-xs cursor-pointer disabled:opacity-50"
            title="Download PDF clinical summary"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{isDownloadingPdf ? 'Generating...' : 'Download PDF'}</span>
          </button>
        </div>
      </div>

      {/* Metric Selector Tabs */}
      <MetricSelector
        selectedMetric={selectedMetric}
        onSelect={(metric) => {
          setSelectedMetric(metric)
          setIsLoading(true)
          setSummary(null)
        }}
        readingsCounts={{ [selectedMetric]: readings.length }}
      />

      {/* Date Range Selector & View Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
            Time Window:
          </span>
          <DateRangeSelector
            selectedRange={selectedRange}
            onSelect={(range) => {
              setSelectedRange(range)
              setIsLoading(true)
              setSummary(null)
            }}
          />
        </div>

        {currentTargetRange.isCustom && (
          <span className="text-xs px-2.5 py-1 rounded-full bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 text-teal-800 dark:text-teal-300 font-semibold">
            Custom Target: {currentTargetRange.label}
          </span>
        )}
      </div>

      {/* Error Alert */}
      {error && (
        <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-300 text-sm flex items-center gap-3">
          <AlertCircle className="w-5 h-5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Loading Skeleton */}
      {isLoading ? (
        <div className="space-y-4 py-8 animate-pulse">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-28 bg-slate-200/70 dark:bg-slate-800/60 rounded-2xl" />
            ))}
          </div>
          <div className="h-80 bg-slate-200/60 dark:bg-slate-800/50 rounded-2xl" />
        </div>
      ) : readings.length === 0 ? (
        /* Empty State */
        <EmptyTrendsState
          metric={selectedMetric}
          onAddClick={() => {
            const addInput = document.querySelector('input[type="number"]') as HTMLInputElement
            if (addInput) addInput.focus()
          }}
        />
      ) : (
        /* Active Trends Dashboard */
        <div className="space-y-6">
          {/* Bento Stat Cards */}
          <StatCardsRow stats={stats} />

          {/* Two-Column Grid: Left Chart & Table, Right Panel & Education */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Left Column (2 Cols) */}
            <div className="lg:col-span-2 space-y-6">
              {/* Line Chart with Target Band */}
              <TrendLineChart
                readings={readings}
                metric={selectedMetric}
                targetRange={currentTargetRange}
              />

              {/* AI Clinical Summary & Doctor Discussion Points */}
              <TrendsAISummaryCard
                summary={summary}
                isLoading={isSummaryLoading}
                onRefresh={handleRefreshSummary}
                readingCount={readings.length}
              />

              {/* Readings Table */}
              <ReadingsTable
                readings={readings}
                onDelete={handleDeleteReading}
                isDeletingId={isDeletingId}
              />
            </div>

            {/* Right Column (1 Col) */}
            <div className="space-y-6">
              {/* Add Reading Panel (Docked on desktop, bottom sheet trigger on mobile) */}
              <AddReadingPanel
                key={`${selectedMetric}-${currentTargetRange.unit}`}
                metric={selectedMetric}
                targetRange={currentTargetRange}
                onReadingAdded={async () => {
                  try {
                    const data = await fetchTrendsData(true)
                    setError(null)
                    setReadings(data.readings || [])
                    if (data.summary) setSummary(data.summary)
                  } catch (err: any) {
                    setError(err.message || 'Unable to refresh trends.')
                  }
                }}
              />

              {/* Educational Guidance Card */}
              <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-xs space-y-3">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-lg bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-400 flex items-center justify-center">
                    <HeartPulse className="w-4 h-4" />
                  </div>
                  <h4 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                    Longitudinal Insights
                  </h4>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Single measurements can fluctuate based on stress, meals, or physical activity.
                  Longitudinal trends over 30 to 90 days provide your doctor with much clearer context
                  regarding therapeutic efficacy and overall stability.
                </p>
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px]">
                  <Link
                    href="/reports"
                    className="text-teal-700 dark:text-teal-400 font-semibold hover:underline flex items-center gap-1"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>View all lab reports</span>
                  </Link>
                  <span className="text-slate-400">SafeSteps Education</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Target Ranges Customization Modal */}
      <TargetRangesModal
        isOpen={isTargetModalOpen}
        onClose={() => setIsTargetModalOpen(false)}
        metric={selectedMetric}
        currentTargetRange={currentTargetRange}
        onSaveRange={handleSaveTargetRange}
      />
    </div>
  )
}

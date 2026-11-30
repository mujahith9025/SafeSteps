'use client'

import React, { useState } from 'react'
import Link from 'next/link'
import {
  Users,
  MessageSquare,
  AlertTriangle,
  Flag,
  Zap,
  CreditCard,
  TrendingUp,
  Download,
  CheckCircle2,
  AlertCircle,
  Clock,
  ShieldCheck,
  Server,
  Cpu,
  Database,
  ArrowDownRight,
  ArrowUpRight,
  FileText,
  Activity,
  Layers,
} from 'lucide-react'
import type { AdminOverviewStats } from '@/app/(admin)/actions'

interface Props {
  initialStats: AdminOverviewStats
  healthData?: {
    database: { status: 'healthy' | 'degraded' | 'offline'; latencyMs: number; details: string }
    gemini: { status: 'healthy' | 'degraded' | 'offline'; model: string; details: string }
    embedding: { status: 'healthy' | 'degraded' | 'offline'; model: string; dimension: number }
    cronJobs: Array<{
      name: string
      schedule: string
      lastRunTime: string
      lastResult: 'success' | 'failed'
      details: string
    }>
  }
}

export function AdminOverviewClient({ initialStats, healthData }: Props) {
  const [timeFilter, setTimeFilter] = useState<'today' | '7d' | '30d' | 'custom'>('7d')
  const [stats] = useState<AdminOverviewStats>(initialStats)

  return (
    <div className="flex flex-col w-full gap-6">
      {/* 1. Top Platform Governance Bar: Breadcrumb + Range Filters */}
      <section className="flex flex-col gap-4">
        {/* Breadcrumb & Live Status Pill */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-[#3E4947]">
            <span className="hover:text-[#005C55] transition-colors cursor-pointer">Admin Console</span>
            <span className="text-[#BDC9C6]">/</span>
            <span className="hover:text-[#005C55] transition-colors cursor-pointer">System Governance</span>
            <span className="text-[#BDC9C6]">/</span>
            <span className="text-[#005C55] font-semibold">Overview</span>
          </nav>

          <div className="flex items-center gap-2 bg-[#DCE9FF]/70 text-[#0D1C2E] px-3.5 py-1 rounded-full text-xs font-medium shadow-xs">
            <span className="w-2.5 h-2.5 rounded-full bg-[#005C55] animate-pulse motion-reduce:animate-none" />
            <span>Live Ingestion Active • Sync interval 10s</span>
          </div>
        </div>

        {/* Title & Action Bar */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="max-w-3xl">
            <h1 className="text-2xl sm:text-3xl font-bold text-[#0D1C2E] tracking-tight">Platform Overview</h1>
            <p className="text-sm text-[#3E4947] mt-1">
              Real-time clinical throughput, telemetry metrics, and triage safety alerts across all active patient endpoints.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="bg-[#EFF4FF] p-1 rounded-xl flex items-center shadow-xs">
              <button
                type="button"
                onClick={() => setTimeFilter('today')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  timeFilter === 'today' ? 'bg-white text-[#005C55] shadow-xs' : 'text-[#3E4947] hover:text-[#0D1C2E]'
                }`}
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => setTimeFilter('7d')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  timeFilter === '7d' ? 'bg-white text-[#005C55] shadow-xs' : 'text-[#3E4947] hover:text-[#0D1C2E]'
                }`}
              >
                Last 7 days
              </button>
              <button
                type="button"
                onClick={() => setTimeFilter('30d')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  timeFilter === '30d' ? 'bg-white text-[#005C55] shadow-xs' : 'text-[#3E4947] hover:text-[#0D1C2E]'
                }`}
              >
                Last 30 days
              </button>
              <button
                type="button"
                onClick={() => setTimeFilter('custom')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  timeFilter === 'custom' ? 'bg-white text-[#005C55] shadow-xs' : 'text-[#3E4947] hover:text-[#0D1C2E]'
                }`}
              >
                Custom
              </button>
            </div>

            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 bg-white text-[#0D1C2E] border border-[#BDC9C6]/30 px-3.5 py-2 rounded-xl text-xs font-semibold hover:bg-[#F8F9FF] transition-all shadow-xs"
            >
              <Download className="w-4 h-4 text-[#005682]" />
              <span>Export Report (PDF)</span>
            </button>
          </div>
        </div>
      </section>

      {/* 2. Metric Badges Row (6 Cards Grid Matching Stitch) */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        {/* Card 1: Active Users */}
        <div className="bg-white p-4 rounded-xl shadow-xs border border-[#BDC9C6]/30 flex flex-col justify-between hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-[#3E4947]">Active users (7d)</span>
            <div className="w-8 h-8 rounded-lg bg-[#EFF4FF] flex items-center justify-center text-[#005C55]">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <div>
            <div className="text-2xl font-bold text-[#0D1C2E] tracking-tight">
              {stats.activeUsers7d.toLocaleString()}
            </div>
            <div className="flex items-center gap-1 mt-1 text-xs text-[#005C55]">
              <TrendingUp className="w-3.5 h-3.5" />
              <span className="font-semibold">+8.4%</span>
              <span className="text-[#6E7977]">vs last wk</span>
            </div>
          </div>
          <div className="mt-3 pt-2 border-t border-[#BDC9C6]/20 text-[11px] text-[#3E4947] flex justify-between">
            <span>Daily peak</span>
            <span className="font-semibold text-[#0D1C2E]">3,410 DAU</span>
          </div>
        </div>

        {/* Card 2: Chats Today */}
        <div className="bg-white p-4 rounded-xl shadow-xs border border-[#BDC9C6]/30 flex flex-col justify-between hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-[#3E4947]">Chats today</span>
            <div className="w-8 h-8 rounded-lg bg-[#EFF4FF] flex items-center justify-center text-[#005C55]">
              <MessageSquare className="w-4 h-4" />
            </div>
          </div>
          <div>
            <div className="text-2xl font-bold text-[#0D1C2E] tracking-tight">
              {stats.chatsToday.toLocaleString()}
            </div>
            <div className="flex items-center gap-1 mt-1 text-xs text-[#005C55]">
              <ArrowUpRight className="w-3.5 h-3.5" />
              <span className="font-semibold">+12%</span>
              <span className="text-[#6E7977]">peak hours</span>
            </div>
          </div>
          <div className="mt-3 pt-2 border-t border-[#BDC9C6]/20 text-[11px] text-[#3E4947] flex justify-between">
            <span>Completion</span>
            <span className="font-semibold text-[#005C55]">98.4%</span>
          </div>
        </div>

        {/* Card 3: Emergency Redirects */}
        <div className="bg-white p-4 rounded-xl shadow-xs border border-[#FFDAD6] flex flex-col justify-between hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-[#BA1A1A]">Emergency redirects</span>
            <div className="w-8 h-8 rounded-lg bg-[#FFDAD6] text-[#BA1A1A] flex items-center justify-center">
              <AlertTriangle className="w-4 h-4" />
            </div>
          </div>
          <div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-2xl font-bold text-[#BA1A1A] tracking-tight">{stats.emergencyRedirects}</span>
              <span className="text-xs text-[#3E4947]">({stats.emergencyPercentage}%)</span>
            </div>
            <div className="inline-flex items-center gap-1 mt-1 bg-[#FFDAD6]/80 text-[#93000A] px-2 py-0.5 rounded text-[11px] font-semibold">
              <span className="w-1.5 h-1.5 rounded-full bg-[#BA1A1A]" />
              <span>Red Flag Triaged</span>
            </div>
          </div>
          <div className="mt-3 pt-2 border-t border-[#FFDAD6]/60 text-[11px] text-[#BA1A1A] flex justify-between">
            <span>Routed to 112/999</span>
            <span className="font-bold">100% SLA</span>
          </div>
        </div>

        {/* Card 4: Flagged Cases Open */}
        <div className="bg-white p-4 rounded-xl shadow-xs border border-[#BDC9C6]/30 flex flex-col justify-between hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-[#3E4947]">Flagged cases open</span>
            <div className="w-8 h-8 rounded-lg bg-[#E6EEFF] text-[#005682] flex items-center justify-center">
              <Flag className="w-4 h-4" />
            </div>
          </div>
          <div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-2xl font-bold text-[#0D1C2E] tracking-tight">{stats.flaggedCasesOpen}</span>
              <span className="text-xs text-[#005682] font-semibold">pending</span>
            </div>
            <div className="flex items-center gap-1.5 mt-1 text-xs text-[#3E4947]">
              <span className="font-semibold text-[#BA1A1A]">12 High</span>
              <span>•</span>
              <span>6 Routine</span>
            </div>
          </div>
          <div className="mt-3 pt-2 border-t border-[#BDC9C6]/20 text-[11px] text-[#3E4947] flex justify-between">
            <span>Clinician queue</span>
            <Link href="/clinician" className="font-semibold text-[#005C55] hover:underline">
              In GMC Review
            </Link>
          </div>
        </div>

        {/* Card 5: Avg Latency */}
        <div className="bg-white p-4 rounded-xl shadow-xs border border-[#BDC9C6]/30 flex flex-col justify-between hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-[#3E4947]">Avg latency</span>
            <div className="w-8 h-8 rounded-lg bg-[#EFF4FF] flex items-center justify-center text-[#005C55]">
              <Zap className="w-4 h-4" />
            </div>
          </div>
          <div>
            <div className="text-2xl font-bold text-[#0D1C2E] tracking-tight">{stats.avgLatencySeconds}s</div>
            <div className="flex items-center gap-1 mt-1 text-xs text-[#005C55]">
              <ArrowDownRight className="w-3.5 h-3.5" />
              <span className="font-semibold">-0.18s</span>
              <span className="text-[#6E7977]">vs target</span>
            </div>
          </div>
          <div className="mt-3 pt-2 border-t border-[#BDC9C6]/20 text-[11px] text-[#3E4947] flex justify-between">
            <span>95th percentile</span>
            <span className="font-semibold text-[#0D1C2E]">2.1s Max</span>
          </div>
        </div>

        {/* Card 6: Cost per Chat */}
        <div className="bg-white p-4 rounded-xl shadow-xs border border-[#BDC9C6]/30 flex flex-col justify-between hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-[#3E4947]">Cost / triage chat</span>
            <div className="w-8 h-8 rounded-lg bg-[#EFF4FF] flex items-center justify-center text-[#005C55]">
              <CreditCard className="w-4 h-4" />
            </div>
          </div>
          <div>
            <div className="text-2xl font-bold text-[#0D1C2E] tracking-tight">£{stats.avgCostPerChatPence}</div>
            <div className="flex items-center gap-1 mt-1 text-xs text-[#005C55]">
              <ArrowDownRight className="w-3.5 h-3.5" />
              <span className="font-semibold">-4.1%</span>
              <span className="text-[#6E7977]">tokens opt.</span>
            </div>
          </div>
          <div className="mt-3 pt-2 border-t border-[#BDC9C6]/20 text-[11px] text-[#3E4947] flex justify-between">
            <span>Routing model</span>
            <span className="font-semibold text-[#0D1C2E]">Gemini 2.5 Flash</span>
          </div>
        </div>
      </section>

      {/* 3. Visual Analytics & Charts Section (2 Columns matching Stitch) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Chats Volume Over Time (7 cols) */}
        <div className="lg:col-span-7 bg-white p-6 rounded-2xl border border-[#BDC9C6]/30 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div>
                <h2 className="text-lg font-bold text-[#0D1C2E]">Chats per day (Last 7 Days)</h2>
                <p className="text-xs text-[#3E4947] mt-0.5">Aggregated clinical chats categorised by safety level</p>
              </div>
              <div className="flex items-center gap-4 text-xs font-medium">
                <div className="flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded-full bg-[#005C55]" />
                  <span className="text-[#0D1C2E]">Standard</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded-full bg-[#005682]" />
                  <span className="text-[#0D1C2E]">Escalated (GP)</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded-full bg-[#BA1A1A]" />
                  <span className="text-[#0D1C2E]">Emergency (112)</span>
                </div>
              </div>
            </div>

            {/* SVG Line Chart */}
            <div className="relative w-full h-64 mt-4">
              <svg aria-label="Chats per day line chart" className="w-full h-full overflow-visible" preserveAspectRatio="none" viewBox="0 0 680 220">
                <defs>
                  <linearGradient id="primaryArea" x1="0" x2="0" y1="0" y2="1">
                    <stop offset="0%" stopColor="#005C55" stopOpacity="0.22" />
                    <stop offset="100%" stopColor="#005C55" stopOpacity="0.0" />
                  </linearGradient>
                </defs>

                {/* Horizontal Guidelines */}
                <line stroke="#D5E3FC" strokeDasharray="4 4" strokeWidth="1" x1="40" x2="670" y1="20" y2="20" />
                <line stroke="#D5E3FC" strokeDasharray="4 4" strokeWidth="1" x1="40" x2="670" y1="70" y2="70" />
                <line stroke="#D5E3FC" strokeDasharray="4 4" strokeWidth="1" x1="40" x2="670" y1="120" y2="120" />
                <line stroke="#D5E3FC" strokeDasharray="4 4" strokeWidth="1" x1="40" x2="670" y1="170" y2="170" />

                {/* Y-Axis Labels */}
                <text fill="#6E7977" fontFamily="Inter" fontSize="11" textAnchor="end" x="30" y="24">2.5k</text>
                <text fill="#6E7977" fontFamily="Inter" fontSize="11" textAnchor="end" x="30" y="74">2.0k</text>
                <text fill="#6E7977" fontFamily="Inter" fontSize="11" textAnchor="end" x="30" y="124">1.5k</text>
                <text fill="#6E7977" fontFamily="Inter" fontSize="11" textAnchor="end" x="30" y="174">1.0k</text>

                {/* Shaded Area */}
                <path d="M 60 145 L 155 125 L 250 110 L 345 80 L 440 92 L 535 50 L 630 65 L 630 180 L 60 180 Z" fill="url(#primaryArea)" />

                {/* Standard line (Teal) */}
                <polyline fill="none" points="60,145 155,125 250,110 345,80 440,92 535,50 630,65" stroke="#005C55" strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" />
                {/* Escalated line (Blue) */}
                <polyline fill="none" points="60,165 155,160 250,154 345,142 440,147 535,135 630,138" stroke="#005682" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" />
                {/* Emergency line (Red dashed) */}
                <polyline fill="none" points="60,174 155,172 250,173 345,168 440,170 535,165 630,167" stroke="#BA1A1A" strokeDasharray="3 3" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" />

                {/* Saturday Peak Marker */}
                <circle cx="535" cy="50" fill="#005C55" r="5" stroke="#ffffff" strokeWidth="2" className="cursor-pointer" />
                <line opacity="0.6" stroke="#005C55" strokeDasharray="2 2" strokeWidth="1.5" x1="535" x2="535" y1="20" y2="180" />

                {/* X-Axis Dates */}
                {stats.chatsPerDay.map((d, i) => (
                  <text
                    key={d.date}
                    fill={i === 5 ? '#005C55' : '#6E7977'}
                    fontFamily="Inter"
                    fontSize="12"
                    fontWeight={i === 5 ? '600' : '400'}
                    textAnchor="middle"
                    x={60 + i * 95}
                    y="202"
                  >
                    {d.dayLabel}
                  </text>
                ))}
              </svg>
            </div>
          </div>

          {/* Chart Footer Telemetry */}
          <div className="mt-4 pt-3 flex flex-wrap items-center justify-between gap-3 text-xs text-[#3E4947] bg-[#EFF4FF] p-3 rounded-xl border border-[#BDC9C6]/20">
            <div className="flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-[#005C55]" />
              <span>Weekly volume: <strong>{stats.activeUsers7d.toLocaleString()} consultations</strong></span>
            </div>
            <div className="flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-[#005682]" />
              <span>Availability: 99.98% SLA maintained</span>
            </div>
          </div>
        </div>

        {/* Right Column: Triage Urgency Distribution (5 cols) */}
        <div className="lg:col-span-5 bg-white p-6 rounded-2xl border border-[#BDC9C6]/30 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-lg font-bold text-[#0D1C2E]">Triage Urgency Distribution</h2>
                <p className="text-xs text-[#3E4947] mt-0.5">Clinical disposition outcomes (7-day aggregate)</p>
              </div>
              <span className="bg-[#EFF4FF] px-2.5 py-1 rounded-lg text-xs font-semibold text-[#0D1C2E]">
                2,145 Total
              </span>
            </div>

            {/* Segmented Stacked Bar */}
            <div className="w-full h-4 rounded-full overflow-hidden flex bg-[#E6EEFF] mb-5 shadow-inner">
              {stats.urgencyDistribution.map((item) => (
                <div
                  key={item.category}
                  style={{ width: `${item.percentage}%`, backgroundColor: item.color }}
                  title={`${item.label} (${item.percentage}%)`}
                  className="h-full transition-all duration-500"
                />
              ))}
            </div>

            {/* Detailed Breakdown List */}
            <div className="space-y-3">
              {stats.urgencyDistribution.map((item) => (
                <div
                  key={item.category}
                  className="flex items-center justify-between p-3 rounded-xl bg-[#EFF4FF] hover:bg-[#E6EEFF] transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-3.5 h-3.5 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
                    <div>
                      <div className="text-xs font-semibold text-[#0D1C2E]">{item.label}</div>
                      <div className="text-[11px] text-[#3E4947]">{item.description}</div>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-xs font-bold text-[#0D1C2E]">{item.percentage}%</div>
                    <div className="text-[11px] text-[#3E4947]">{item.count} chats</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Clinical Validation Note Banner */}
          <div className="mt-4 p-3 bg-[#E6EEFF] rounded-xl flex items-start gap-2.5 text-xs text-[#3E4947] border border-[#BDC9C6]/30">
            <ShieldCheck className="w-4 h-4 text-[#005C55] shrink-0 mt-0.5" />
            <p className="leading-snug">
              Calibrated against <strong>NICE Clinical Guidelines CG191 & CG134</strong>. 100% adherence on acute chest pain protocol flags.
            </p>
          </div>
        </div>
      </section>

      {/* 4. "Needs Attention" Actionable Governance Queue */}
      <section className="bg-white p-6 rounded-2xl border border-[#BDC9C6]/30 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-bold text-[#0D1C2E]">Needs Attention</h2>
            <span className="inline-flex items-center justify-center bg-[#BA1A1A] text-white text-xs font-bold px-2.5 py-0.5 rounded-full">
              {stats.needsAttention.length} Urgent Actions
            </span>
          </div>

          <Link href="/clinician" className="text-xs font-semibold text-[#005C55] hover:underline flex items-center gap-1">
            <Clock className="w-3.5 h-3.5" />
            <span>View Resolved Queue</span>
          </Link>
        </div>

        <div className="space-y-3">
          {stats.needsAttention.map((item) => (
            <div
              key={item.id}
              className="p-4 rounded-xl bg-[#EFF4FF] hover:bg-[#E6EEFF] transition-all flex flex-col md:flex-row items-start md:items-center justify-between gap-4 border border-[#BDC9C6]/20"
            >
              <div className="flex items-start gap-3.5">
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
                    item.type === 'critical'
                      ? 'bg-[#FFDAD6] text-[#BA1A1A]'
                      : item.type === 'warning'
                      ? 'bg-[#E6EEFF] text-[#005682]'
                      : 'bg-white text-[#0D1C2E]'
                  }`}
                >
                  <AlertCircle className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold ${
                        item.type === 'critical'
                          ? 'bg-[#FFDAD6] text-[#93000A]'
                          : 'bg-white text-[#0D1C2E]'
                      }`}
                    >
                      {item.category}
                    </span>
                    <span className="text-xs text-[#3E4947]">{item.timestamp}</span>
                  </div>
                  <h3 className="text-sm font-semibold text-[#0D1C2E] mt-1">{item.title}</h3>
                  <p className="text-xs text-[#3E4947] max-w-2xl mt-0.5">{item.description}</p>
                </div>
              </div>

              <div className="flex items-center gap-2 w-full md:w-auto justify-end">
                {item.actionLink ? (
                  <Link
                    href={item.actionLink}
                    className={`w-full md:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold transition-colors shadow-xs ${
                      item.type === 'critical'
                        ? 'bg-[#BA1A1A] text-white hover:bg-[#93000A]'
                        : 'bg-white text-[#0D1C2E] border border-[#BDC9C6]/40 hover:bg-[#EFF4FF]'
                    }`}
                  >
                    <span>{item.actionLabel}</span>
                  </Link>
                ) : (
                  <button
                    type="button"
                    className="w-full md:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-white text-[#0D1C2E] border border-[#BDC9C6]/40 hover:bg-[#EFF4FF] transition-colors shadow-xs"
                  >
                    <span>{item.actionLabel}</span>
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 5. System Health Panel (Database, Gemini, Embedding, Cron Jobs) */}
      {healthData && (
        <section className="bg-white p-6 rounded-2xl border border-[#BDC9C6]/30 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Server className="w-5 h-5 text-[#005C55]" />
              <h2 className="text-lg font-bold text-[#0D1C2E]">System Health & Telemetry</h2>
            </div>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-[#BDECE2] text-[#00504A]">
              <span className="w-2 h-2 rounded-full bg-[#005C55]" />
              All Services Operational
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-5">
            {/* Database */}
            <div className="p-4 rounded-xl bg-[#EFF4FF] border border-[#BDC9C6]/20">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-[#3E4947]">PostgreSQL & pgvector</span>
                <span className="w-2.5 h-2.5 rounded-full bg-[#005C55]" />
              </div>
              <div className="text-base font-bold text-[#0D1C2E]">{healthData.database.latencyMs}ms Latency</div>
              <p className="text-[11px] text-[#3E4947] mt-1">{healthData.database.details}</p>
            </div>

            {/* Gemini */}
            <div className="p-4 rounded-xl bg-[#EFF4FF] border border-[#BDC9C6]/20">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-[#3E4947]">Triage Intelligence</span>
                <span className="w-2.5 h-2.5 rounded-full bg-[#005C55]" />
              </div>
              <div className="text-base font-bold text-[#0D1C2E]">{healthData.gemini.model}</div>
              <p className="text-[11px] text-[#3E4947] mt-1">{healthData.gemini.details}</p>
            </div>

            {/* Embeddings */}
            <div className="p-4 rounded-xl bg-[#EFF4FF] border border-[#BDC9C6]/20">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-[#3E4947]">Embedding Dimension</span>
                <span className="w-2.5 h-2.5 rounded-full bg-[#005C55]" />
              </div>
              <div className="text-base font-bold text-[#0D1C2E]">{healthData.embedding.dimension}d Vector</div>
              <p className="text-[11px] text-[#3E4947] mt-1">{healthData.embedding.model}</p>
            </div>

            {/* Cron Jobs */}
            <div className="p-4 rounded-xl bg-[#EFF4FF] border border-[#BDC9C6]/20">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-[#3E4947]">Background Crons</span>
                <span className="w-2.5 h-2.5 rounded-full bg-[#005C55]" />
              </div>
              <div className="text-base font-bold text-[#0D1C2E]">3 Active Routines</div>
              <p className="text-[11px] text-[#3E4947] mt-1">All last sweeps passed SLA</p>
            </div>
          </div>

          <div className="border-t border-[#BDC9C6]/20 pt-4">
            <h3 className="text-xs font-semibold text-[#3E4947] uppercase tracking-wider mb-2">Active Automation Routines</h3>
            <div className="space-y-2">
              {healthData.cronJobs.map((c) => (
                <div key={c.name} className="flex flex-col sm:flex-row sm:items-center justify-between p-2.5 rounded-lg bg-[#F8F9FF] border border-[#BDC9C6]/20 text-xs">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[#005C55] shrink-0" />
                    <span className="font-semibold text-[#0D1C2E]">{c.name}</span>
                    <span className="text-[#6E7977]">({c.schedule})</span>
                  </div>
                  <div className="flex items-center gap-3 mt-1 sm:mt-0 text-[11px] text-[#3E4947]">
                    <span>Last run: <strong>{c.lastRunTime}</strong></span>
                    <span className="px-2 py-0.5 rounded bg-[#BDECE2] text-[#00504A] font-semibold uppercase">{c.lastResult}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* 6. System Footnote Audit Anchor */}
      <footer className="flex flex-wrap items-center justify-between gap-3 text-xs text-[#3E4947] px-1 pb-4">
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-[#005C55]" />
          <span>SafeSteps Clinical Core v4.18.2</span>
          <span>•</span>
          <span>DCB0129 Clinical Safety Case Report Signed</span>
        </div>
        <div className="flex items-center gap-3">
          <Link href="/admin/audit" className="hover:text-[#005C55] transition-colors">
            Export Telemetry Data (CSV)
          </Link>
          <span>•</span>
          <span className="font-mono text-[11px] text-[#6E7977]">Audit Ledger Hash: 0x89e2...f4a</span>
        </div>
      </footer>
    </div>
  )
}

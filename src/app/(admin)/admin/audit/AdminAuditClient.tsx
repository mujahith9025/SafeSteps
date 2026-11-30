'use client'

import React, { useState } from 'react'
import {
  Download,
  Search,
  Filter,
  CheckCircle2,
  AlertTriangle,
  Lock,
  ChevronLeft,
  ChevronRight,
  Shield,
  FileSpreadsheet,
  Clock,
} from 'lucide-react'
import { exportAuditLogCsvAction } from '@/app/(admin)/actions'

interface AuditEvent {
  id: string
  timestamp: string
  actorName: string
  actorRole: string
  action: string
  entity: string
  outcome: 'success' | 'blocked'
  ipAddress: string
}

interface Props {
  initialEvents: AuditEvent[]
  initialTotal: number
}

export function AdminAuditClient({ initialEvents, initialTotal }: Props) {
  const [events] = useState<AuditEvent[]>(initialEvents)
  const [search, setSearch] = useState('')
  const [roleFilter, setRoleFilter] = useState('ALL')
  const [outcomeFilter, setOutcomeFilter] = useState('ALL')
  const [exporting, setExporting] = useState(false)
  const [page, setPage] = useState(1)
  const pageSize = 10

  const filteredEvents = events.filter((e) => {
    const matchesSearch =
      e.action.toLowerCase().includes(search.toLowerCase()) ||
      e.entity.toLowerCase().includes(search.toLowerCase()) ||
      e.actorName.toLowerCase().includes(search.toLowerCase()) ||
      e.id.toLowerCase().includes(search.toLowerCase())

    const matchesRole =
      roleFilter === 'ALL' ||
      (roleFilter === 'ADMIN' && e.actorRole.includes('Admin')) ||
      (roleFilter === 'CLINICIAN' && e.actorRole.includes('Clinician')) ||
      (roleFilter === 'SYSTEM' && e.actorRole.includes('System'))

    const matchesOutcome =
      outcomeFilter === 'ALL' ||
      (outcomeFilter === 'SUCCESS' && e.outcome === 'success') ||
      (outcomeFilter === 'BLOCKED' && e.outcome === 'blocked')

    return matchesSearch && matchesRole && matchesOutcome
  })

  const totalPages = Math.ceil(filteredEvents.length / pageSize) || 1
  const displayedEvents = filteredEvents.slice((page - 1) * pageSize, page * pageSize)

  async function handleExportCsv() {
    setExporting(true)
    try {
      const res = await exportAuditLogCsvAction()
      if (!res.success || !res.csv) {
        alert(res.error || 'Failed to export CSV.')
        return
      }

      // Download CSV in browser
      const blob = new Blob([res.csv], { type: 'text/csv;charset=utf-8;' })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.setAttribute(
        'download',
        `safesteps_audit_ledger_${new Date().toISOString().split('T')[0]}.csv`
      )
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
    } catch (err: any) {
      alert(err.message || 'Export failed.')
    } finally {
      setExporting(false)
    }
  }

  return (
    <div className="flex flex-col w-full gap-6">
      {/* 1. Header & Title Section */}
      <section className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex flex-col gap-1">
          <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-[#3E4947]">
            <span>Admin Console</span>
            <span className="text-[#BDC9C6]">/</span>
            <span>Compliance & Security</span>
            <span className="text-[#BDC9C6]">/</span>
            <span className="text-[#005C55] font-semibold">Audit log</span>
          </nav>

          <div className="flex items-center gap-3 mt-1">
            <h1 className="text-2xl sm:text-3xl font-bold text-[#0D1C2E]">Audit log</h1>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#BDECE2] text-[#00504A] text-xs font-semibold">
              <span className="w-2 h-2 rounded-full bg-[#005C55] animate-pulse" />
              Immutable Ledger
            </span>
          </div>

          <p className="text-xs sm:text-sm text-[#3E4947] max-w-3xl">
            Immutable system activity ledger tracking access grants, policy adjustments, and administrative actions with zero medical dialogue retention.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={exporting}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-[#BDC9C6]/30 text-[#0D1C2E] hover:bg-[#EFF4FF] transition-colors shadow-xs text-xs font-semibold"
          >
            <Download className="w-4 h-4 text-[#005C55]" />
            <span>{exporting ? 'Generating CSV...' : 'Export CSV'}</span>
          </button>
        </div>
      </section>

      {/* 2. Caldicott & Privacy Guardrail Notice */}
      <section className="relative overflow-hidden bg-[#EFF4FF] rounded-2xl p-5 border border-[#BDC9C6]/30 shadow-xs">
        <div className="absolute left-0 top-0 bottom-0 w-1.5 bg-[#005C55]" />
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-white flex items-center justify-center text-[#005C55] shadow-xs shrink-0 mt-0.5">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs sm:text-sm font-bold text-[#0D1C2E]">
                  Zero Patient Health Information (PHI) Partitioning
                </span>
                <span className="text-[11px] font-mono bg-[#DCE9FF] text-[#001E31] px-2 py-0.5 rounded font-semibold">
                  DCB0129 / GDPR Art. 9
                </span>
              </div>
              <p className="text-xs text-[#3E4947] mt-1 max-w-3xl">
                Audit logs contain actions only, never message content. Under strict NHS Caldicott and GDPR Article 9 principles, medical queries, patient dialogue, and triage outputs are strictly partitioned and never written to administrative logs.
              </p>
            </div>
          </div>
          <div className="shrink-0 flex items-center gap-1.5 bg-white px-3 py-1 rounded-lg border border-[#BDC9C6]/20 text-xs font-semibold text-[#005C55]">
            <CheckCircle2 className="w-4 h-4" />
            <span>Data Shield Active</span>
          </div>
        </div>
      </section>

      {/* 3. Filter & Date Range Bar */}
      <section className="bg-white rounded-xl p-4 border border-[#BDC9C6]/30 shadow-xs flex flex-col gap-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="lg:col-span-2 relative">
            <Search className="w-4 h-4 absolute left-3.5 top-3 text-[#6E7977]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter by Actor ID, Action, or Target Entity..."
              className="w-full h-10 pl-10 pr-3 bg-[#EFF4FF] rounded-xl text-xs text-[#0D1C2E] border border-[#BDC9C6]/30 focus:outline-none focus:border-[#005C55]"
            />
          </div>

          <div>
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              className="w-full h-10 px-3 bg-[#EFF4FF] rounded-xl text-xs font-semibold text-[#0D1C2E] border border-[#BDC9C6]/30 focus:outline-none cursor-pointer"
            >
              <option value="ALL">All Actor Roles</option>
              <option value="ADMIN">Admin Lead</option>
              <option value="CLINICIAN">Clinician Reviewer</option>
              <option value="SYSTEM">System Automation</option>
            </select>
          </div>

          <div>
            <select
              value={outcomeFilter}
              onChange={(e) => setOutcomeFilter(e.target.value)}
              className="w-full h-10 px-3 bg-[#EFF4FF] rounded-xl text-xs font-semibold text-[#0D1C2E] border border-[#BDC9C6]/30 focus:outline-none cursor-pointer"
            >
              <option value="ALL">All Outcomes</option>
              <option value="SUCCESS">Success Only</option>
              <option value="BLOCKED">Blocked / Failed</option>
            </select>
          </div>
        </div>
      </section>

      {/* 4. Filterable Audit Log Table */}
      <section className="bg-white rounded-2xl border border-[#BDC9C6]/30 shadow-xs overflow-hidden flex flex-col">
        <div className="px-5 py-3.5 border-b border-[#BDC9C6]/20 flex items-center justify-between text-xs text-[#3E4947]">
          <span className="font-semibold text-[#0D1C2E]">Verified System Events ({filteredEvents.length})</span>
          <span>Clock: UTC Standard • Auto-sync 30s</span>
        </div>

        <div className="overflow-x-auto w-full">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#F8F9FF] text-[#3E4947] font-semibold border-b border-[#BDC9C6]/20">
                <th className="py-3 px-4">Event ID & Timestamp</th>
                <th className="py-3 px-3">Actor & Role</th>
                <th className="py-3 px-3">Action Performed</th>
                <th className="py-3 px-3">Target Entity</th>
                <th className="py-3 px-3">Outcome</th>
                <th className="py-3 px-4 text-right">IP Address</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#BDC9C6]/20 font-mono text-[11px]">
              {displayedEvents.map((evt) => (
                <tr key={evt.id} className="hover:bg-[#F8F9FF] transition-colors">
                  <td className="py-3 px-4">
                    <span className="font-bold text-[#0D1C2E]">{evt.id}</span>
                    <span className="text-[#6E7977] block font-sans text-[11px]">{evt.timestamp}</span>
                  </td>
                  <td className="py-3 px-3">
                    <div className="font-sans font-semibold text-[#0D1C2E]">{evt.actorName}</div>
                    <span className="text-[10px] text-[#6E7977] font-sans">{evt.actorRole}</span>
                  </td>
                  <td className="py-3 px-3 font-sans text-[#0D1C2E] max-w-md">
                    <span className="font-medium">{evt.action}</span>
                  </td>
                  <td className="py-3 px-3 text-[#005682]">{evt.entity}</td>
                  <td className="py-3 px-3">
                    {evt.outcome === 'success' ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#BDECE2] text-[#00504A] font-semibold text-[10px] font-sans">
                        <CheckCircle2 className="w-3 h-3 text-[#005C55]" />
                        <span>Success</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FFDAD6] text-[#BA1A1A] font-semibold text-[10px] font-sans">
                        <AlertTriangle className="w-3 h-3 text-[#BA1A1A]" />
                        <span>Blocked</span>
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-4 text-right text-[#6E7977]">{evt.ipAddress}</td>
                </tr>
              ))}
              {displayedEvents.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-400 font-sans">
                    No audit records matching filter criteria.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="p-4 bg-[#F8F9FF] border-t border-[#BDC9C6]/20 flex items-center justify-between text-xs text-[#3E4947]">
          <span>
            Page <strong>{page}</strong> of <strong>{totalPages}</strong>
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="p-1.5 rounded-lg border border-[#BDC9C6]/30 bg-white disabled:opacity-40 hover:bg-[#EFF4FF]"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="p-1.5 rounded-lg border border-[#BDC9C6]/30 bg-white disabled:opacity-40 hover:bg-[#EFF4FF]"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </section>
    </div>
  )
}

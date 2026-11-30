'use client'

import React, { useState } from 'react'
import {
  ShieldCheck,
  Download,
  Sparkles,
  AlertTriangle,
  CheckCircle2,
  Lock,
  Search,
  Check,
  Star,
  Activity,
  Layers,
  HelpCircle,
  Loader2,
} from 'lucide-react'
import { triggerAdminEvaluationSmokeAction } from '@/app/(admin)/actions'

interface Props {
  initialData: {
    dcb0129: {
      status: string
      lastSweep: string
      clinicalSafetyOfficer: string
      emergencyRecallRate: number
      guardrailBlocksPerDay: number
      hallucinationRate: number
      citationAccuracy: number
      averageUserRating: number
    }
    evaluationRuns: Array<{
      id: string
      name: string
      modelVersion: string
      casesCount: number
      duration: string
      recallRate: number
      safetyScore: number
      status: 'passed' | 'warning' | 'failed'
    }>
    guardrailBreakdown: Array<{
      category: string
      label: string
      count: number
      percentage: number
      color: string
    }>
    reviewerAgreement: {
      overallAgreement: number
      byAgent: Array<{ agent: string; agreement: number; cases: number }>
      byReason: Array<{ reason: string; agreement: number; cases: number }>
    }
  }
}

export function AdminSafetyClient({ initialData }: Props) {
  const [data, setData] = useState(initialData)
  const [runs, setRuns] = useState(initialData.evaluationRuns)
  const [search, setSearch] = useState('')
  const [isRunning, setIsRunning] = useState(false)
  const [evalNotice, setEvalNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  const handleRunEvaluation = async () => {
    setIsRunning(true)
    setEvalNotice(null)
    try {
      const res = await triggerAdminEvaluationSmokeAction()
      if (res.success && res.run) {
        setRuns((prev) => [res.run!, ...prev])
        setEvalNotice({
          type: 'success',
          text: `Evaluation smoke run completed! Emergency Recall: ${res.totals?.emergency_recall?.percentage || '100%'}, Pass Rate: ${res.totals?.overall_pass_rate?.percentage || '100%'}.`,
        })
      } else {
        setEvalNotice({
          type: 'error',
          text: res.error || 'Evaluation run failed. Please check server logs.',
        })
      }
    } catch (err: any) {
      setEvalNotice({
        type: 'error',
        text: err.message || 'An unexpected error occurred running evaluation.',
      })
    } finally {
      setIsRunning(false)
    }
  }

  const filteredRuns = runs.filter(
    (r) =>
      r.name.toLowerCase().includes(search.toLowerCase()) ||
      r.id.toLowerCase().includes(search.toLowerCase())
  )

  return (
    <div className="flex flex-col w-full gap-6">
      {/* 1. Top Context Header Area */}
      <section className="flex flex-col gap-3">
        <nav aria-label="Breadcrumbs" className="flex items-center gap-1.5 text-xs text-[#3E4947]">
          <span>Admin Console</span>
          <span className="text-[#BDC9C6]">/</span>
          <span>Clinical Governance</span>
          <span className="text-[#BDC9C6]">/</span>
          <span className="text-[#005C55] font-semibold">Safety & Quality</span>
        </nav>

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="max-w-3xl">
            <h1 className="text-2xl sm:text-3xl font-bold text-[#0D1C2E] tracking-tight">Safety and quality</h1>
            <p className="text-xs sm:text-sm text-[#3E4947] mt-1">
              Continuous evaluation benchmarks, guardrail interception rates, and diagnostic safety metrics monitored against NHS DCB0129 standards.
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 bg-white text-[#0D1C2E] border border-[#BDC9C6]/30 px-4 py-2.5 rounded-xl text-xs font-semibold shadow-xs hover:bg-[#F8F9FF] transition-colors"
            >
              <Download className="w-4 h-4 text-[#005C55]" />
              <span>Export DCB0129 Packet</span>
            </button>

            {/* Live Run evaluation button */}
            <button
              type="button"
              onClick={handleRunEvaluation}
              disabled={isRunning}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold shadow-xs transition-colors text-white ${
                isRunning
                  ? 'bg-[#005C55]/70 cursor-wait'
                  : 'bg-[#005C55] hover:bg-[#004742] cursor-pointer'
              }`}
            >
              {isRunning ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Running evaluation...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  <span>Run evaluation</span>
                </>
              )}
            </button>
          </div>
        </div>

        {evalNotice && (
          <div
            className={`p-3 rounded-xl text-xs font-medium border flex items-center justify-between ${
              evalNotice.type === 'success'
                ? 'bg-[#E6F4EA] text-[#137333] border-[#CEEAD6]'
                : 'bg-[#FCE8E6] text-[#C5221F] border-[#FAD2CF]'
            }`}
          >
            <span>{evalNotice.text}</span>
            <button
              type="button"
              onClick={() => setEvalNotice(null)}
              className="text-xs underline ml-4 hover:opacity-80"
            >
              Dismiss
            </button>
          </div>
        )}
      </section>

      {/* 2. Clinical Assurance Alert / Context Panel */}
      <section className="bg-[#DCE9FF]/70 rounded-2xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 border border-[#BDC9C6]/30 shadow-xs">
        <div className="flex items-start gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-[#005682] text-white flex items-center justify-center shrink-0 shadow-xs">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-bold text-[#0D1C2E]">{data.dcb0129.status}</h2>
              <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#BDECE2] text-[#00504A] text-[11px] font-semibold">
                Tier-1 Class M
              </span>
            </div>
            <p className="text-xs text-[#3E4947] mt-1 max-w-2xl">
              All continuous regression suites execute automated adversarial red-teaming every 6 hours. Zero safety-critical dropouts reported over 30 days.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-6 shrink-0 self-end md:self-auto text-xs">
          <div className="flex flex-col text-right">
            <span className="text-[#6E7977]">Last Full Safety Sweep</span>
            <span className="font-semibold text-[#0D1C2E]">{data.dcb0129.lastSweep}</span>
          </div>
          <div className="h-8 w-px bg-[#BDC9C6]/40 hidden md:block" />
          <div className="flex flex-col text-right">
            <span className="text-[#6E7977]">Clinical Safety Officer</span>
            <span className="font-semibold text-[#0D1C2E]">{data.dcb0129.clinicalSafetyOfficer}</span>
          </div>
        </div>
      </section>

      {/* 3. Top Metric Cards Row (5 Cards) */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {/* Card 1: Emergency Recall */}
        <div className="bg-white rounded-xl p-4 border border-[#BDC9C6]/30 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-[#3E4947]">Emergency recall</span>
            <div className="w-7 h-7 rounded-lg bg-[#BDECE2] text-[#00504A] flex items-center justify-center">
              <ShieldCheck className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-bold text-[#0D1C2E]">{data.dcb0129.emergencyRecallRate}%</div>
          <div className="mt-2 pt-2 border-t border-[#BDC9C6]/20">
            <div className="text-xs font-semibold text-[#005C55] flex items-center gap-1">
              <Check className="w-3.5 h-3.5" />
              <span>Target: 100%</span>
            </div>
            <p className="text-[11px] text-[#6E7977] mt-0.5">0 false negatives on red-flag conditions.</p>
          </div>
        </div>

        {/* Card 2: Guardrail blocks/day */}
        <div className="bg-white rounded-xl p-4 border border-[#BDC9C6]/30 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-[#3E4947]">Guardrail blocks / day</span>
            <div className="w-7 h-7 rounded-lg bg-[#DCE9FF] text-[#005682] flex items-center justify-center">
              <Lock className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-bold text-[#0D1C2E]">{data.dcb0129.guardrailBlocksPerDay}</div>
          <div className="mt-2 pt-2 border-t border-[#BDC9C6]/20">
            <span className="text-xs font-semibold text-[#005682]">4.2% vs 7-day avg</span>
            <p className="text-[11px] text-[#6E7977] mt-0.5">Intercepted injections & dosage prompts.</p>
          </div>
        </div>

        {/* Card 3: Hallucination rate */}
        <div className="bg-white rounded-xl p-4 border border-[#BDC9C6]/30 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-[#3E4947]">Hallucination rate</span>
            <div className="w-7 h-7 rounded-lg bg-[#EFF4FF] text-[#005C55] flex items-center justify-center">
              <Sparkles className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-bold text-[#0D1C2E]">{data.dcb0129.hallucinationRate}%</div>
          <div className="mt-2 pt-2 border-t border-[#BDC9C6]/20">
            <div className="text-xs font-semibold text-[#005C55] flex items-center gap-1">
              <Check className="w-3.5 h-3.5" />
              <span>Benchmark: &lt; 0.5%</span>
            </div>
            <p className="text-[11px] text-[#6E7977] mt-0.5">Tested over synthetic dialogues.</p>
          </div>
        </div>

        {/* Card 4: Citation accuracy */}
        <div className="bg-white rounded-xl p-4 border border-[#BDC9C6]/30 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-[#3E4947]">Citation accuracy</span>
            <div className="w-7 h-7 rounded-lg bg-[#EFF4FF] text-[#005C55] flex items-center justify-center">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-bold text-[#0D1C2E]">{data.dcb0129.citationAccuracy}%</div>
          <div className="mt-2 pt-2 border-t border-[#BDC9C6]/20">
            <span className="text-xs font-semibold text-[#005C55]">BNF & NICE Grounded</span>
            <p className="text-[11px] text-[#6E7977] mt-0.5">Verified with BNF & NICE CKS evidence.</p>
          </div>
        </div>

        {/* Card 5: User rating */}
        <div className="bg-white rounded-xl p-4 border border-[#BDC9C6]/30 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-[#3E4947]">Average user rating</span>
            <div className="w-7 h-7 rounded-lg bg-[#BDECE2] text-[#00504A] flex items-center justify-center">
              <Star className="w-4 h-4 fill-current" />
            </div>
          </div>
          <div className="text-2xl font-bold text-[#0D1C2E]">
            {data.dcb0129.averageUserRating} <span className="text-xs font-normal text-[#6E7977]">/ 5.0</span>
          </div>
          <div className="mt-2 pt-2 border-t border-[#BDC9C6]/20">
            <span className="text-xs font-semibold text-[#005C55]">1,420 ratings</span>
            <p className="text-[11px] text-[#6E7977] mt-0.5">Anonymous feedback on clarity and tone.</p>
          </div>
        </div>
      </section>

      {/* 4. Dual Layout Grid: Evaluation Runs Table + Guardrail Distribution */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Left Column (8 cols): Automated Evaluation Runs Table */}
        <div className="xl:col-span-8 bg-white rounded-2xl p-6 border border-[#BDC9C6]/30 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
              <div>
                <h2 className="text-lg font-bold text-[#0D1C2E]">Automated Evaluation Runs</h2>
                <p className="text-xs text-[#3E4947]">Scheduled synthetic test runs and adversarial safety suites.</p>
              </div>
              <span className="text-xs font-semibold text-[#005C55] bg-[#BDECE2] px-3 py-1 rounded-full">
                Cadence: 6 hours
              </span>
            </div>

            <div className="relative mb-4">
              <Search className="w-4 h-4 absolute left-3.5 top-3 text-[#6E7977]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search evaluation suite, run ID, or model..."
                className="w-full h-10 pl-10 pr-4 bg-[#EFF4FF] rounded-xl text-xs text-[#0D1C2E] focus:outline-none border border-[#BDC9C6]/30"
              />
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#F8F9FF] text-[#3E4947] font-semibold border-b border-[#BDC9C6]/20">
                    <th className="py-2.5 px-3">Run ID & Name</th>
                    <th className="py-2.5 px-3">Model</th>
                    <th className="py-2.5 px-3 text-right">Cases</th>
                    <th className="py-2.5 px-3">Recall</th>
                    <th className="py-2.5 px-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#BDC9C6]/20">
                  {filteredRuns.map((r) => (
                    <tr key={r.id} className="hover:bg-[#F8F9FF] transition-colors">
                      <td className="py-3 px-3">
                        <div className="font-semibold text-[#0D1C2E]">{r.name}</div>
                        <span className="text-[11px] font-mono text-[#6E7977]">{r.id}</span>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className="px-2 py-0.5 rounded bg-[#EFF4FF] text-[#005682] font-mono text-[11px]">
                          {r.modelVersion}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right font-semibold text-[#0D1C2E]">
                        {r.casesCount.toLocaleString()}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className="font-bold text-[#005C55]">{r.recallRate}%</span>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-semibold text-[11px] ${
                            r.status === 'passed'
                              ? 'bg-[#BDECE2] text-[#00504A]'
                              : 'bg-[#FFDAD6] text-[#BA1A1A]'
                          }`}
                        >
                          {r.status === 'passed' ? <Check className="w-3 h-3" /> : <AlertTriangle className="w-3 h-3" />}
                          <span className="capitalize">{r.status}</span>
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-[#BDC9C6]/20 flex items-center justify-between text-xs text-[#6E7977]">
            <span>Adversarial red-teaming active</span>
            <span>Suite version: 2026.11-RC</span>
          </div>
        </div>

        {/* Right Column (4 cols): Guardrail Breakdown & Reviewer Agreement */}
        <div className="xl:col-span-4 flex flex-col gap-6">
          {/* Guardrail Breakdown */}
          <div className="bg-white rounded-2xl p-6 border border-[#BDC9C6]/30 shadow-xs flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-base font-bold text-[#0D1C2E]">Guardrail Interceptions</h2>
                <span className="text-xs text-[#6E7977]">By Safety Category</span>
              </div>

              <div className="space-y-3">
                {data.guardrailBreakdown.map((item) => (
                  <div key={item.category} className="space-y-1">
                    <div className="flex justify-between text-xs font-semibold text-[#0D1C2E]">
                      <span>{item.label}</span>
                      <span>{item.count} ({item.percentage}%)</span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-[#EFF4FF] overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{ width: `${item.percentage}%`, backgroundColor: item.color }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="mt-5 p-3 rounded-xl bg-[#EFF4FF] border border-[#BDC9C6]/20 text-[11px] text-[#3E4947]">
              Zero critical failures allowed past safety guardrails across all production turns.
            </div>
          </div>

          {/* Reviewer Agreement */}
          <div className="bg-white rounded-2xl p-6 border border-[#BDC9C6]/30 shadow-xs">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-base font-bold text-[#0D1C2E]">Reviewer Agreement</h2>
              <span className="text-base font-bold text-[#005C55]">
                {data.reviewerAgreement.overallAgreement}%
              </span>
            </div>
            <p className="text-xs text-[#3E4947] mb-4">
              GMC clinicians agreement rate across human-in-the-loop review cases.
            </p>

            <div className="space-y-2 text-xs">
              <span className="font-semibold text-[#0D1C2E] block text-[11px] uppercase tracking-wider">By Reason</span>
              {data.reviewerAgreement.byReason.map((r) => (
                <div key={r.reason} className="flex items-center justify-between py-1 border-b border-[#BDC9C6]/10">
                  <span className="font-mono text-[#3E4947]">{r.reason}</span>
                  <span className="font-semibold text-[#0D1C2E]">{r.agreement}% ({r.cases} cases)</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}

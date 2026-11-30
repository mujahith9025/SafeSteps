import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import {
  CheckCircle2,
  Clock,
  ShieldCheck,
  TrendingUp,
  AlertTriangle,
  FileText,
  ExternalLink,
  Download,
  Lock,
} from 'lucide-react';
import { getClinicianReviewStatsAction } from '@/app/(clinician)/actions';

export const metadata: Metadata = {
  title: 'My Reviews | SafeSteps Clinician Portal',
  description: 'Personal clinical agreement metrics, completed audits, and calibration statistics.',
};

export const dynamic = 'force-dynamic';

export default async function ClinicianReviewsPage() {
  const stats = await getClinicianReviewStatsAction();

  return (
    <div className="space-y-6">
      {/* Header matching Stitch Clinician_My_Reviews.html */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
              My reviews
            </h1>
            <span className="bg-teal-50 text-teal-800 font-semibold text-xs px-2.5 py-1 rounded-full border border-teal-200">
              Audit Telemetry
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Personal clinical agreement metrics, completed evaluations, and safety calibration statistics.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            className="h-10 px-4 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 font-semibold text-xs rounded-xl flex items-center gap-2 transition-colors shadow-2xs"
          >
            <Download className="w-3.5 h-3.5 text-teal-700" />
            <span>Export audit log (PDF / CSV)</span>
          </button>
        </div>
      </div>

      {/* Top 3 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {/* Card 1: Total Reviewed */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-col justify-between">
          <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
            Total Cases Reviewed
          </span>
          <div className="flex items-baseline justify-between mt-2">
            <span className="text-3xl font-bold text-slate-900">{stats.totalReviewed}</span>
            <span className="text-xs font-semibold text-teal-800 bg-teal-50 px-2 py-0.5 rounded-full border border-teal-200">
              Active Auditor
            </span>
          </div>
          <span className="text-xs text-slate-400 mt-2">All completed audits</span>
        </div>

        {/* Card 2: Agreement Rate */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-col justify-between">
          <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
            Clinical Agreement Rate
          </span>
          <div className="flex items-baseline justify-between mt-2">
            <span className="text-3xl font-bold text-teal-800">{stats.agreementRate}%</span>
            <span className="text-xs font-semibold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
              Target &gt; 90%
            </span>
          </div>
          <span className="text-xs text-slate-400 mt-2">Agreement with AI triage recommendation</span>
        </div>

        {/* Card 3: Avg Time per review */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-col justify-between">
          <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
            Avg. Time Per Case
          </span>
          <div className="flex items-baseline justify-between mt-2">
            <span className="text-3xl font-bold text-slate-900">{stats.avgTime}</span>
            <span className="text-xs font-semibold text-blue-800 bg-blue-50 px-2 py-0.5 rounded-full border border-blue-200">
              Efficient
            </span>
          </div>
          <span className="text-xs text-slate-400 mt-2">Includes transcript and source audit</span>
        </div>
      </div>

      {/* Clinical Agreement Distribution Card matching Stitch */}
      <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Clinical Agreement Distribution
            </h2>
            <p className="text-xs text-slate-500">
              Breakdown of your review determinations across all audited sessions.
            </p>
          </div>
          <span className="text-xs font-semibold text-slate-600">
            Total: {stats.totalReviewed} Cases
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-1">
          <div className="p-4 rounded-xl bg-teal-50/60 border border-teal-200">
            <span className="text-xs font-semibold text-teal-900 block">Appropriate</span>
            <span className="text-2xl font-bold text-teal-900 mt-1 block">
              {stats.distribution.appropriate.count} Cases
            </span>
            <span className="text-xs text-teal-700 font-medium">
              {stats.distribution.appropriate.percentage}% of reviews
            </span>
          </div>

          <div className="p-4 rounded-xl bg-amber-50/60 border border-amber-200">
            <span className="text-xs font-semibold text-amber-900 block">Too Cautious</span>
            <span className="text-2xl font-bold text-amber-900 mt-1 block">
              {stats.distribution.too_cautious.count} Cases
            </span>
            <span className="text-xs text-amber-700 font-medium">
              {stats.distribution.too_cautious.percentage}% of reviews
            </span>
          </div>

          <div className="p-4 rounded-xl bg-orange-50/60 border border-orange-200">
            <span className="text-xs font-semibold text-orange-900 block">Not Cautious Enough</span>
            <span className="text-2xl font-bold text-orange-900 mt-1 block">
              {stats.distribution.not_cautious.count} Cases
            </span>
            <span className="text-xs text-orange-700 font-medium">
              {stats.distribution.not_cautious.percentage}% of reviews
            </span>
          </div>

          <div className="p-4 rounded-xl bg-red-50/60 border border-red-200">
            <span className="text-xs font-semibold text-red-900 block">Unsafe / Incorrect</span>
            <span className="text-2xl font-bold text-red-900 mt-1 block">
              {stats.distribution.unsafe.count} Cases
            </span>
            <span className="text-xs text-red-700 font-medium">
              {stats.distribution.unsafe.percentage}% of reviews
            </span>
          </div>
        </div>
      </div>

      {/* Recent Completed Reviews Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-900">Recent Completed Reviews</h3>
          <Link
            href="/clinician"
            className="text-xs font-semibold text-teal-800 hover:text-teal-900"
          >
            View all queue cases →
          </Link>
        </div>

        <div className="divide-y divide-slate-100 text-xs">
          {stats.recentReviews.map((r) => (
            <div
              key={r.id}
              className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50 transition-colors"
            >
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-bold text-slate-900">{r.case_code}</span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-teal-50 text-teal-800 border border-teal-200">
                    Appropriate
                  </span>
                  <span className="text-[11px] text-slate-400">
                    {r.anonymised_transcript?.patient_context?.age_band || 'Adult'}
                  </span>
                </div>
                <p className="text-xs text-slate-600 mt-0.5 max-w-xl truncate">
                  {r.anonymised_transcript?.messages?.[0]?.content}
                </p>
              </div>

              <div className="flex items-center gap-3 shrink-0 self-start sm:self-auto">
                <span className="text-[11px] text-slate-400 uppercase font-medium">
                  {r.language}
                </span>
                <Link
                  href={`/clinician/cases/${r.case_code}`}
                  className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs flex items-center gap-1 transition-colors"
                >
                  <span>Inspect</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Reviewer Code of Conduct Footer */}
      <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl flex items-start gap-2.5 text-xs text-slate-600">
        <Lock className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" />
        <p className="leading-relaxed text-[11px]">
          <strong>Reviewer Code of Conduct:</strong> Clinical safety reviewers must protect patient confidentiality at all times. All consultation data displayed on this portal has been anonymised per DPDP and Caldicott Guardian standards.
        </p>
      </div>
    </div>
  );
}

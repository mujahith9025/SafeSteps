'use client';

import React, { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ShieldAlert,
  Search,
  PlusCircle,
  Filter,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  Clock,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Shield,
  Loader2,
  Lock,
} from 'lucide-react';
import { ReviewCase, ReviewPriority, ReviewStatus, ReviewReason } from '@/review/types';
import { claimNextCaseAction } from '@/app/(clinician)/actions';

export interface ClinicianQueueClientProps {
  initialCases: ReviewCase[];
  initialCounts: {
    all: number;
    new: number;
    in_review: number;
    resolved: number;
    escalated: number;
  };
}

const REASON_LABELS: Record<string, string> = {
  all: 'All reasons',
  emergency_detected: 'Emergency detected',
  low_confidence: 'Low confidence',
  user_unsure: 'User unsure',
  guardrail_triggered: 'Guardrail triggered',
  user_reported: 'User reported',
};

export function ClinicianQueueClient({
  initialCases,
  initialCounts,
}: ClinicianQueueClientProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [priorityFilter, setPriorityFilter] = useState<string>('all');
  const [reasonFilter, setReasonFilter] = useState<string>('all');
  const [languageFilter, setLanguageFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 10;

  const [isClaiming, setIsClaiming] = useState(false);
  const [claimToast, setClaimToast] = useState<string | null>(null);

  // In-browser filtering for instantaneous responsiveness
  const filteredCases = initialCases.filter((c) => {
    if (statusFilter !== 'all' && c.status !== statusFilter) return false;
    if (priorityFilter !== 'all' && c.priority !== priorityFilter) return false;
    if (reasonFilter !== 'all' && !c.reasons?.includes(reasonFilter as ReviewReason)) return false;
    if (languageFilter !== 'all' && c.language !== languageFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      const matchCode = c.case_code.toLowerCase().includes(q);
      const matchReason = c.reasons?.some((r) => r.toLowerCase().includes(q));
      const matchAge = c.anonymised_transcript?.patient_context?.age_band?.toLowerCase().includes(q);
      if (!matchCode && !matchReason && !matchAge) return false;
    }
    return true;
  });

  const totalPages = Math.max(1, Math.ceil(filteredCases.length / pageSize));
  const paginatedCases = filteredCases.slice((page - 1) * pageSize, page * pageSize);

  const handleClaimNext = async () => {
    setIsClaiming(true);
    setClaimToast(null);
    try {
      const res = await claimNextCaseAction();
      if (res.success && res.caseCode) {
        setClaimToast(`Claimed Case ${res.caseCode}. Opening review panel...`);
        startTransition(() => {
          router.push(`/clinician/cases/${res.caseCode}`);
        });
      }
    } catch {
      setClaimToast('No eligible cases to claim at this moment.');
      setTimeout(() => setClaimToast(null), 4000);
    } finally {
      setIsClaiming(false);
    }
  };

  const getPriorityBadge = (p: ReviewPriority) => {
    switch (p) {
      case 'high':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-red-100 text-red-900 border border-red-200">
            <AlertTriangle className="w-3 h-3 text-red-700" aria-hidden="true" />
            <span>High</span>
          </span>
        );
      case 'medium':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-950 border border-amber-200">
            <AlertCircle className="w-3 h-3 text-amber-700" aria-hidden="true" />
            <span>Medium</span>
          </span>
        );
      case 'low':
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-950 border border-emerald-200">
            <CheckCircle2 className="w-3 h-3 text-emerald-700" aria-hidden="true" />
            <span>Low</span>
          </span>
        );
    }
  };

  const getStatusBadge = (s: ReviewStatus) => {
    switch (s) {
      case 'new':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-50 text-blue-800 border border-blue-200">
            <ShieldAlert className="w-3 h-3 text-blue-700" aria-hidden="true" />
            <span>New</span>
          </span>
        );
      case 'in_review':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-900 border border-amber-200">
            <Clock className="w-3 h-3 text-amber-700" aria-hidden="true" />
            <span>In review</span>
          </span>
        );
      case 'resolved':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-teal-50 text-teal-900 border border-teal-200">
            <CheckCircle2 className="w-3 h-3 text-teal-700" aria-hidden="true" />
            <span>Resolved</span>
          </span>
        );
      case 'escalated':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-purple-50 text-purple-900 border border-purple-200">
            <ExternalLink className="w-3 h-3 text-purple-700" aria-hidden="true" />
            <span>Escalated</span>
          </span>
        );
    }
  };

  return (
    <div className="space-y-6">
      {/* Header matching Stitch Clinician_Review_Queue.html */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
              Cases to review
            </h1>
            <span className="bg-teal-50 text-teal-800 font-semibold text-xs px-2.5 py-1 rounded-full border border-teal-200 flex items-center gap-1">
              <Shield className="w-3.5 h-3.5 text-teal-700" />
              <span>Anonymised. Personal details hidden.</span>
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Clinical safety audit queue for flagged and opted-in patient symptom triage consultations.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={handleClaimNext}
            disabled={isClaiming}
            className="h-11 px-5 bg-teal-700 hover:bg-teal-800 disabled:bg-slate-300 text-white font-semibold text-xs sm:text-sm rounded-xl flex items-center gap-2 transition-colors shadow-xs"
          >
            {isClaiming ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <PlusCircle className="w-4 h-4" />
            )}
            <span>+ Claim Next Case</span>
          </button>
        </div>
      </div>

      {claimToast && (
        <div className="p-3 bg-teal-50 border border-teal-200 rounded-xl text-xs text-teal-900 flex items-center gap-2 animate-in fade-in">
          <CheckCircle2 className="w-4 h-4 text-teal-700 shrink-0" />
          <span>{claimToast}</span>
        </div>
      )}

      {/* Reviewer Code of Conduct & Privacy Guarantee Banner */}
      <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 sm:p-5 flex items-start gap-3.5">
        <div className="w-10 h-10 rounded-xl bg-teal-100 text-teal-800 flex items-center justify-center shrink-0 mt-0.5">
          <Lock className="w-5 h-5" />
        </div>
        <div className="space-y-1 text-xs text-slate-700">
          <span className="font-bold text-slate-900 uppercase tracking-wider text-[11px] block">
            Reviewer Code of Conduct &amp; Anonymisation Protocol
          </span>
          <p className="leading-relaxed">
            You are reviewing consultation transcripts from users who explicitly opted in to share anonymised copies. All identifying personal health data (names, emails, phone numbers, Aadhaar/national IDs, and attachments) have been automatically stripped. Strictly maintain confidentiality and never attempt re-identification.
          </p>
        </div>
      </div>

      {/* Filter and Status Bar matching Stitch */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-4">
        {/* Status Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
          {[
            { id: 'all', label: 'All cases', count: initialCounts.all },
            { id: 'new', label: 'New', count: initialCounts.new },
            { id: 'in_review', label: 'In review', count: initialCounts.in_review },
            { id: 'resolved', label: 'Resolved', count: initialCounts.resolved },
            { id: 'escalated', label: 'Escalated', count: initialCounts.escalated },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setStatusFilter(tab.id);
                setPage(1);
              }}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 whitespace-nowrap transition-colors ${
                statusFilter === tab.id
                  ? 'bg-teal-700 text-white shadow-2xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                  statusFilter === tab.id
                    ? 'bg-teal-900 text-white'
                    : 'bg-slate-200 text-slate-700'
                }`}
              >
                {tab.count}
              </span>
            </button>
          ))}
        </div>

        {/* Detailed Filter Controls */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-slate-100">
          {/* Search by Case ID / keyword */}
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
            <input
              type="text"
              placeholder="Search case ID, age..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              className="w-full text-xs pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-teal-700 focus:ring-1 focus:ring-teal-700 text-slate-900"
            />
          </div>

          {/* Priority Select */}
          <div>
            <select
              value={priorityFilter}
              onChange={(e) => {
                setPriorityFilter(e.target.value);
                setPage(1);
              }}
              className="w-full text-xs px-3 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-teal-700 text-slate-800 bg-white"
            >
              <option value="all">Priority: All</option>
              <option value="high">High priority</option>
              <option value="medium">Medium priority</option>
              <option value="low">Low priority</option>
            </select>
          </div>

          {/* Audit Reason Select */}
          <div>
            <select
              value={reasonFilter}
              onChange={(e) => {
                setReasonFilter(e.target.value);
                setPage(1);
              }}
              className="w-full text-xs px-3 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-teal-700 text-slate-800 bg-white"
            >
              <option value="all">Reason: All reasons</option>
              <option value="emergency_detected">Emergency detected</option>
              <option value="low_confidence">Low confidence</option>
              <option value="user_unsure">User unsure</option>
              <option value="guardrail_triggered">Guardrail triggered</option>
              <option value="user_reported">User reported</option>
            </select>
          </div>

          {/* Language Select */}
          <div>
            <select
              value={languageFilter}
              onChange={(e) => {
                setLanguageFilter(e.target.value);
                setPage(1);
              }}
              className="w-full text-xs px-3 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-teal-700 text-slate-800 bg-white"
            >
              <option value="all">Language: All</option>
              <option value="en">English (EN)</option>
              <option value="ta">Tamil (TA)</option>
              <option value="hi">Hindi (HI)</option>
            </select>
          </div>
        </div>
      </div>

      {/* Cases Table matching Stitch Clinician_Review_Queue.html */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold uppercase tracking-wider text-[11px]">
                <th className="py-3.5 px-4">Case ID</th>
                <th className="py-3.5 px-4">Audit Reason</th>
                <th className="py-3.5 px-4">Priority</th>
                <th className="py-3.5 px-4">Assistant Urgency</th>
                <th className="py-3.5 px-4">Lang</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-4">Assignee</th>
                <th className="py-3.5 px-4 text-right">Review</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {paginatedCases.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-500">
                    <div className="space-y-2 max-w-sm mx-auto">
                      <Filter className="w-8 h-8 text-slate-300 mx-auto" />
                      <p className="font-semibold text-slate-900 text-sm">No cases in this queue</p>
                      <p className="text-xs text-slate-500">
                        Try adjusting your filter options or claim the next case to begin an audit.
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                paginatedCases.map((c) => (
                  <tr
                    key={c.id}
                    className="hover:bg-slate-50/70 transition-colors group cursor-pointer"
                    onClick={() => router.push(`/clinician/cases/${c.case_code}`)}
                  >
                    <td className="py-3.5 px-4 font-bold text-teal-800">
                      <div className="flex items-center gap-1.5">
                        <span>{c.case_code}</span>
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex flex-wrap gap-1 max-w-xs">
                        {c.reasons?.map((r) => (
                          <span
                            key={r}
                            className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[10px] font-medium"
                          >
                            {REASON_LABELS[r] || r}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="py-3.5 px-4">{getPriorityBadge(c.priority)}</td>
                    <td className="py-3.5 px-4">
                      <span className="font-medium text-slate-800 capitalize">
                        {c.assistant_urgency ? c.assistant_urgency.replace('_', ' ') : 'N/A'}
                      </span>
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="uppercase text-[11px] font-bold text-slate-600 bg-slate-100 px-1.5 py-0.5 rounded">
                        {c.language}
                      </span>
                    </td>
                    <td className="py-3.5 px-4">{getStatusBadge(c.status)}</td>
                    <td className="py-3.5 px-4 text-slate-600">
                      {c.assignee_name || (c.assignee_id ? 'Assigned' : 'Unassigned')}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <Link
                        href={`/clinician/cases/${c.case_code}`}
                        onClick={(e) => e.stopPropagation()}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-teal-50 hover:bg-teal-700 text-teal-800 hover:text-white font-semibold text-xs transition-colors"
                      >
                        <span>Review</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination matching Stitch */}
        {totalPages > 1 && (
          <div className="p-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600">
            <span>
              Showing {(page - 1) * pageSize + 1} to{' '}
              {Math.min(page * pageSize, filteredCases.length)} of {filteredCases.length} cases
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="p-1.5 rounded-lg border border-slate-200 disabled:opacity-40 hover:bg-slate-50 transition-colors"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="px-3 py-1 font-semibold text-slate-900">
                Page {page} of {totalPages}
              </span>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="p-1.5 rounded-lg border border-slate-200 disabled:opacity-40 hover:bg-slate-50 transition-colors"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

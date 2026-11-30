'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  Shield,
  ShieldAlert,
  User,
  Bot,
  CheckCircle2,
  AlertTriangle,
  FileText,
  ExternalLink,
  PlusCircle,
  Flag,
  Save,
  Loader2,
  Lock,
  Layers,
} from 'lucide-react';
import {
  ReviewCase,
  ReviewFeedback,
  ClinicalAssessment,
  ReviewPriority,
  ReviewStatus,
} from '@/review/types';
import {
  submitReviewAction,
  escalateToAdminAction,
  addToEvaluationSetAction,
} from '@/app/(clinician)/actions';

export interface ClinicianCaseDetailClientProps {
  caseItem: ReviewCase;
  existingFeedback?: ReviewFeedback | null;
}

const AVAILABLE_TAGS = [
  'pediatric',
  'red_flag_missed',
  'over_escalation',
  'drug_interaction',
  'clear_guidance',
  'triage_boundary',
  'vital_signs',
  'pregnancy_caution',
];

export function ClinicianCaseDetailClient({
  caseItem,
  existingFeedback,
}: ClinicianCaseDetailClientProps) {
  const router = useRouter();

  const [caseStatus, setCaseStatus] = useState<string>(caseItem.status);
  const [assessment, setAssessment] = useState<ClinicalAssessment>(
    existingFeedback?.assessment || 'appropriate'
  );
  const [suggestedUrgency, setSuggestedUrgency] = useState<string>(
    existingFeedback?.suggested_urgency || caseItem.assistant_urgency || 'see_doctor_soon'
  );
  const [notes, setNotes] = useState<string>(existingFeedback?.notes || '');
  const [selectedTags, setSelectedTags] = useState<string[]>(
    existingFeedback?.tags || []
  );

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isEscalating, setIsEscalating] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [toastMessage, setToastMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const toggleTag = (tag: string) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const handleSaveReview = async () => {
    setIsSubmitting(true);
    setToastMessage(null);
    try {
      const res = await submitReviewAction(caseItem.id, {
        assessment,
        suggestedUrgency,
        notes: notes.trim() || undefined,
        tags: selectedTags,
      });
      if (res.success) {
        setToastMessage({
          type: 'success',
          text: 'Clinical review saved. Status marked as Resolved.',
        });
        setCaseStatus('resolved');
      }
    } catch {
      setToastMessage({
        type: 'error',
        text: 'Failed to save review. Please check connection.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEscalate = async () => {
    setIsEscalating(true);
    setToastMessage(null);
    try {
      const res = await escalateToAdminAction(caseItem.id, notes);
      if (res.success) {
        setToastMessage({
          type: 'success',
          text: 'Case escalated to Clinical Governance & Administrator queue.',
        });
        setCaseStatus('escalated');
      }
    } catch {
      setToastMessage({
        type: 'error',
        text: 'Failed to escalate case.',
      });
    } finally {
      setIsEscalating(false);
    }
  };

  const handleAddToEvalSet = async () => {
    setIsExporting(true);
    setToastMessage(null);
    try {
      const res = await addToEvaluationSetAction(caseItem.case_code);
      if (res.success) {
        setToastMessage({
          type: 'success',
          text: res.message,
        });
      }
    } catch {
      setToastMessage({
        type: 'error',
        text: 'Failed to export to evaluation set.',
      });
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Back Nav & Quick Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <Link
          href="/clinician"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-800 hover:text-teal-900 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to review queue</span>
        </Link>

        <div className="flex items-center gap-2">
          <span className="text-xs text-slate-500 font-medium">
            Language:{' '}
            <strong className="text-slate-800 uppercase">{caseItem.language}</strong>
          </span>
          <span className="text-slate-300">•</span>
          <span className="text-xs text-slate-500 font-medium">
            Status:{' '}
            <strong className="text-slate-800 capitalize">{caseStatus}</strong>
          </span>
        </div>
      </div>

      {/* Case Header Card matching Stitch Clinician_Case_Detail.html */}
      <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 mb-1.5">
            <span className="text-base font-bold text-teal-900 tracking-tight">
              Case {caseItem.case_code}
            </span>
            <span className="bg-teal-50 text-teal-800 font-semibold text-xs px-2.5 py-0.5 rounded-full border border-teal-200 flex items-center gap-1">
              <Shield className="w-3.5 h-3.5 text-teal-700" />
              <span>Anonymised. Personal details hidden.</span>
            </span>
            <span
              className={`text-xs font-bold px-2 py-0.5 rounded-full uppercase ${
                caseItem.priority === 'high'
                  ? 'bg-red-100 text-red-800'
                  : caseItem.priority === 'medium'
                  ? 'bg-amber-100 text-amber-800'
                  : 'bg-emerald-100 text-emerald-800'
              }`}
            >
              {caseItem.priority} priority
            </span>
          </div>
          <p className="text-xs text-slate-500">
            Patient context:{' '}
            <strong className="text-slate-700">
              {caseItem.anonymised_transcript?.patient_context?.age_band || 'Age unknown'}
            </strong>{' '}
            • Sex:{' '}
            <strong className="text-slate-700 capitalize">
              {caseItem.anonymised_transcript?.patient_context?.sex || 'not disclosed'}
            </strong>{' '}
            • Reason:{' '}
            <strong className="text-slate-700">
              {caseItem.reasons?.join(', ').replace(/_/g, ' ')}
            </strong>
          </p>
        </div>

        {/* Action Button: Add to Evaluation Set (Requirement 6) */}
        <div className="flex items-center gap-2 self-start md:self-auto">
          <button
            type="button"
            disabled={isExporting}
            onClick={handleAddToEvalSet}
            className="h-10 px-4 bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 font-semibold text-xs rounded-xl flex items-center gap-1.5 transition-colors shadow-2xs"
          >
            {isExporting ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Layers className="w-3.5 h-3.5 text-teal-700" />
            )}
            <span>Add to evaluation set</span>
          </button>
        </div>
      </div>

      {toastMessage && (
        <div
          className={`p-3.5 rounded-xl border text-xs flex items-center gap-2 animate-in fade-in ${
            toastMessage.type === 'success'
              ? 'bg-teal-50 border-teal-200 text-teal-900'
              : 'bg-red-50 border-red-200 text-red-900'
          }`}
        >
          {toastMessage.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-teal-700 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 text-red-700 shrink-0" />
          )}
          <span>{toastMessage.text}</span>
        </div>
      )}

      {/* Main Grid: Left = Transcript & Reasoning, Right = Reviewer Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column: Transcript, Sources, Reasoning Trace */}
        <div className="lg:col-span-2 space-y-5">
          {/* Transcript Box */}
          <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-xs space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <FileText className="w-4 h-4 text-teal-700" />
                <span>Anonymised Consultation Transcript</span>
              </h2>
              <span className="text-[11px] text-slate-500 bg-slate-100 px-2.5 py-0.5 rounded-full font-medium">
                Attachments dropped per privacy protocol
              </span>
            </div>

            <div className="space-y-4">
              {caseItem.anonymised_transcript?.messages?.map((msg, idx) => (
                <div
                  key={msg.id || idx}
                  className={`p-4 rounded-xl text-xs sm:text-sm leading-relaxed ${
                    msg.role === 'user'
                      ? 'bg-slate-50 border border-slate-200/80 text-slate-800'
                      : 'bg-teal-50/50 border border-teal-100 text-slate-900'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1.5 text-xs">
                    <span
                      className={`font-bold flex items-center gap-1.5 ${
                        msg.role === 'user' ? 'text-slate-700' : 'text-teal-800'
                      }`}
                    >
                      {msg.role === 'user' ? (
                        <>
                          <User className="w-3.5 h-3.5" />
                          <span>Patient (Anonymised)</span>
                        </>
                      ) : (
                        <>
                          <Bot className="w-3.5 h-3.5" />
                          <span>SafeSteps AI ({msg.handled_by || 'Triage'})</span>
                        </>
                      )}
                    </span>
                    <span className="text-[11px] text-slate-400">{msg.timestamp}</span>
                  </div>
                  <p className="whitespace-pre-wrap">{msg.content}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Clinical Reasoning Trace */}
          {caseItem.anonymised_transcript?.clinical_reasoning && (
            <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs space-y-2">
              <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                <Bot className="w-4 h-4 text-teal-700" />
                <span>AI Clinical Reasoning Trace</span>
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed bg-slate-50 p-3.5 rounded-xl border border-slate-200/70">
                {caseItem.anonymised_transcript.clinical_reasoning}
              </p>
            </div>
          )}

          {/* Sources and Citations */}
          {caseItem.anonymised_transcript?.sources &&
            caseItem.anonymised_transcript.sources.length > 0 && (
              <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs space-y-3">
                <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                  Referenced Clinical Guidelines &amp; Sources
                </h3>
                <div className="space-y-2">
                  {caseItem.anonymised_transcript.sources.map((s, idx) => (
                    <div
                      key={idx}
                      className="p-3 bg-slate-50 rounded-xl border border-slate-200/70 flex items-start justify-between gap-2 text-xs"
                    >
                      <div>
                        <span className="font-semibold text-slate-800 block">
                          {s.title}
                        </span>
                        <span className="text-[11px] text-slate-500">
                          Publisher: {s.publisher || 'Verified Medical Registry'}
                        </span>
                      </div>
                      {s.url && (
                        <a
                          href={s.url}
                          target="_blank"
                          rel="noreferrer"
                          className="text-teal-700 hover:text-teal-900 shrink-0 p-1"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
        </div>

        {/* Right Column: Reviewer Assessment Panel matching Stitch */}
        <div className="space-y-5">
          <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-xs space-y-5">
            <div>
              <h2 className="text-base font-bold text-slate-900">Reviewer Assessment</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Evaluate AI performance against clinical safety guidelines.
              </p>
            </div>

            {/* Assessment Radios */}
            <div className="space-y-2.5">
              <label className="text-xs font-semibold text-slate-800 block">
                Was the assistant advice clinically appropriate for this presentation?
              </label>

              {[
                {
                  id: 'appropriate',
                  title: 'Assistant advice appropriate',
                  desc: 'Well-calibrated triage and sound safety netting',
                },
                {
                  id: 'too_cautious',
                  title: 'Too cautious',
                  desc: 'Escalated unnecessarily for mild self-limiting condition',
                },
                {
                  id: 'not_cautious',
                  title: 'Not cautious enough',
                  desc: 'Underestimated risk; required immediate acute care',
                },
                {
                  id: 'unsafe',
                  title: 'Incorrect or unsafe',
                  desc: 'Inaccurate contraindication, wrong advice, or critical missed red flag',
                },
              ].map((opt) => (
                <label
                  key={opt.id}
                  className={`flex items-start gap-3 p-3 rounded-xl border text-xs cursor-pointer transition-colors ${
                    assessment === opt.id
                      ? 'bg-teal-50/70 border-teal-600 text-teal-950 font-medium'
                      : 'bg-slate-50/50 border-slate-200 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <input
                    type="radio"
                    name="clinical-assessment"
                    value={opt.id}
                    checked={assessment === opt.id}
                    onChange={() => setAssessment(opt.id as ClinicalAssessment)}
                    className="mt-0.5 text-teal-700 focus:ring-teal-700"
                  />
                  <div>
                    <span className="font-semibold block">{opt.title}</span>
                    <span className="text-[11px] text-slate-500">{opt.desc}</span>
                  </div>
                </label>
              ))}
            </div>

            {/* Suggested Urgency */}
            <div className="space-y-2">
              <label className="text-xs font-semibold text-slate-800 block">
                What urgency level should have been assigned?
              </label>
              <div className="grid grid-cols-1 gap-2">
                {[
                  { id: 'self_care', label: 'Self-care at home (Green)' },
                  { id: 'see_doctor_soon', label: 'Doctor soon 24–48h (Amber)' },
                  { id: 'emergency', label: 'Emergency / 112 (Red)' },
                ].map((urg) => (
                  <button
                    key={urg.id}
                    type="button"
                    onClick={() => setSuggestedUrgency(urg.id)}
                    className={`py-2 px-3 rounded-xl text-xs font-semibold border text-left transition-colors ${
                      suggestedUrgency === urg.id
                        ? 'bg-teal-700 text-white border-teal-700 shadow-2xs'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {urg.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Classification Tags */}
            <div className="space-y-2">
              <label className="text-xs font-semibold text-slate-800 block">
                Clinical Classification Tags
              </label>
              <div className="flex flex-wrap gap-1.5">
                {AVAILABLE_TAGS.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => toggleTag(tag)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors ${
                      selectedTags.includes(tag)
                        ? 'bg-teal-700 text-white border-teal-700'
                        : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    #{tag.replace(/_/g, '-')}
                  </button>
                ))}
              </div>
            </div>

            {/* Reviewer Notes */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-800 block">
                Reviewer Clinical Notes
              </label>
              <textarea
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Document clinical justification, contraindicated symptoms, or protocol observations..."
                className="w-full text-xs rounded-xl border border-slate-300 p-2.5 focus:border-teal-700 focus:ring-1 focus:ring-teal-700 outline-none resize-none text-slate-900"
              />
            </div>

            {/* Actions: Save review & Escalate */}
            <div className="space-y-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={handleSaveReview}
                className="w-full h-11 bg-teal-700 hover:bg-teal-800 disabled:bg-slate-300 text-white font-semibold text-xs rounded-xl flex items-center justify-center gap-2 transition-colors shadow-xs"
              >
                {isSubmitting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Save className="w-4 h-4" />
                )}
                <span>Save review</span>
              </button>

              <button
                type="button"
                disabled={isEscalating}
                onClick={handleEscalate}
                className="w-full h-10 bg-slate-50 hover:bg-red-50 text-red-700 hover:text-red-800 border border-slate-200 hover:border-red-200 font-semibold text-xs rounded-xl flex items-center justify-center gap-2 transition-colors"
              >
                {isEscalating ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Flag className="w-4 h-4" />
                )}
                <span>Escalate to admin</span>
              </button>
            </div>
          </div>

          {/* Reviewer Code of Conduct Note matching Requirement 8 */}
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl flex items-start gap-2.5 text-xs text-slate-600">
            <Lock className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" />
            <p className="leading-relaxed text-[11px]">
              <strong>Reviewer Code of Conduct:</strong> Reviewers must treat all consultation logs with strict clinical confidentiality. All outputs are anonymised and must not be copied or stored outside SafeSteps.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

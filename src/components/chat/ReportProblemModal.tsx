'use client';

import React, { useState } from 'react';
import { Flag, X, CheckCircle2, AlertTriangle, ShieldCheck, Loader2 } from 'lucide-react';
import { useModalA11y } from '@/hooks/useModalA11y';

export interface ReportProblemModalProps {
  isOpen: boolean;
  onClose: () => void;
  messageId?: string;
  conversationId?: string | null;
}

const REPORT_REASONS = [
  'Inaccurate or unsafe medical guidance',
  'Urgency level seems too high or too low',
  'Unclear, contradictory, or confusing answer',
  'Missed important symptoms I described',
  'Other clinical or safety concern',
];

export function ReportProblemModal({
  isOpen,
  onClose,
  messageId,
  conversationId,
}: ReportProblemModalProps) {
  const [selectedReason, setSelectedReason] = useState(REPORT_REASONS[0]);
  const [details, setDetails] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [isSuccess, setIsSuccess] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const modalRef = useModalA11y<HTMLDivElement>({
    isOpen,
    onClose,
    disabled: isSubmitting,
  });

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!conversationId) {
      setErrorMessage('Missing conversation context.');
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      const res = await fetch('/api/review/report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          conversationId,
          messageId,
          reason: selectedReason,
          details: details.trim() || undefined,
        }),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        setErrorMessage(data.error || 'Failed to submit report. Please try again.');
        setIsSubmitting(false);
        return;
      }

      setIsSuccess(true);
      setStatusMessage(
        data.message ||
          'Thank you. Your report has been submitted to the clinical safety review team.'
      );
      setTimeout(() => {
        onClose();
        setIsSuccess(false);
        setStatusMessage(null);
        setDetails('');
      }, 3000);
    } catch {
      setErrorMessage('A network error occurred. Please check your connection.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200"
      role="presentation"
    >
      <div
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="report-modal-title"
        className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-slate-200 space-y-4 focus:outline-none"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 pb-2 border-b border-slate-100">
          <div className="flex items-center gap-2.5 text-slate-900">
            <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center border border-amber-200 shrink-0">
              <Flag className="w-4 h-4" aria-hidden="true" />
            </div>
            <div>
              <h3 id="report-modal-title" className="font-bold text-base text-slate-900">
                Report a problem with this answer
              </h3>
              <p className="text-xs text-slate-500">
                Help our medical team improve triage safety and accuracy
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="w-11 h-11 min-h-[44px] min-w-[44px] flex items-center justify-center text-slate-400 hover:text-slate-600 rounded-xl hover:bg-slate-100 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Content */}
        {isSuccess ? (
          <div className="py-6 text-center space-y-3">
            <div className="w-12 h-12 rounded-full bg-teal-50 text-teal-700 flex items-center justify-center mx-auto border border-teal-200">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <p className="text-sm font-semibold text-slate-900">Report received</p>
            <p className="text-xs text-slate-600 max-w-xs mx-auto leading-relaxed">
              {statusMessage}
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {errorMessage && (
              <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{errorMessage}</span>
              </div>
            )}

            <div className="space-y-2">
              <label className="text-xs font-semibold text-slate-700 block">
                What was the issue with this response?
              </label>
              <div className="space-y-1.5">
                {REPORT_REASONS.map((r) => (
                  <label
                    key={r}
                    className={`flex items-center gap-2.5 p-2.5 rounded-xl border text-xs cursor-pointer transition-colors ${
                      selectedReason === r
                        ? 'bg-teal-50/70 border-teal-600 text-teal-950 font-medium'
                        : 'bg-slate-50/50 border-slate-200 text-slate-700 hover:bg-slate-100/70'
                    }`}
                  >
                    <input
                      type="radio"
                      name="report-reason"
                      value={r}
                      checked={selectedReason === r}
                      onChange={() => setSelectedReason(r)}
                      className="text-teal-700 focus:ring-teal-700 h-3.5 w-3.5"
                    />
                    <span>{r}</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="report-details" className="text-xs font-semibold text-slate-700 block">
                Additional context <span className="font-normal text-slate-400">(optional)</span>
              </label>
              <textarea
                id="report-details"
                rows={3}
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                maxLength={500}
                placeholder="Briefly describe what was inaccurate or unhelpful..."
                className="w-full text-xs rounded-xl border border-slate-300 p-2.5 focus:border-teal-700 focus:ring-1 focus:ring-teal-700 outline-none resize-none text-slate-900 placeholder:text-slate-400"
              />
            </div>

            {/* Privacy reassurance note */}
            <div className="p-2.5 bg-slate-50 border border-slate-200/80 rounded-xl flex items-start gap-2 text-[11px] text-slate-600">
              <ShieldCheck className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" />
              <span>
                <strong>Privacy guarantee:</strong> Reviewers see only anonymised transcripts. Names, phone numbers, emails, and personal IDs are automatically stripped.
              </span>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                disabled={isSubmitting}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800 rounded-xl hover:bg-slate-100 transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:bg-slate-300 rounded-xl transition-colors flex items-center gap-1.5 shadow-xs"
              >
                {isSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Submit report</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

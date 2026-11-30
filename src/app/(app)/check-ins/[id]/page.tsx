"use client";

import React, { useState, useEffect, use } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CalendarClock,
  TrendingUp,
  Minus,
  TrendingDown,
  AlertTriangle,
  ArrowRight,
  Clock,
  CheckCircle,
  Stethoscope,
  PhoneCall,
  Download,
  MessageSquare,
  Loader2,
  Check,
  ChevronLeft,
} from "lucide-react";
import { CheckIn, CheckInAnswer, CheckInOutcome } from "@/checkins/types";
import { QuestionTemplate } from "@/checkins/templates";

export default function CheckInDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();

  const [checkIn, setCheckIn] = useState<CheckIn | null>(null);
  const [template, setTemplate] = useState<QuestionTemplate | null>(null);
  const [selectedAnswer, setSelectedAnswer] = useState<CheckInAnswer | null>(null);
  const [note, setNote] = useState<string>("");
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [outcome, setOutcome] = useState<CheckInOutcome | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    async function loadCheckIn() {
      try {
        setIsLoading(true);
        const res = await fetch(`/api/check-ins/${id}`);
        if (res.ok) {
          const json = await res.json();
          if (json.success) {
            setCheckIn(json.checkIn);
            setTemplate(json.template);
            if (json.checkIn.answer) {
              setSelectedAnswer(json.checkIn.answer);
            }
            if (json.checkIn.answer_note) {
              setNote(json.checkIn.answer_note);
            }
          }
        } else {
          setErrorMessage("Could not load check-in details.");
        }
      } catch {
        setErrorMessage("Network error loading check-in.");
      } finally {
        setIsLoading(false);
      }
    }
    loadCheckIn();
  }, [id]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAnswer || isSubmitting) return;

    try {
      setIsSubmitting(true);
      setErrorMessage(null);

      const res = await fetch(`/api/check-ins/${id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "answer",
          answer: selectedAnswer,
          note: note.trim(),
        }),
      });

      const json = await res.json();

      // HARD EMERGENCY REDIRECTION INVARIANT
      if (json.emergencyRedirect) {
        const query = json.category ? `?category=${encodeURIComponent(json.category)}` : "";
        router.push(`/emergency${query}`);
        return;
      }

      if (res.ok && json.success) {
        setOutcome(json.outcome);
        if (json.checkIn) {
          setCheckIn(json.checkIn);
        }
      } else {
        setErrorMessage(json.error || json.message || "Failed to submit check-in.");
      }
    } catch {
      setErrorMessage("Network error submitting response. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRemindLater = async () => {
    try {
      setIsSubmitting(true);
      const res = await fetch(`/api/check-ins/${id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "reschedule", hours: 2 }),
      });
      if (res.ok) {
        router.push("/check-ins");
      }
    } catch {
      // ignore
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex-1 w-full max-w-2xl mx-auto p-8 text-center text-sm text-text-muted">
        Loading recovery check-in...
      </div>
    );
  }

  if (errorMessage && !checkIn) {
    return (
      <div className="flex-1 w-full max-w-2xl mx-auto p-8 flex flex-col items-center gap-3 text-center">
        <p className="text-sm text-urgency-red">{errorMessage}</p>
        <Link
          href="/check-ins"
          className="text-xs font-semibold text-primary hover:underline"
        >
          &larr; Return to check-ins
        </Link>
      </div>
    );
  }

  const isCompleted = checkIn?.status === "answered" || Boolean(outcome);

  return (
    <div className="flex-1 w-full max-w-3xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      {/* Back button */}
      <div>
        <Link
          href="/check-ins"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-text-muted hover:text-text-main transition-colors"
        >
          <ChevronLeft className="w-4 h-4" />
          <span>Back to check-ins</span>
        </Link>
      </div>

      {/* Header (Stitch Check-in Header) */}
      <div className="bg-white border border-border/80 rounded-2xl p-5 sm:p-6 shadow-2xs space-y-3">
        <div className="flex items-center gap-2">
          <span className="px-2.5 py-0.5 rounded-full bg-teal-50 text-teal-800 border border-teal-200 text-xs font-bold uppercase tracking-wider">
            Scheduled Check-in
          </span>
          {checkIn?.scheduled_for && (
            <span className="text-xs text-text-muted flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 text-slate-400" />
              <span>
                {new Date(checkIn.scheduled_for).toLocaleDateString([], {
                  weekday: "short",
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </span>
            </span>
          )}
        </div>

        <h1 className="text-xl sm:text-2xl font-bold text-text-main">
          {template?.question.en || "How are you feeling today?"}
        </h1>

        <p className="text-xs sm:text-sm text-text-muted leading-relaxed">
          Select how your symptoms feel compared to when you last spoke with SafeSteps.
          {checkIn?.conversation_title && (
            <span> Linked to: <strong className="text-slate-700">{checkIn.conversation_title}</strong>.</span>
          )}
        </p>
      </div>

      {/* Outcome View if already answered or newly submitted */}
      {isCompleted && outcome ? (
        <div className="space-y-4 animate-in fade-in duration-200">
          <div
            className={`rounded-2xl p-6 border shadow-xs flex flex-col gap-4 ${
              outcome.recommendDoctorVisit
                ? "bg-amber-50/80 border-amber-300/80 text-amber-950"
                : "bg-emerald-50/80 border-emerald-300/80 text-emerald-950"
            }`}
          >
            <div className="flex items-start gap-3.5">
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                  outcome.recommendDoctorVisit
                    ? "bg-amber-200 text-amber-900"
                    : "bg-emerald-200 text-emerald-900"
                }`}
              >
                {outcome.recommendDoctorVisit ? (
                  <Stethoscope className="w-5 h-5" />
                ) : (
                  <CheckCircle className="w-5 h-5" />
                )}
              </div>
              <div className="flex flex-col gap-1">
                <h3 className="font-bold text-base sm:text-lg">{outcome.title}</h3>
                <p className="text-xs sm:text-sm leading-relaxed opacity-95">
                  {outcome.guidance}
                </p>
              </div>
            </div>

            {/* Action buttons on outcome */}
            <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-black/10">
              {outcome.recommendDoctorVisit ? (
                <>
                  <a
                    href="tel:112"
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-urgency-red hover:bg-red-700 text-white font-semibold text-xs sm:text-sm shadow-xs transition-colors"
                  >
                    <PhoneCall className="w-4 h-4" />
                    <span>Emergency Help (112)</span>
                  </a>

                  {checkIn?.conversation_id && (
                    <a
                      href={`/api/summary/${checkIn.conversation_id}/pdf`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs sm:text-sm shadow-xs transition-colors"
                    >
                      <Download className="w-4 h-4" />
                      <span>Download GP Summary PDF</span>
                    </a>
                  )}

                  <Link
                    href="/chat"
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 font-semibold text-xs sm:text-sm transition-colors"
                  >
                    <MessageSquare className="w-4 h-4" />
                    <span>Start a new consultation</span>
                  </Link>
                </>
              ) : (
                <>
                  <Link
                    href="/chat"
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-semibold text-xs sm:text-sm shadow-xs transition-colors"
                  >
                    <MessageSquare className="w-4 h-4" />
                    <span>Start a new chat</span>
                  </Link>

                  <Link
                    href="/check-ins"
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 font-semibold text-xs sm:text-sm transition-colors"
                  >
                    <span>View all check-ins</span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                </>
              )}
            </div>
          </div>
        </div>
      ) : (
        /* Response Form (Stitch State) */
        <form onSubmit={handleSubmit} className="space-y-6">
          {/* 3 Interactive Response Options */}
          <div className="space-y-3" role="radiogroup" aria-label="Symptom status comparison">
            {/* Better */}
            <div
              role="radio"
              aria-checked={selectedAnswer === "better"}
              tabIndex={0}
              onClick={() => setSelectedAnswer("better")}
              onKeyDown={(e) => {
                if (e.key === " " || e.key === "Enter") {
                  e.preventDefault();
                  setSelectedAnswer("better");
                }
              }}
              className={`p-4 sm:p-5 rounded-2xl border-2 transition-all cursor-pointer flex items-center justify-between gap-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
                selectedAnswer === "better"
                  ? "bg-emerald-50/80 border-emerald-500 shadow-sm ring-2 ring-emerald-200"
                  : "bg-white border-border/80 hover:border-slate-300 hover:bg-slate-50/50"
              }`}
            >
              <div className="flex items-center gap-3.5">
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                    selectedAnswer === "better"
                      ? "bg-emerald-600 text-white"
                      : "bg-emerald-100 text-emerald-800"
                  }`}
                >
                  <TrendingUp className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-sm sm:text-base text-text-main">Better</h3>
                  <p className="text-xs text-text-muted mt-0.5">
                    {template?.options.better.en || "Fever has dropped and feeling more energetic"}
                  </p>
                </div>
              </div>

              <div
                className={`w-6 h-6 rounded-full border-2 flex items-center justify-center shrink-0 ${
                  selectedAnswer === "better"
                    ? "border-emerald-600 bg-emerald-600 text-white"
                    : "border-slate-300 bg-white"
                }`}
              >
                {selectedAnswer === "better" && <Check className="w-3.5 h-3.5" />}
              </div>
            </div>

            {/* About the same */}
            <div
              role="radio"
              aria-checked={selectedAnswer === "same"}
              tabIndex={0}
              onClick={() => setSelectedAnswer("same")}
              onKeyDown={(e) => {
                if (e.key === " " || e.key === "Enter") {
                  e.preventDefault();
                  setSelectedAnswer("same");
                }
              }}
              className={`p-4 sm:p-5 rounded-2xl border-2 transition-all cursor-pointer flex items-center justify-between gap-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                selectedAnswer === "same"
                  ? "bg-blue-50/80 border-blue-500 shadow-sm ring-2 ring-blue-200"
                  : "bg-white border-border/80 hover:border-slate-300 hover:bg-slate-50/50"
              }`}
            >
              <div className="flex items-center gap-3.5">
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                    selectedAnswer === "same"
                      ? "bg-blue-600 text-white"
                      : "bg-blue-100 text-blue-800"
                  }`}
                >
                  <Minus className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-sm sm:text-base text-text-main">About the same</h3>
                  <p className="text-xs text-text-muted mt-0.5">
                    {template?.options.same.en || "Symptoms are steady, no major shift"}
                  </p>
                </div>
              </div>

              <div
                className={`w-6 h-6 rounded-full border-2 flex items-center justify-center shrink-0 ${
                  selectedAnswer === "same"
                    ? "border-blue-600 bg-blue-600 text-white"
                    : "border-slate-300 bg-white"
                }`}
              >
                {selectedAnswer === "same" && <Check className="w-3.5 h-3.5" />}
              </div>
            </div>

            {/* Worse */}
            <div
              role="radio"
              aria-checked={selectedAnswer === "worse"}
              tabIndex={0}
              onClick={() => setSelectedAnswer("worse")}
              onKeyDown={(e) => {
                if (e.key === " " || e.key === "Enter") {
                  e.preventDefault();
                  setSelectedAnswer("worse");
                }
              }}
              className={`p-4 sm:p-5 rounded-2xl border-2 transition-all cursor-pointer flex items-center justify-between gap-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 ${
                selectedAnswer === "worse"
                  ? "bg-amber-50/80 border-amber-500 shadow-sm ring-2 ring-amber-200"
                  : "bg-white border-border/80 hover:border-slate-300 hover:bg-slate-50/50"
              }`}
            >
              <div className="flex items-center gap-3.5">
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                    selectedAnswer === "worse"
                      ? "bg-amber-600 text-white"
                      : "bg-amber-100 text-amber-900"
                  }`}
                >
                  <TrendingDown className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-sm sm:text-base text-text-main">Worse</h3>
                  <p className="text-xs text-text-muted mt-0.5">
                    {template?.options.worse.en || "Fever spiked or feeling noticeably more unwell"}
                  </p>
                </div>
              </div>

              <div
                className={`w-6 h-6 rounded-full border-2 flex items-center justify-center shrink-0 ${
                  selectedAnswer === "worse"
                    ? "border-amber-600 bg-amber-600 text-white"
                    : "border-slate-300 bg-white"
                }`}
              >
                {selectedAnswer === "worse" && <Check className="w-3.5 h-3.5" />}
              </div>
            </div>
          </div>

          {/* Optional Notes Textarea with 0/300 Counter */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label htmlFor="checkin-notes" className="text-xs font-semibold text-text-main">
                Add any details or notes (optional)
              </label>
              <span className="text-[11px] text-text-muted">
                {note.length} / 300 characters
              </span>
            </div>
            <textarea
              id="checkin-notes"
              rows={3}
              maxLength={300}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g., Temperature was 37.8°C at 8am, throat is less sore after warm water..."
              className="w-full p-3 rounded-xl border border-border bg-white text-xs sm:text-sm text-text-main focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary transition-all resize-none"
            />
          </div>

          {/* Red Critical Alert Box (Stitch Critical Alert Trigger) */}
          <div className="bg-[#FEF2F2] border-2 border-red-300 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-red-100 text-urgency-red flex items-center justify-center shrink-0 mt-0.5">
                <AlertTriangle className="w-5 h-5 text-urgency-red" />
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="font-bold text-xs sm:text-sm text-red-950">
                  Critical Alert Trigger
                </span>
                <p className="text-xs text-red-900 leading-relaxed max-w-md">
                  Difficulty breathing, severe chest pain, blue lips, sudden weakness, or confusion?
                </p>
              </div>
            </div>

            <Link
              href="/emergency"
              className="px-4 py-2.5 rounded-xl bg-urgency-red hover:bg-[#b91c1c] active:bg-[#991b1b] text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-xs transition-colors shrink-0"
            >
              <PhoneCall className="w-4 h-4" />
              <span>I have severe symptoms</span>
            </Link>
          </div>

          {/* Error Message if any */}
          {errorMessage && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-urgency-red font-medium">
              {errorMessage}
            </div>
          )}

          {/* Form Actions */}
          <div className="flex items-center justify-between gap-3 pt-2">
            <button
              type="button"
              onClick={handleRemindLater}
              disabled={isSubmitting}
              className="px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold text-text-muted hover:text-text-main hover:bg-slate-100 transition-colors cursor-pointer disabled:opacity-50"
            >
              Remind me in 2 hours
            </button>

            <button
              type="submit"
              disabled={!selectedAnswer || isSubmitting}
              className="px-6 py-2.5 rounded-xl bg-primary hover:bg-primary-hover active:bg-primary-active text-white text-xs sm:text-sm font-semibold shadow-xs transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Submitting...</span>
                </>
              ) : (
                <>
                  <span>Submit check-in</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

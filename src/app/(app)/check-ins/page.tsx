"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  CalendarClock,
  CheckCircle,
  Clock,
  Settings,
  MessageSquare,
  ShieldCheck,
  AlertCircle,
  RotateCcw,
  SkipForward,
  X,
  ArrowRight,
  TrendingUp,
  Minus,
  TrendingDown,
} from "lucide-react";
import { CheckIn } from "@/checkins/types";
import { getCheckInTemplate } from "@/checkins/templates";

export default function CheckInsPage() {
  const [checkIns, setCheckIns] = useState<CheckIn[]>([]);
  const [filter, setFilter] = useState<"all" | "upcoming" | "completed">("all");
  const [counts, setCounts] = useState({ all: 0, upcoming: 0, completed: 0 });
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState<number>(0);

  useEffect(() => {
    let ignore = false;

    async function loadCheckIns() {
      try {
        const res = await fetch(`/api/check-ins?filter=${filter}`);
        if (!ignore && res.ok) {
          const json = await res.json();
          if (json.success) {
            setCheckIns(json.checkIns || []);
            if (json.counts) {
              setCounts(json.counts);
            }
          }
        }
      } catch {
        // safe fallback
      } finally {
        if (!ignore) setIsLoading(false);
      }
    }

    loadCheckIns();
    return () => {
      ignore = true;
    };
  }, [filter, refreshKey]);

  const handleAction = async (id: string, action: "reschedule" | "skip" | "cancel") => {
    try {
      setActionLoadingId(id);
      const res = await fetch(`/api/check-ins/${id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, hours: 2 }),
      });
      if (res.ok) {
        setRefreshKey((k) => k + 1);
      }
    } catch {
      // ignore
    } finally {
      setActionLoadingId(null);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "scheduled":
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-teal-50 text-teal-800 border border-teal-200 text-xs font-semibold">
            <Clock className="w-3 h-3 text-teal-700" aria-hidden="true" />
            <span>Scheduled</span>
          </span>
        );
      case "sent":
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-xs font-semibold animate-pulse motion-reduce:animate-none">
            <AlertCircle className="w-3 h-3 text-amber-700" aria-hidden="true" />
            <span>Ready to answer</span>
          </span>
        );
      case "answered":
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-semibold">
            <CheckCircle className="w-3 h-3 text-emerald-700" aria-hidden="true" />
            <span>Completed</span>
          </span>
        );
      case "skipped":
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600 text-xs font-medium">
            <SkipForward className="w-3 h-3 text-slate-500" aria-hidden="true" />
            <span>Skipped</span>
          </span>
        );
      case "cancelled":
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-500 text-xs font-medium">
            <X className="w-3 h-3 text-slate-400" aria-hidden="true" />
            <span>Cancelled</span>
          </span>
        );
      default:
        return null;
    }
  };

  const getAnswerBadge = (answer: string) => {
    switch (answer) {
      case "better":
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-900 font-bold text-xs">
            <TrendingUp className="w-3 h-3 text-emerald-700" />
            <span>Better</span>
          </span>
        );
      case "same":
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-blue-100 text-blue-900 font-bold text-xs">
            <Minus className="w-3 h-3 text-blue-700" />
            <span>About the same</span>
          </span>
        );
      case "worse":
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-950 font-bold text-xs">
            <TrendingDown className="w-3 h-3 text-amber-700" />
            <span>Worse</span>
          </span>
        );
      default:
        return null;
    }
  };

  return (
    <div className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      {/* Top Header & Settings Link (Stitch Header) */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-border/60">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-xs font-semibold uppercase tracking-wider text-primary">
              Care Continuity System
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-text-main tracking-tight">
            Follow-up check-ins
          </h1>
          <p className="text-xs sm:text-sm text-text-muted mt-1 max-w-xl">
            SafeSteps can check in after a conversation to see how you are feeling. You can adjust timing or turn this off anytime.
          </p>
        </div>

        <Link
          href="/settings/notifications"
          className="self-start sm:self-auto inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-text-main text-xs sm:text-sm font-semibold transition-colors shrink-0"
        >
          <Settings className="w-4 h-4 text-text-muted" />
          <span>Notification settings</span>
        </Link>
      </div>

      {/* Active Clinical Algorithm Banner (Stitch Status Card) */}
      <div className="bg-teal-50/70 border border-teal-200/80 rounded-2xl p-4 sm:p-5 flex items-start gap-3.5 shadow-2xs">
        <div className="w-9 h-9 rounded-xl bg-teal-100 text-teal-800 flex items-center justify-center shrink-0 mt-0.5">
          <ShieldCheck className="w-5 h-5 text-teal-700" />
        </div>
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            <span className="font-bold text-xs sm:text-sm text-teal-950">
              Proactive Recovery Monitoring Active
            </span>
            <span className="px-2 py-0.5 rounded-full bg-teal-200/60 text-teal-900 text-[10px] font-bold uppercase tracking-wider">
              Caldicott Safe
            </span>
          </div>
          <p className="text-xs text-teal-900 leading-relaxed max-w-2xl">
            Check-ins are offered 12 to 24 hours after a consultation to assess whether your symptoms are improving, stable, or need clinical escalation. Notifications never disclose health details on lock screens.
          </p>
        </div>
      </div>

      {/* Filter Tabs (Stitch Tabs: All, Upcoming, Completed) */}
      <div className="flex items-center gap-2 border-b border-border pb-2">
        {[
          { id: "all" as const, label: `All (${counts.all})` },
          { id: "upcoming" as const, label: `Upcoming (${counts.upcoming})` },
          { id: "completed" as const, label: `Completed (${counts.completed})` },
        ].map(({ id, label }) => (
          <button
            key={id}
            type="button"
            onClick={() => setFilter(id)}
            className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
              filter === id
                ? "bg-slate-900 text-white shadow-xs"
                : "bg-slate-100 hover:bg-slate-200 text-text-muted hover:text-text-main"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Check-ins List */}
      {isLoading ? (
        <div className="p-12 text-center text-sm text-text-muted">Loading check-ins...</div>
      ) : checkIns.length === 0 ? (
        <div className="p-12 bg-slate-50 border border-slate-200 rounded-2xl flex flex-col items-center justify-center text-center gap-3">
          <div className="w-12 h-12 rounded-full bg-slate-200/70 text-slate-600 flex items-center justify-center">
            <CalendarClock className="w-6 h-6" />
          </div>
          <h3 className="font-bold text-base text-text-main">No check-ins in this view</h3>
          <p className="text-xs sm:text-sm text-text-muted max-w-md">
            When you complete a health assessment and opt in, SafeSteps schedules a recovery follow-up check-in for you.
          </p>
          <Link
            href="/chat"
            className="mt-2 inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-primary hover:bg-primary-hover text-white text-xs sm:text-sm font-semibold shadow-xs transition-colors"
          >
            <MessageSquare className="w-4 h-4" />
            <span>Start a consultation</span>
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {checkIns.map((item) => {
            const template = getCheckInTemplate(item.question_key);
            const isPending = item.status === "scheduled" || item.status === "sent";
            const isActionLoading = actionLoadingId === item.id;
            const scheduledDate = new Date(item.scheduled_for);

            return (
              <div
                key={item.id}
                className="bg-white border border-border/80 hover:border-slate-300 rounded-2xl p-4 sm:p-5 shadow-2xs transition-all flex flex-col gap-3.5"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold text-sm sm:text-base text-text-main">
                      {template.title.en}
                    </span>
                    {getStatusBadge(item.status)}
                    {item.answer && getAnswerBadge(item.answer)}
                  </div>

                  <div className="flex items-center gap-1.5 text-xs text-text-muted">
                    <Clock className="w-3.5 h-3.5 text-slate-400" />
                    <span>
                      Scheduled for{" "}
                      {scheduledDate.toLocaleDateString([], {
                        weekday: "short",
                        month: "short",
                        day: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                  </div>
                </div>

                {/* Question & Consultation Reference */}
                <div className="bg-slate-50 border border-slate-200/60 rounded-xl p-3 text-xs sm:text-sm text-text-main flex flex-col gap-1">
                  <p className="font-medium text-slate-800">{template.question.en}</p>
                  {item.conversation_title && (
                    <span className="text-xs text-text-muted flex items-center gap-1">
                      <span>Linked consultation:</span>
                      <strong className="font-semibold text-slate-700">{item.conversation_title}</strong>
                    </span>
                  )}
                </div>

                {/* Patient Answer Note if submitted */}
                {item.answer_note && (
                  <div className="text-xs bg-slate-100/70 p-2.5 rounded-lg text-slate-700 italic">
                    &ldquo;{item.answer_note}&rdquo;
                  </div>
                )}

                {/* Action Controls for Pending Check-ins */}
                {isPending && (
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-border/40 flex-wrap">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleAction(item.id, "reschedule")}
                        disabled={isActionLoading}
                        className="px-3 py-1.5 rounded-lg text-xs font-semibold text-text-muted hover:text-text-main hover:bg-slate-100 transition-colors flex items-center gap-1 cursor-pointer disabled:opacity-50"
                        title="Postpone check-in by 2 hours"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Reschedule (+2h)</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleAction(item.id, "skip")}
                        disabled={isActionLoading}
                        className="px-3 py-1.5 rounded-lg text-xs font-semibold text-text-muted hover:text-text-main hover:bg-slate-100 transition-colors flex items-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        <SkipForward className="w-3.5 h-3.5" />
                        <span>Skip</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleAction(item.id, "cancel")}
                        disabled={isActionLoading}
                        className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-400 hover:text-urgency-red hover:bg-red-50 transition-colors flex items-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        <X className="w-3.5 h-3.5" />
                        <span>Cancel</span>
                      </button>
                    </div>

                    <Link
                      href={`/check-ins/${item.id}`}
                      className="px-4 py-2 rounded-xl bg-primary hover:bg-primary-hover active:bg-primary-active text-white text-xs sm:text-sm font-semibold transition-all shadow-xs flex items-center gap-1.5 shrink-0"
                    >
                      <span>Respond now</span>
                      <ArrowRight className="w-4 h-4" />
                    </Link>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

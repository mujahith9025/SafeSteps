"use client";

import React, { useState } from "react";
import Link from "next/link";
import { CalendarClock, CheckCircle, Bell, ArrowRight, Loader2 } from "lucide-react";

export interface CheckInPromptCardProps {
  urgency: string;
  conversationId?: string | null;
  symptomText?: string;
}

export function CheckInPromptCard({
  urgency,
  conversationId,
  symptomText,
}: CheckInPromptCardProps) {
  const [status, setStatus] = useState<"prompt" | "loading" | "scheduled" | "dismissed">("prompt");
  const [scheduledTimeStr, setScheduledTimeStr] = useState<string>("");

  const normUrgency = urgency.toLowerCase();

  // EMERGENCY RESULTS GET NONE
  if (normUrgency === "emergency" || status === "dismissed") {
    return null;
  }

  const isDoctorSoon = normUrgency === "see_doctor_soon" || normUrgency === "urgent_care";
  const intervalLabel = isDoctorSoon ? "in 12 hours" : "tomorrow";

  const handleAcceptCheckIn = async () => {
    try {
      setStatus("loading");
      const res = await fetch("/api/check-ins", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          conversationId,
          urgency: normUrgency,
          symptomText,
        }),
      });

      const json = await res.json();
      if (res.ok && json.success) {
        if (json.scheduledFor) {
          const d = new Date(json.scheduledFor);
          setScheduledTimeStr(
            d.toLocaleDateString([], { weekday: "short", hour: "2-digit", minute: "2-digit" })
          );
        }
        setStatus("scheduled");
      } else {
        setStatus("dismissed");
      }
    } catch {
      setStatus("dismissed");
    }
  };

  if (status === "scheduled") {
    return (
      <div
        role="status"
        aria-live="polite"
        className="w-full mt-3 p-4 rounded-2xl bg-teal-50 border border-teal-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-teal-900 animate-in fade-in duration-200"
      >
        <div className="flex items-start gap-3">
          <div className="w-8 h-8 rounded-full bg-teal-200/60 text-teal-800 flex items-center justify-center shrink-0 mt-0.5">
            <CheckCircle className="w-4 h-4 text-teal-700" />
          </div>
          <div className="flex flex-col gap-0.5">
            <span className="font-bold text-xs sm:text-sm text-teal-950">
              Proactive check-in scheduled!
            </span>
            <span className="text-xs text-teal-800">
              We&apos;ll check in {scheduledTimeStr ? `around ${scheduledTimeStr}` : intervalLabel} to see how you are recovering.
            </span>
          </div>
        </div>

        <Link
          href="/check-ins"
          className="self-start sm:self-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold shadow-xs transition-colors shrink-0"
        >
          <span>View check-ins</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>
    );
  }

  return (
    <div
      role="region"
      aria-label="Proactive follow-up check-in offer"
      className="w-full mt-3 p-4 rounded-2xl bg-slate-50 border border-slate-200/90 shadow-2xs flex flex-col gap-3 animate-in fade-in duration-200"
    >
      <div className="flex items-start gap-3">
        <div className="w-8 h-8 rounded-full bg-primary/10 text-primary flex items-center justify-center shrink-0 mt-0.5">
          <CalendarClock className="w-4 h-4 text-primary" />
        </div>

        <div className="flex flex-col gap-1 flex-1">
          <div className="flex items-center justify-between gap-2">
            <h4 className="font-bold text-xs sm:text-sm text-text-main">
              Would you like a quick check-in {intervalLabel}?
            </h4>
            <span className="hidden sm:inline-flex items-center gap-1 text-[11px] font-semibold text-primary px-2 py-0.5 rounded-full bg-teal-50 border border-teal-200/60">
              <Bell className="w-3 h-3 text-primary" />
              <span>Optional</span>
            </span>
          </div>

          <p className="text-xs text-text-muted leading-relaxed">
            SafeSteps can send a 30-second follow-up prompt to see if your symptoms are improving, staying steady, or need medical attention.
          </p>
        </div>
      </div>

      {/* Action Buttons: Yes, check in & No, thanks */}
      <div className="flex items-center justify-end gap-2 pt-1 border-t border-slate-200/50">
        <button
          type="button"
          onClick={() => setStatus("dismissed")}
          disabled={status === "loading"}
          className="px-3 py-1.5 rounded-xl text-xs font-semibold text-text-muted hover:text-text-main hover:bg-slate-200/60 transition-colors cursor-pointer disabled:opacity-50"
        >
          No, thanks
        </button>

        <button
          type="button"
          onClick={handleAcceptCheckIn}
          disabled={status === "loading"}
          className="px-4 py-1.5 rounded-xl text-xs font-semibold bg-primary hover:bg-primary-hover active:bg-primary-active text-white shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
        >
          {status === "loading" ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>Scheduling...</span>
            </>
          ) : (
            <>
              <CalendarClock className="w-3.5 h-3.5" />
              <span>Yes, check in</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
}

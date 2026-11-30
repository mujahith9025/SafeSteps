"use client";

import React from "react";
import { Mic, Check, X, Clock } from "lucide-react";

export interface VoiceListeningPanelProps {
  isOpen: boolean;
  elapsedSeconds: number;
  maxSeconds?: number;
  transcript: string;
  interimTranscript: string;
  onStopAndReview: () => void;
  onCancel: () => void;
}

/**
 * Formats seconds into MM:SS format (e.g. 00:07)
 */
function formatTimer(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function VoiceListeningPanel({
  isOpen,
  elapsedSeconds,
  maxSeconds = 60,
  transcript,
  interimTranscript,
  onStopAndReview,
  onCancel,
}: VoiceListeningPanelProps) {
  if (!isOpen) return null;

  const combinedText = (transcript + (interimTranscript ? " " + interimTranscript : "")).trim();

  return (
    <div
      role="region"
      aria-label="Voice input recording panel"
      className="w-full bg-white border-2 border-primary/40 rounded-2xl p-4 sm:p-5 shadow-xl flex flex-col gap-3.5 relative overflow-hidden animate-in fade-in slide-in-from-bottom-2 duration-200 mb-2.5 z-20"
    >
      {/* Top Header: Pulsing Audio Ring + Title & Live Timer Badge */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-3">
          {/* Animated Pulsing Ring with prefers-reduced-motion check */}
          <div className="relative flex items-center justify-center w-8 h-8 shrink-0">
            <span
              className="absolute w-8 h-8 rounded-full bg-primary/25 animate-ping motion-reduce:animate-none"
              aria-hidden="true"
            />
            <span
              className="relative w-6 h-6 rounded-full bg-primary text-white flex items-center justify-center shadow-xs"
              aria-hidden="true"
            >
              <Mic className="w-3.5 h-3.5" />
            </span>
          </div>

          <div className="flex flex-col">
            <h3 className="font-bold text-sm sm:text-base text-text-main flex items-center gap-1.5 leading-tight">
              <span>Listening to your symptoms...</span>
            </h3>
            <span className="text-xs text-text-muted">
              Speak naturally in your preferred language
            </span>
          </div>
        </div>

        {/* Live Elapsed Timer Badge */}
        <div
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-teal-50 border border-teal-200/80 text-teal-800 text-xs font-semibold"
          aria-live="off"
        >
          <Clock className="w-3 h-3 text-teal-700" aria-hidden="true" />
          <span>
            {formatTimer(elapsedSeconds)} / {formatTimer(maxSeconds)}
          </span>
        </div>
      </div>

      {/* Live Transcript Stream Box */}
      <div
        className="w-full bg-slate-50 border border-border/70 rounded-xl p-3 min-h-[56px] max-h-[140px] overflow-y-auto text-sm text-text-main"
        role="status"
        aria-live="polite"
        aria-atomic="false"
      >
        {combinedText ? (
          <p className="leading-relaxed">
            <span>{transcript}</span>
            {interimTranscript && (
              <span className="text-text-muted italic"> {interimTranscript}</span>
            )}
          </p>
        ) : (
          <p className="text-text-muted italic select-none">
            Listening... Speak now into your microphone.
          </p>
        )}
      </div>

      {/* Action Footer: Cancel & Stop and Review */}
      <div className="flex items-center justify-between gap-2 pt-1">
        <button
          type="button"
          onClick={onCancel}
          className="px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold text-text-muted hover:text-text-main hover:bg-slate-100 transition-colors flex items-center gap-1.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <X className="w-4 h-4" aria-hidden="true" />
          <span>Cancel</span>
        </button>

        <button
          type="button"
          onClick={onStopAndReview}
          className="px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold bg-primary hover:bg-primary-hover active:bg-primary-active text-white transition-all shadow-xs flex items-center gap-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-light"
        >
          <Check className="w-4 h-4" aria-hidden="true" />
          <span>Stop &amp; Review</span>
        </button>
      </div>
    </div>
  );
}

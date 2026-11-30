"use client";

import React, { useState } from "react";
import { MicOff, AlertCircle, Info, X, RotateCcw } from "lucide-react";

export interface VoicePermissionBannerProps {
  permissionState: "prompt" | "granted" | "denied";
  isSupported: boolean;
  errorMessage?: string | null;
  onRetry?: () => void;
  onDismissError?: () => void;
}

const STORAGE_KEY_VOICE_DISCLOSURE = "safesteps_voice_disclosure_dismissed";

export function VoicePermissionBanner({
  permissionState,
  isSupported,
  errorMessage,
  onRetry,
  onDismissError,
}: VoicePermissionBannerProps) {
  const [showDisclosure, setShowDisclosure] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    try {
      return localStorage.getItem(STORAGE_KEY_VOICE_DISCLOSURE) !== "true";
    } catch {
      return true;
    }
  });

  const handleDismissDisclosure = () => {
    setShowDisclosure(false);
    try {
      localStorage.setItem(STORAGE_KEY_VOICE_DISCLOSURE, "true");
    } catch {
      // Safe ignore
    }
  };

  // State 1: Unsupported Browser Banner
  if (!isSupported) {
    return (
      <div
        role="alert"
        className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 flex items-start justify-between gap-3 text-xs sm:text-sm text-text-muted mb-2 animate-in fade-in"
      >
        <div className="flex items-start gap-2.5">
          <Info className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            <strong className="font-semibold text-text-main">Voice dictation unavailable:</strong>{" "}
            Voice input is not supported in this browser. You can type normally, or switch to Chrome, Edge, or Safari for voice input.
          </p>
        </div>
        {onDismissError && (
          <button
            type="button"
            onClick={onDismissError}
            className="p-1 rounded-md hover:bg-slate-200 text-slate-400 hover:text-slate-600 transition-colors"
            aria-label="Dismiss unsupported message"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    );
  }

  // State 2: Microphone Permission Denied Banner (Stitch mic-permission-banner)
  if (permissionState === "denied" || (errorMessage && errorMessage.includes("denied"))) {
    return (
      <div
        role="alert"
        className="w-full bg-[#EFF4FF] border border-[#BFDBFE] rounded-xl p-3.5 flex items-start justify-between gap-3 text-xs sm:text-sm text-[#1E3A8A] mb-2 shadow-xs animate-in fade-in"
      >
        <div className="flex items-start gap-2.5">
          <MicOff className="w-4 h-4 text-[#005682] shrink-0 mt-0.5" />
          <div className="flex flex-col gap-1">
            <span className="font-bold text-[#005682]">
              Allow microphone access in your browser to use voice
            </span>
            <p className="text-slate-700 leading-relaxed text-xs">
              We convert speech securely in your browser without storing your personal audio. Click the site settings or camera/microphone icon in your address bar to enable access.
            </p>
            {onRetry && (
              <div className="pt-1">
                <button
                  type="button"
                  onClick={onRetry}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#005682] hover:bg-[#004366] text-white text-xs font-semibold transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Retry Microphone</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {onDismissError && (
          <button
            type="button"
            onClick={onDismissError}
            className="p-1 rounded-md hover:bg-blue-200/50 text-[#005682] transition-colors"
            aria-label="Dismiss permission banner"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>
    );
  }

  // State 3: Generic Speech Recognition Error Banner
  if (errorMessage) {
    return (
      <div
        role="alert"
        className="w-full bg-amber-50 border border-amber-200 rounded-xl p-3 flex items-start justify-between gap-3 text-xs sm:text-sm text-amber-900 mb-2 animate-in fade-in"
      >
        <div className="flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <p className="leading-relaxed">{errorMessage}</p>
        </div>
        {onDismissError && (
          <button
            type="button"
            onClick={onDismissError}
            className="p-1 rounded-md hover:bg-amber-100 text-amber-600 transition-colors"
            aria-label="Dismiss error notice"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    );
  }

  // State 4: First-use Voice Privacy Disclosure Banner
  if (showDisclosure) {
    return (
      <div
        role="region"
        aria-label="Voice privacy notice"
        className="w-full bg-slate-50 border border-slate-200/80 rounded-xl p-2.5 px-3 flex items-center justify-between gap-3 text-xs text-text-muted mb-2 animate-in fade-in"
      >
        <div className="flex items-center gap-2">
          <Info className="w-3.5 h-3.5 text-primary shrink-0" />
          <span>
            Your browser may send your voice to its speech service to turn it into text.
          </span>
        </div>
        <button
          type="button"
          onClick={handleDismissDisclosure}
          className="text-xs font-semibold text-text-muted hover:text-text-main shrink-0 hover:underline cursor-pointer"
          aria-label="Dismiss notice"
        >
          Got it
        </button>
      </div>
    );
  }

  return null;
}

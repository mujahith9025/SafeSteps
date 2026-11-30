"use client";

import React from "react";
import { Volume2, X, Sliders, AlertCircle, Check, Shield } from "lucide-react";
import { SpeechRate } from "@/hooks/useSpeechSynthesis";
import { useModalA11y } from "@/hooks/useModalA11y";

export interface AudioSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  autoVoiceReplies: boolean;
  onToggleAutoVoiceReplies: (enabled: boolean) => void;
  rate: SpeechRate;
  onChangeRate: (rate: SpeechRate) => void;
  selectedVoiceName?: string;
  missingLanguageVoice?: boolean;
  languageWarning?: string | null;
}

export function AudioSettingsModal({
  isOpen,
  onClose,
  autoVoiceReplies,
  onToggleAutoVoiceReplies,
  rate,
  onChangeRate,
  selectedVoiceName,
  missingLanguageVoice,
  languageWarning,
}: AudioSettingsModalProps) {
  const modalRef = useModalA11y<HTMLDivElement>({
    isOpen,
    onClose,
  });

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs animate-in fade-in duration-150"
      role="presentation"
    >
      <div
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="audio-settings-title"
        className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-border p-5 sm:p-6 flex flex-col gap-5 animate-in zoom-in-95 duration-150 focus:outline-none"
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between pb-3 border-b border-border/70">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-full bg-teal-50 text-primary flex items-center justify-center">
              <Volume2 className="w-4 h-4" aria-hidden="true" />
            </div>
            <h2 id="audio-settings-title" className="font-bold text-base sm:text-lg text-text-main">
              Speech &amp; Audio Settings
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-11 h-11 min-h-[44px] min-w-[44px] rounded-xl text-text-muted hover:text-text-main hover:bg-slate-100 flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            aria-label="Close audio settings dialog"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Setting 1: Automatic Voice Replies Toggle */}
        <div className="flex items-start justify-between gap-4 p-3.5 rounded-xl bg-slate-50 border border-slate-200/70">
          <div className="flex flex-col gap-0.5">
            <label
              htmlFor="auto-voice-toggle"
              className="text-sm font-semibold text-text-main cursor-pointer"
            >
              Automatic Voice Replies
            </label>
            <span className="text-xs text-text-muted">
              Read incoming clinical guidance aloud automatically when responses arrive.
            </span>
          </div>

          <button
            type="button"
            id="auto-voice-toggle"
            role="switch"
            aria-checked={autoVoiceReplies}
            onClick={() => onToggleAutoVoiceReplies(!autoVoiceReplies)}
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
              autoVoiceReplies ? "bg-primary" : "bg-slate-300"
            }`}
          >
            <span
              className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-lg ring-0 transition duration-200 ease-in-out ${
                autoVoiceReplies ? "translate-x-5" : "translate-x-0"
              }`}
            />
          </button>
        </div>

        {/* Setting 2: Speech Rate Selector */}
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-text-main flex items-center gap-1.5">
              <Sliders className="w-3.5 h-3.5 text-primary" />
              <span>Voice Reading Speed</span>
            </span>
            <span className="text-xs font-semibold text-primary">{rate}x</span>
          </div>

          <div className="grid grid-cols-3 gap-2" role="group" aria-label="Speech reading speed">
            {[
              { val: 0.8 as SpeechRate, label: "Slow (0.8x)" },
              { val: 1.0 as SpeechRate, label: "Normal (1.0x)" },
              { val: 1.25 as SpeechRate, label: "Fast (1.25x)" },
            ].map(({ val, label }) => {
              const isSelected = rate === val;
              return (
                <button
                  key={val}
                  type="button"
                  onClick={() => onChangeRate(val)}
                  className={`py-2 px-2 rounded-xl text-xs font-semibold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                    isSelected
                      ? "bg-primary text-white shadow-xs"
                      : "bg-slate-100 hover:bg-slate-200 text-text-main border border-border/60"
                  }`}
                  aria-pressed={isSelected}
                >
                  {isSelected && <Check className="w-3.5 h-3.5 shrink-0" />}
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Voice Info & Fallback Warnings */}
        <div className="flex flex-col gap-2 pt-1">
          {selectedVoiceName && (
            <div className="text-xs text-text-muted flex items-center gap-1.5 px-1 truncate">
              <span>Installed system voice:</span>
              <span className="font-medium text-text-main truncate">{selectedVoiceName}</span>
            </div>
          )}

          {missingLanguageVoice && languageWarning && (
            <div
              role="alert"
              className="bg-amber-50 border border-amber-200 rounded-xl p-3 flex items-start gap-2.5 text-amber-900 text-xs"
            >
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span>{languageWarning}</span>
            </div>
          )}
        </div>

        {/* Privacy Transparency Notice (SEC-09) */}
        <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3 flex items-start gap-2.5 text-xs text-text-muted">
          <Shield className="w-4 h-4 text-primary shrink-0 mt-0.5" aria-hidden="true" />
          <span>
            <strong>Privacy Notice:</strong> Voice input is converted to text locally by your browser&apos;s Web Speech engine. SafeSteps never records, intercepts, or stores your personal voice audio.
          </span>
        </div>

        {/* Footer */}
        <div className="pt-2 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}

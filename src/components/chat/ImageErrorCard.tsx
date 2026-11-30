"use client";

import React from "react";
import { AlertTriangle, EyeOff, FolderOpen, X, Shield } from "lucide-react";
import { ImageClientError } from "@/lib/imageClient";

export interface ImageErrorCardProps {
  error: ImageClientError;
  onDismiss: () => void;
  onRetry?: () => void;
}

/**
 * Image Error State Card
 * Matching Stitch Screen:
 * projects/27670201492838515/screens/3329211756234477b7e459b2ceecef78
 * ("SafeSteps - UI States, Empty & Error Handling")
 */
export function ImageErrorCard({ error, onDismiss, onRetry }: ImageErrorCardProps) {
  const isWrongType = error.code === "WRONG_TYPE";
  const isTooLarge = error.code === "TOO_LARGE";
  const isUnreadable = error.code === "UNREADABLE";

  return (
    <div className="w-full bg-white dark:bg-slate-900 rounded-xl p-4 sm:p-5 shadow-sm border border-red-200 dark:border-red-900/50 flex flex-col justify-between mb-3 animate-in fade-in slide-in-from-top-2 duration-200">
      <div>
        {/* Header Bar */}
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full bg-red-100 dark:bg-red-950/60 text-red-800 dark:text-red-300 font-medium text-xs">
              {error.badge}
            </span>
            <span className="text-xs text-slate-500 font-medium">Image Upload Notice</span>
          </div>
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss notice"
            className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors p-1"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Title */}
        <div className="flex items-center gap-2 text-red-600 dark:text-red-400 mb-1.5">
          {isWrongType && <AlertTriangle className="w-5 h-5 shrink-0" />}
          {isTooLarge && <AlertTriangle className="w-5 h-5 shrink-0" />}
          {isUnreadable && <EyeOff className="w-5 h-5 shrink-0" />}
          <h3 className="font-semibold text-base sm:text-lg text-slate-900 dark:text-slate-100">
            {error.headline}
          </h3>
        </div>

        {/* Body Description */}
        <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed mb-3">
          {error.message}
        </p>

        {/* Unreadable Clinical Tips */}
        {isUnreadable && (
          <div className="space-y-1.5 bg-slate-50 dark:bg-slate-800/60 p-3 rounded-lg mb-4 text-xs text-slate-600 dark:text-slate-300">
            <div className="flex items-center gap-2 font-medium">
              <span className="text-teal-700 dark:text-teal-400">•</span>
              <span>Take photo flat from above in bright, even light</span>
            </div>
            <div className="flex items-center gap-2 font-medium">
              <span className="text-teal-700 dark:text-teal-400">•</span>
              <span>Ensure the affected symptom area stays in sharp focus</span>
            </div>
            <div className="flex items-center gap-2 font-medium">
              <span className="text-teal-700 dark:text-teal-400">•</span>
              <span>You can also describe what you see directly in text</span>
            </div>
          </div>
        )}

        {/* Privacy Shield Note */}
        <div className="bg-slate-50 dark:bg-slate-800/40 rounded-lg p-2.5 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mb-3">
          <Shield className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" />
          <span>Photos are processed in memory and never stored on public servers.</span>
        </div>
      </div>

      {/* Action Buttons */}
      <div className="flex flex-col sm:flex-row items-center gap-2 pt-1">
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="w-full sm:w-auto min-h-[40px] px-4 bg-teal-700 hover:bg-teal-800 text-white font-medium text-sm rounded-xl flex items-center justify-center gap-1.5 shadow-sm transition-all cursor-pointer"
          >
            <FolderOpen className="w-4 h-4" />
            <span>Select another photo</span>
          </button>
        )}
        <button
          type="button"
          onClick={onDismiss}
          className="w-full sm:w-auto min-h-[40px] px-3 text-slate-600 dark:text-slate-300 hover:text-slate-900 font-medium text-sm flex items-center justify-center transition-colors cursor-pointer"
        >
          <span>Dismiss</span>
        </button>
      </div>
    </div>
  );
}

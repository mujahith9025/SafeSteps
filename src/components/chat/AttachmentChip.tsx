"use client";

import React from "react";
import { X, Image as ImageIcon } from "lucide-react";
import { formatFileSize, ProcessedClientImage } from "@/lib/imageClient";

export interface AttachmentChipProps {
  image: ProcessedClientImage;
  onRemove: () => void;
  disabled?: boolean;
}

/**
 * Active Multimodal Attachment Chip
 * Exact layout and copy from Stitch screen:
 * projects/27670201492838515/screens/c4fe104707a444f9ac19ce4a0b1db77d
 * ("Active Multimodal Attachment Chip (Docked Right Above Input)")
 */
export function AttachmentChip({ image, onRemove, disabled = false }: AttachmentChipProps) {
  return (
    <div className="w-full bg-white dark:bg-slate-900 rounded-xl p-2.5 shadow-sm border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 transition-all">
      <div className="flex items-center gap-3 min-w-0">
        {/* Thumbnail Preview */}
        <div className="relative w-10 h-10 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-teal-700 dark:text-teal-400 shrink-0 border border-slate-300 dark:border-slate-700 overflow-hidden">
          {image.dataUrl ? (
            <img
              src={image.dataUrl}
              alt="Attachment preview"
              className="w-full h-full object-cover"
            />
          ) : (
            <ImageIcon className="w-5 h-5 text-slate-500" />
          )}
        </div>

        {/* Filename & Caution Text */}
        <div className="flex flex-col min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate max-w-[200px] sm:max-w-[300px]">
              {image.fileName}
            </span>
            <span className="text-xs text-slate-500">
              {formatFileSize(image.processedSizeBytes || image.originalSizeBytes)}
            </span>
          </div>
          <p className="text-xs text-amber-900 dark:text-amber-200 truncate">
            <span className="font-semibold">Caution:</span> Photos can’t be used to diagnose.
            SafeSteps will only describe what it sees in general terms.
          </p>
        </div>
      </div>

      {/* Remove Button */}
      <button
        type="button"
        onClick={onRemove}
        disabled={disabled}
        aria-label="Remove attachment"
        title="Remove photo attachment"
        className="min-h-[36px] min-w-[36px] sm:min-h-[44px] sm:min-w-[44px] rounded-lg text-slate-400 hover:text-red-600 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center self-end sm:self-center shrink-0 transition-colors disabled:opacity-50"
      >
        <X className="w-5 h-5" />
      </button>
    </div>
  );
}

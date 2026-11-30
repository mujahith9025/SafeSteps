"use client";

import React, { useRef, useEffect, useState } from "react";
import { ArrowUp, Lock, Mic, AlertCircle, AlertTriangle, Paperclip, Loader2, Volume2 } from "lucide-react";
import {
  ProcessedClientImage,
  ImageClientError,
  sanitizeAndResizeImage,
} from "@/lib/imageClient";
import { AttachmentChip } from "./AttachmentChip";
import { ImageErrorCard } from "./ImageErrorCard";
import { useSpeechRecognition } from "@/hooks/useSpeechRecognition";
import { VoiceListeningPanel } from "./VoiceListeningPanel";
import { VoicePermissionBanner } from "./VoicePermissionBanner";

export interface ChatInputProps {
  value: string;
  onChange: (val: string) => void;
  onSend: (image?: ProcessedClientImage | null) => void;
  disabled?: boolean;
  isOffline?: boolean;
  attachedImage?: ProcessedClientImage | null;
  onAttachImage?: (img: ProcessedClientImage | null) => void;
  imageError?: ImageClientError | null;
  onDismissImageError?: () => void;
  onOpenAudioSettings?: () => void;
}

export function ChatInput({
  value,
  onChange,
  onSend,
  disabled = false,
  isOffline = false,
  attachedImage: externalAttachedImage,
  onAttachImage,
  imageError: externalImageError,
  onDismissImageError,
  onOpenAudioSettings,
}: ChatInputProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [emptyAttempted, setEmptyAttempted] = useState<boolean>(false);
  const [isSanitizing, setIsSanitizing] = useState<boolean>(false);
  const [internalAttachedImage, setInternalAttachedImage] = useState<ProcessedClientImage | null>(null);
  const [internalImageError, setInternalImageError] = useState<ImageClientError | null>(null);

  // Controlled vs uncontrolled attachment state
  const attachedImage = externalAttachedImage !== undefined ? externalAttachedImage : internalAttachedImage;
  const imageError = externalImageError !== undefined ? externalImageError : internalImageError;

  const setAttachedImage = (img: ProcessedClientImage | null) => {
    if (onAttachImage) {
      onAttachImage(img);
    } else {
      setInternalAttachedImage(img);
    }
  };

  const setImageError = (err: ImageClientError | null) => {
    if (err === null && onDismissImageError) {
      onDismissImageError();
    } else {
      setInternalImageError(err);
    }
  };

  // Web Speech Recognition Hook
  const speechRec = useSpeechRecognition({
    onFinalTranscript: (spokenText) => {
      // Commit transcript into text box for user review and editing - NEVER auto-send
      if (spokenText) {
        const currentVal = value.trim();
        const updated = currentVal ? `${currentVal} ${spokenText}` : spokenText;
        onChange(updated);
      }
    },
  });

  const handleStopAndReview = () => {
    const recognized = speechRec.fullTranscript.trim();
    speechRec.stopListening();
    if (recognized) {
      const currentVal = value.trim();
      const updated = currentVal ? `${currentVal} ${recognized}` : recognized;
      onChange(updated);
    }
  };

  const handleCancelVoice = () => {
    speechRec.cancelListening();
  };

  const toggleVoiceInput = () => {
    if (disabled || isOffline) return;

    if (speechRec.isListening) {
      handleStopAndReview();
    } else {
      speechRec.startListening();
    }
  };

  // Auto-grow textarea up to max 140px (~5 lines)
  useEffect(() => {
    const el = textareaRef.current;
    if (el) {
      el.style.height = "auto";
      el.style.height = `${Math.min(el.scrollHeight, 140)}px`;
    }
  }, [value]);

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Reset input so same file can be selected again if needed
    e.target.value = "";

    setIsSanitizing(true);
    setImageError(null);

    const { image, error } = await sanitizeAndResizeImage(file);
    setIsSanitizing(false);

    if (error) {
      setImageError(error);
      setAttachedImage(null);
    } else if (image) {
      setImageError(null);
      setAttachedImage(image);
      setEmptyAttempted(false);
    }
  };

  const triggerFilePicker = () => {
    if (disabled || isOffline || isSanitizing) return;
    fileInputRef.current?.click();
  };

  const handleRemoveAttachment = () => {
    setAttachedImage(null);
  };

  const charCount = value.length;
  const isTooLong = charCount > 1000;
  const isInputEmpty = value.trim().length === 0;

  // Clear empty attempt flag when user types
  const handleInputChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    if (emptyAttempted && e.target.value.trim().length > 0) {
      setEmptyAttempted(false);
    }
    onChange(e.target.value);
  };

  const attemptSend = () => {
    if (disabled || isOffline) return;

    // Stop active voice recognition if still recording
    if (speechRec.isListening) {
      speechRec.stopListening();
    }

    // If there is neither text nor an attached image, flag empty
    if (isInputEmpty && !attachedImage) {
      setEmptyAttempted(true);
      return;
    }

    if (isTooLong) {
      return;
    }

    setEmptyAttempted(false);
    const imgToSend = attachedImage;
    setAttachedImage(null);
    onSend(imgToSend);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      attemptSend();
    }
  };

  // Determine active validation error message matching Stitch State 05
  let validationMessage: string | null = null;
  if (emptyAttempted && isInputEmpty && !attachedImage) {
    validationMessage = "Please type something or attach a photo before sending.";
  } else if (isTooLong) {
    validationMessage = "Your message is too long. Please keep it under 1000 characters.";
  }

  const hasError = Boolean(validationMessage);
  const canSend = (!isInputEmpty || Boolean(attachedImage)) && !isTooLong && !disabled && !isOffline && !isSanitizing;

  // Placeholder based on system state
  let placeholder = "Describe your symptoms in your own words...";
  if (isOffline) {
    placeholder = "You are currently offline. Check your connection...";
  } else if (disabled) {
    placeholder = "Waiting for SafeSteps response...";
  } else if (attachedImage) {
    placeholder = "Add notes about this photo (optional)...";
  }

  return (
    <div className="w-full flex flex-col gap-1.5">
      {/* Hidden File Input */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
        onChange={handleFileSelect}
        className="hidden"
        aria-hidden="true"
        disabled={disabled || isOffline}
      />

      {/* Voice Permission, Unsupported Browser, or Privacy Disclosure Banner */}
      <VoicePermissionBanner
        permissionState={speechRec.permissionState}
        isSupported={speechRec.isSupported}
        errorMessage={speechRec.errorMessage}
        onRetry={speechRec.startListening}
        onDismissError={speechRec.clearError}
      />

      {/* Floating Listening State Panel (Stitch voice-listening-panel) */}
      <VoiceListeningPanel
        isOpen={speechRec.isListening}
        elapsedSeconds={speechRec.elapsedSeconds}
        transcript={speechRec.transcript}
        interimTranscript={speechRec.interimTranscript}
        onStopAndReview={handleStopAndReview}
        onCancel={handleCancelVoice}
      />

      {/* Image Error State Card (Stitch State) */}
      {imageError && (
        <ImageErrorCard
          error={imageError}
          onDismiss={() => setImageError(null)}
          onRetry={triggerFilePicker}
        />
      )}

      {/* Active Multimodal Attachment Chip (Docked Right Above Input) */}
      {attachedImage && (
        <AttachmentChip
          image={attachedImage}
          onRemove={handleRemoveAttachment}
          disabled={disabled || isOffline}
        />
      )}

      {/* Input Shell with validation error border / ring when violated */}
      <div
        className={`rounded-2xl transition-all p-3 sm:p-4 shadow-xs ${
          hasError
            ? "bg-[#FEF2F2] border-2 border-red-500 shadow-[0_0_0_1px_#EF4444]"
            : disabled || isOffline
            ? "bg-slate-50 border border-border opacity-85"
            : "bg-surface border border-border focus-within:ring-2 focus-within:ring-primary focus-within:border-primary"
        }`}
      >
        <label htmlFor="symptom-input" className="sr-only">
          Describe your symptoms in your own words
        </label>
        <textarea
          id="symptom-input"
          ref={textareaRef}
          value={value}
          onChange={handleInputChange}
          onKeyDown={handleKeyDown}
          disabled={disabled || isOffline}
          rows={2}
          placeholder={placeholder}
          className={`font-body text-body w-full resize-none min-h-[52px] bg-transparent leading-relaxed outline-none ${
            disabled || isOffline
              ? "cursor-not-allowed text-slate-500 placeholder:text-slate-400"
              : "text-text-main placeholder:text-text-muted"
          }`}
          aria-describedby="char-count privacy-notice input-validation-msg"
          aria-invalid={hasError}
        />

        {/* Action Controls & Live Character Counter */}
        <div className="flex items-center justify-between pt-2 border-t border-border/40 mt-1">
          <div className="flex items-center gap-1 sm:gap-2">
            {/* Multimodal Attachment Button with Tooltip Badge */}
            <div className="relative group">
              <button
                type="button"
                onClick={triggerFilePicker}
                disabled={disabled || isOffline || isSanitizing}
                aria-label="Attach photo or document"
                title="Attach symptom photo (JPG, PNG, WebP up to 5 MB)"
                className="h-10 w-10 min-h-[44px] min-w-[44px] rounded-xl text-text-muted hover:text-primary hover:bg-slate-100 flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {isSanitizing ? (
                  <Loader2 className="h-5 w-5 animate-spin text-primary" />
                ) : (
                  <Paperclip className="h-5 w-5" aria-hidden="true" />
                )}
              </button>

              {/* Safety Privacy Badge Tooltip */}
              <div className="absolute bottom-full left-0 mb-2 hidden group-hover:flex flex-col w-56 p-2 bg-slate-900 text-white text-[11px] rounded-lg shadow-lg pointer-events-none z-50 animate-in fade-in duration-150">
                <span className="font-semibold flex items-center gap-1 text-teal-400">
                  <Lock className="w-3 h-3 text-teal-400" /> Private &amp; Ephemeral
                </span>
                <span className="opacity-90">Photos are processed and not stored.</span>
              </div>
            </div>

            {/* Microphone Button (Stitch Voice Input Button) */}
            <button
              type="button"
              onClick={toggleVoiceInput}
              aria-pressed={speechRec.isListening}
              className={`h-10 w-10 min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                speechRec.isListening
                  ? "bg-red-50 text-red-600 ring-2 ring-red-400 animate-pulse border border-red-300"
                  : "text-text-muted hover:text-primary hover:bg-slate-100"
              }`}
              aria-label={speechRec.isListening ? "Listening... click to stop and review" : "Voice input dictation"}
              title={
                speechRec.isListening
                  ? "Listening... click to stop and review transcript"
                  : "Voice input (speak symptoms)"
              }
              disabled={disabled || isOffline}
            >
              <Mic className={`h-5 w-5 ${speechRec.isListening ? "text-red-600" : ""}`} aria-hidden="true" />
            </button>

            {/* Speech & Audio Settings Button */}
            {onOpenAudioSettings && (
              <button
                type="button"
                onClick={onOpenAudioSettings}
                className="h-10 w-10 min-h-[44px] min-w-[44px] rounded-xl text-text-muted hover:text-primary hover:bg-slate-100 flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                aria-label="Speech and audio accessibility settings"
                title="Speech & audio accessibility settings"
              >
                <Volume2 className="h-5 w-5" aria-hidden="true" />
              </button>
            )}

            {/* Character Counter */}
            <span
              id="char-count"
              className={`text-caption font-medium ml-1 ${
                isTooLong
                  ? "text-urgency-red font-semibold"
                  : charCount > 900
                  ? "text-amber-600 font-medium"
                  : "text-text-muted"
              }`}
            >
              {charCount.toLocaleString()} / 1,000
            </span>
          </div>

          {/* Send Button */}
          <button
            type="button"
            onClick={attemptSend}
            disabled={!canSend}
            aria-label="Send message"
            className="w-11 h-11 min-h-[44px] min-w-[44px] rounded-full bg-primary hover:bg-primary-hover active:bg-primary-active text-white flex items-center justify-center shadow-xs transition-transform active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-light cursor-pointer"
          >
            <ArrowUp className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Validation Message Below Input (Stitch State 05: 14px red text with icon) */}
      {validationMessage && (
        <div
          id="input-validation-msg"
          role="alert"
          aria-live="polite"
          className="flex items-center gap-1.5 text-urgency-red font-medium text-xs sm:text-sm px-1 pt-0.5 animate-fade-in"
        >
          {isTooLong ? (
            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          )}
          <span>{validationMessage}</span>
        </div>
      )}

      {/* Privacy Notice Note Below Input */}
      <div
        id="privacy-notice"
        className="flex items-center justify-center gap-1.5 text-caption text-text-muted text-center px-2 py-0.5"
      >
        <Lock className="h-3 w-3 shrink-0 text-text-muted" aria-hidden="true" />
        <span>
          Private and anonymous. Never substitutes for professional medical diagnosis.
        </span>
      </div>
    </div>
  );
}

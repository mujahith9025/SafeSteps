"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { useLocale } from "next-intl";

export interface SpeechRecognitionOptions {
  lang?: string;
  onTranscriptChange?: (text: string) => void;
  onFinalTranscript?: (text: string) => void;
  maxDurationSeconds?: number;
}

export type MicrophonePermissionState = "prompt" | "granted" | "denied";

export interface UseSpeechRecognitionReturn {
  isSupported: boolean;
  isListening: boolean;
  transcript: string;
  interimTranscript: string;
  fullTranscript: string;
  elapsedSeconds: number;
  permissionState: MicrophonePermissionState;
  errorMessage: string | null;
  errorCode: string | null;
  startListening: () => Promise<void>;
  stopListening: () => void;
  cancelListening: () => void;
  resetTranscript: () => void;
  clearError: () => void;
}

/**
 * Maps app locale code ('en', 'ta', 'hi') to standard BCP-47 speech recognition language tag
 */
export function mapLocaleToSpeechLang(locale: string): string {
  const norm = locale.toLowerCase().trim();
  if (norm.startsWith("ta")) return "ta-IN";
  if (norm.startsWith("hi")) return "hi-IN";
  if (norm.startsWith("en")) return "en-IN";
  return "en-IN";
}

/**
 * Maps browser SpeechRecognition error codes to patient-friendly localized explanations
 */
export function mapSpeechErrorToMessage(code: string): string {
  switch (code) {
    case "not-allowed":
    case "service-not-allowed":
      return "Microphone access was denied. Please click the camera/mic icon in your browser address bar to allow SafeSteps access.";
    case "no-speech":
      return "No speech was detected. Please try speaking again closer to your microphone.";
    case "audio-capture":
      return "No microphone was detected on this device. Please connect a microphone and try again.";
    case "network":
      return "Speech service network error. Please check your internet connection and try again.";
    case "language-not-supported":
      return "The selected language is not supported by your browser's speech recognition.";
    case "aborted":
      return "";
    default:
      return "Speech recognition encountered an unexpected error. Please try typing your symptoms.";
  }
}

export function useSpeechRecognition(options?: SpeechRecognitionOptions): UseSpeechRecognitionReturn {
  const activeLocale = useLocale();
  const effectiveLang = options?.lang || mapLocaleToSpeechLang(activeLocale);
  const maxDuration = options?.maxDurationSeconds ?? 60;

  const [isSupported] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return Boolean(
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
    );
  });
  const [isListening, setIsListening] = useState<boolean>(false);
  const [transcript, setTranscript] = useState<string>("");
  const [interimTranscript, setInterimTranscript] = useState<string>("");
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);
  const [permissionState, setPermissionState] = useState<MicrophonePermissionState>("prompt");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);

  const recognitionRef = useRef<any>(null);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const isCancelledRef = useRef<boolean>(false);
  const finalTranscriptRef = useRef<string>("");

  // Feature detection & initial permission probe
  useEffect(() => {
    if (typeof window === "undefined") return;

    if (navigator.permissions && navigator.permissions.query) {
      try {
        navigator.permissions
          .query({ name: "microphone" as PermissionName })
          .then((status) => {
            setPermissionState(status.state as MicrophonePermissionState);
            status.onchange = () => {
              setPermissionState(status.state as MicrophonePermissionState);
            };
          })
          .catch(() => {
            // Permissions API query for microphone not supported in all browsers
          });
      } catch {
        // Fallback to default 'prompt'
      }
    }
  }, []);

  const clearTimer = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const stopListening = useCallback(() => {
    clearTimer();
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Safe ignore
      }
    }
    setIsListening(false);
    setInterimTranscript("");

    const finalVal = finalTranscriptRef.current.trim();
    if (finalVal && options?.onFinalTranscript && !isCancelledRef.current) {
      options.onFinalTranscript(finalVal);
    }
  }, [clearTimer, options]);

  const cancelListening = useCallback(() => {
    isCancelledRef.current = true;
    clearTimer();
    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort();
      } catch {
        // Safe ignore
      }
    }
    setIsListening(false);
    setTranscript("");
    setInterimTranscript("");
    setElapsedSeconds(0);
    finalTranscriptRef.current = "";
  }, [clearTimer]);

  const resetTranscript = useCallback(() => {
    setTranscript("");
    setInterimTranscript("");
    setElapsedSeconds(0);
    finalTranscriptRef.current = "";
    setErrorMessage(null);
    setErrorCode(null);
  }, []);

  const clearError = useCallback(() => {
    setErrorMessage(null);
    setErrorCode(null);
  }, []);

  const startListening = useCallback(async () => {
    if (typeof window === "undefined") return;

    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (!SpeechRecognition) {
      setErrorCode("not-supported");
      setErrorMessage("Voice input is not supported in this browser. Please type your message.");
      return;
    }

    // Cancel any previous session
    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort();
      } catch {
        // ignore
      }
    }

    isCancelledRef.current = false;
    finalTranscriptRef.current = "";
    setTranscript("");
    setInterimTranscript("");
    setErrorMessage(null);
    setErrorCode(null);
    setElapsedSeconds(0);

    try {
      const recognition = new SpeechRecognition();
      recognition.lang = effectiveLang;
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;

      recognition.onstart = () => {
        setIsListening(true);
        setPermissionState("granted");

        // 60-second safety timeout timer
        clearTimer();
        let seconds = 0;
        timerRef.current = setInterval(() => {
          seconds += 1;
          setElapsedSeconds(seconds);
          if (seconds >= maxDuration) {
            stopListening();
          }
        }, 1000);
      };

      recognition.onresult = (event: any) => {
        let currentFinal = "";
        let currentInterim = "";

        for (let i = event.resultIndex; i < event.results.length; ++i) {
          const item = event.results[i];
          const text = item[0]?.transcript || "";
          if (item.isFinal) {
            currentFinal += text + " ";
          } else {
            currentInterim += text;
          }
        }

        if (currentFinal) {
          finalTranscriptRef.current = (finalTranscriptRef.current + currentFinal).trim();
          setTranscript(finalTranscriptRef.current);
          if (options?.onTranscriptChange) {
            options.onTranscriptChange(finalTranscriptRef.current);
          }
        }

        setInterimTranscript(currentInterim);
      };

      recognition.onerror = (event: any) => {
        const errorType = event.error || "unknown";
        if (errorType === "aborted" || isCancelledRef.current) {
          return;
        }

        setErrorCode(errorType);
        const friendly = mapSpeechErrorToMessage(errorType);
        setErrorMessage(friendly);

        if (errorType === "not-allowed" || errorType === "service-not-allowed") {
          setPermissionState("denied");
        }

        clearTimer();
        setIsListening(false);
      };

      recognition.onend = () => {
        clearTimer();
        setIsListening(false);
        setInterimTranscript("");

        if (!isCancelledRef.current && finalTranscriptRef.current.trim() && options?.onFinalTranscript) {
          options.onFinalTranscript(finalTranscriptRef.current.trim());
        }
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch (_err: any) {
      clearTimer();
      setIsListening(false);
      setErrorCode("start-failed");
      setErrorMessage("Could not start speech recognition. Please check your browser settings.");
    }
  }, [clearTimer, effectiveLang, maxDuration, options, stopListening]);

  // Clean up on unmount
  useEffect(() => {
    return () => {
      clearTimer();
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // ignore
        }
      }
    };
  }, [clearTimer]);

  const fullTranscript = (transcript + (interimTranscript ? " " + interimTranscript : "")).trim();

  return {
    isSupported,
    isListening,
    transcript,
    interimTranscript,
    fullTranscript,
    elapsedSeconds,
    permissionState,
    errorMessage,
    errorCode,
    startListening,
    stopListening,
    cancelListening,
    resetTranscript,
    clearError,
  };
}

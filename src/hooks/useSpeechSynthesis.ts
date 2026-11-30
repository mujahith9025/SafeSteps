"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { useLocale } from "next-intl";
import { usePathname } from "next/navigation";

export type SpeechRate = 0.8 | 1.0 | 1.25;

export interface SpeechSynthesisOptions {
  lang?: string;
  defaultRate?: SpeechRate;
}

export interface UseSpeechSynthesisReturn {
  isSupported: boolean;
  isSpeaking: boolean;
  rate: SpeechRate;
  autoVoiceReplies: boolean;
  selectedVoice: SpeechSynthesisVoice | null;
  availableVoices: SpeechSynthesisVoice[];
  missingLanguageVoice: boolean;
  languageWarning: string | null;
  speak: (text: string, onEnd?: () => void) => void;
  speakUrgencyCard: (
    card: {
      urgency?: string;
      tier?: string;
      headline?: string;
      suggests?: string;
      summary?: string;
      actions?: string[];
      warning_signs?: string[];
    },
    onEnd?: () => void
  ) => void;
  stop: () => void;
  setRate: (rate: SpeechRate) => void;
  setAutoVoiceReplies: (enabled: boolean) => void;
  setSelectedVoice: (voice: SpeechSynthesisVoice | null) => void;
}

const STORAGE_KEY_VOICE_REPLIES = "safesteps_voice_replies_enabled";
const STORAGE_KEY_VOICE_RATE = "safesteps_voice_rate";

/**
 * Strips Markdown formatting, URLs, citation brackets, and symbols
 * so SpeechSynthesis produces smooth, natural spoken audio.
 */
export function sanitizeTextForSpeech(text: string): string {
  if (!text) return "";

  return text
    // Remove markdown links [title](url) -> title
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    // Remove bare URLs
    .replace(/https?:\/\/\S+/gi, "")
    // Remove bullet points / markdown headers
    .replace(/^[\s*#-]+/gm, "")
    // Remove bold/italics markers
    .replace(/[*_~`]/g, "")
    // Remove citation chips like [1], [Ref 2], [source 3]
    .replace(/\[(?:ref|source)?\s*\d+\]/gi, "")
    // Collapse multi-newlines and spaces
    .replace(/\n+/g, ". ")
    .replace(/\s{2,}/g, " ")
    .trim();
}

/**
 * Formats structured urgency card contents into a clean clinical reading order:
 * 1. Urgency Level
 * 2. Headline
 * 3. What to do (suggests / summary)
 * 4. Critical Warning Signs
 * (Omitting citations and buttons)
 */
export function formatUrgencyCardForSpeech(card: {
  urgency?: string;
  tier?: string;
  headline?: string;
  suggests?: string;
  summary?: string;
  actions?: string[];
  warning_signs?: string[];
}): string {
  const parts: string[] = [];

  const rawLevel = card.urgency || card.tier || "self_care";
  let levelAnnouncement = "Clinical Assessment: Self-Care Guidance.";
  if (rawLevel === "emergency") {
    levelAnnouncement = "Urgent Clinical Alert: Level 3 Emergency. Please seek emergency medical assistance immediately.";
  } else if (rawLevel === "see_doctor_soon" || rawLevel === "urgent_care" || rawLevel === "primary_care") {
    levelAnnouncement = "Clinical Assessment: Level 2, Consult a Doctor Soon.";
  }
  parts.push(levelAnnouncement);

  if (card.headline) {
    parts.push(sanitizeTextForSpeech(card.headline));
  }

  const advice = card.suggests || card.summary;
  if (advice) {
    parts.push(`Guidance: ${sanitizeTextForSpeech(advice)}`);
  }

  if (card.actions && card.actions.length > 0) {
    const spokenActions = card.actions
      .slice(0, 3)
      .map((a) => sanitizeTextForSpeech(a))
      .filter(Boolean)
      .join(". ");
    if (spokenActions) {
      parts.push(`Recommended steps: ${spokenActions}`);
    }
  }

  if (card.warning_signs && card.warning_signs.length > 0) {
    const spokenSigns = card.warning_signs
      .slice(0, 3)
      .map((s) => sanitizeTextForSpeech(s))
      .filter(Boolean)
      .join(". ");
    if (spokenSigns) {
      parts.push(`Critical warning signs to watch for: ${spokenSigns}`);
    }
  }

  return parts.join(". ");
}

export function useSpeechSynthesis(options?: SpeechSynthesisOptions): UseSpeechSynthesisReturn {
  const activeLocale = useLocale();
  const pathname = usePathname();

  const [isSupported] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return "speechSynthesis" in window && "SpeechSynthesisUtterance" in window;
  });
  const [isSpeaking, setIsSpeaking] = useState<boolean>(false);
  const [rate, setRateState] = useState<SpeechRate>(() => {
    if (typeof window === "undefined") return 1.0;
    try {
      const stored = localStorage.getItem(STORAGE_KEY_VOICE_RATE);
      if (stored) {
        const parsed = parseFloat(stored);
        if (parsed === 0.8 || parsed === 1.0 || parsed === 1.25) {
          return parsed as SpeechRate;
        }
      }
    } catch {
      // Safe ignore
    }
    return 1.0;
  });
  const [autoVoiceReplies, setAutoVoiceRepliesState] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    try {
      return localStorage.getItem(STORAGE_KEY_VOICE_REPLIES) === "true";
    } catch {
      return false;
    }
  });
  const [availableVoices, setAvailableVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [userSelectedVoice, setUserSelectedVoice] = useState<SpeechSynthesisVoice | null>(null);

  const currentUtteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const onEndCallbackRef = useRef<(() => void) | null>(null);

  // Populate installed system voices
  useEffect(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;

    const updateVoices = () => {
      const voices = window.speechSynthesis.getVoices();
      setAvailableVoices(voices);
    };

    updateVoices();
    window.speechSynthesis.onvoiceschanged = updateVoices;

    return () => {
      if ("speechSynthesis" in window) {
        window.speechSynthesis.onvoiceschanged = null;
      }
    };
  }, []);

  // Compute matched voice and warning without cascading effects
  const langCode = (options?.lang || activeLocale || "en").toLowerCase();
  let matchedVoice: SpeechSynthesisVoice | null = null;
  let missingLanguageVoice = false;
  let languageWarning: string | null = null;

  if (availableVoices.length > 0) {
    if (langCode.startsWith("ta")) {
      matchedVoice =
        availableVoices.find(
          (v) => v.lang.toLowerCase().startsWith("ta") || v.name.toLowerCase().includes("tamil")
        ) || null;
      if (!matchedVoice) {
        missingLanguageVoice = true;
        languageWarning =
          "A Tamil voice is not installed on this device. SafeSteps will speak using your device's default speech voice.";
      }
    } else if (langCode.startsWith("hi")) {
      matchedVoice =
        availableVoices.find(
          (v) => v.lang.toLowerCase().startsWith("hi") || v.name.toLowerCase().includes("hindi")
        ) || null;
      if (!matchedVoice) {
        missingLanguageVoice = true;
        languageWarning =
          "A Hindi voice is not installed on this device. SafeSteps will speak using your device's default speech voice.";
      }
    } else {
      matchedVoice =
        availableVoices.find(
          (v) =>
            v.lang.toLowerCase().includes("en-in") ||
            v.name.toLowerCase().includes("india") ||
            v.lang.toLowerCase().startsWith("en")
        ) || null;
    }
  }

  const selectedVoice =
    userSelectedVoice ||
    matchedVoice ||
    availableVoices.find((v) => v.default) ||
    availableVoices[0] ||
    null;

  // Cancel any active speech when navigating across pages/routes
  useEffect(() => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
  }, [pathname]);

  const stop = useCallback(() => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
    currentUtteranceRef.current = null;
    if (onEndCallbackRef.current) {
      onEndCallbackRef.current();
      onEndCallbackRef.current = null;
    }
  }, []);

  const speak = useCallback(
    (rawText: string, onEnd?: () => void) => {
      if (typeof window === "undefined" || !("speechSynthesis" in window)) return;

      const cleanText = sanitizeTextForSpeech(rawText);
      if (!cleanText) return;

      // Cancel previous speech before starting new one
      window.speechSynthesis.cancel();

      const utterance = new SpeechSynthesisUtterance(cleanText);
      utterance.rate = rate;

      if (selectedVoice) {
        utterance.voice = selectedVoice;
        utterance.lang = selectedVoice.lang;
      } else {
        const langCode = (options?.lang || activeLocale || "en").toLowerCase();
        utterance.lang = langCode.startsWith("ta") ? "ta-IN" : langCode.startsWith("hi") ? "hi-IN" : "en-IN";
      }

      onEndCallbackRef.current = onEnd || null;

      utterance.onstart = () => {
        setIsSpeaking(true);
      };

      utterance.onend = () => {
        setIsSpeaking(false);
        currentUtteranceRef.current = null;
        if (onEndCallbackRef.current) {
          onEndCallbackRef.current();
          onEndCallbackRef.current = null;
        }
      };

      utterance.onerror = () => {
        setIsSpeaking(false);
        currentUtteranceRef.current = null;
      };

      currentUtteranceRef.current = utterance;
      window.speechSynthesis.speak(utterance);
    },
    [activeLocale, options?.lang, rate, selectedVoice]
  );

  const speakUrgencyCard = useCallback(
    (card: any, onEnd?: () => void) => {
      const speechText = formatUrgencyCardForSpeech(card);
      speak(speechText, onEnd);
    },
    [speak]
  );

  const setRate = useCallback((newRate: SpeechRate) => {
    setRateState(newRate);
    try {
      localStorage.setItem(STORAGE_KEY_VOICE_RATE, String(newRate));
    } catch {
      // Safe ignore
    }
  }, []);

  const setAutoVoiceReplies = useCallback((enabled: boolean) => {
    setAutoVoiceRepliesState(enabled);
    try {
      localStorage.setItem(STORAGE_KEY_VOICE_REPLIES, String(enabled));
    } catch {
      // Safe ignore
    }
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  return {
    isSupported,
    isSpeaking,
    rate,
    autoVoiceReplies,
    selectedVoice,
    availableVoices,
    missingLanguageVoice,
    languageWarning,
    speak,
    speakUrgencyCard,
    stop,
    setRate,
    setAutoVoiceReplies,
    setSelectedVoice: setUserSelectedVoice,
  };
}

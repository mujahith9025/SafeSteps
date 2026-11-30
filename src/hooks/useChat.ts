"use client";

import { useState, useCallback, useRef } from "react";
import { Message, ApiChatMessage } from "@/types/chat";
import { sendMessageToApi, ChatApiError } from "@/lib/chatClient";
import { ProcessedClientImage } from "@/lib/imageClient";

/**
 * PRIVACY ARCHITECTURE NOTE (Level 1 Deliberate Design):
 * Health inquiries and symptom descriptions are held exclusively in volatile React
 * state memory. Messages are NEVER saved to localStorage, sessionStorage, cookies,
 * or a client-side database. On page reload or tab closure, all chat history is
 * immediately wiped to ensure user health privacy and zero footprint.
 */

export const INITIAL_WELCOME_MESSAGE: Message = {
  id: "welcome-message",
  role: "assistant",
  content:
    "Hello, I'm SafeSteps. Tell me what you're feeling, and I'll help guide you on the safest next steps. How can I help today?",
  timestamp: "10:14 AM",
  quick_replies: [
    "I have a headache",
    "Stomach pain & nausea",
    "Fever & cold symptoms",
    "Feeling dizzy or weak",
  ],
};

export type ChatErrorType = "error" | "rate_limit" | "offline" | "cancelled" | null;

export interface UseChatOptions {
  onEmergency?: (category?: string) => void;
  onConversationCreated?: (newId: string) => void;
  initialMessages?: Message[];
  initialConversationId?: string | null;
  initialTitle?: string;
  language?: string;
}

export function useChat(options?: UseChatOptions) {
  const [messages, setMessages] = useState<Message[]>(
    options?.initialMessages && options.initialMessages.length > 0
      ? options.initialMessages
      : [INITIAL_WELCOME_MESSAGE]
  );
  const [conversationId, setConversationId] = useState<string | null>(
    options?.initialConversationId ?? null
  );
  const [title, setTitle] = useState<string>(
    options?.initialTitle || "New health assessment"
  );
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isTakingLong, setIsTakingLong] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [errorType, setErrorType] = useState<ChatErrorType>(null);
  const [retryAfter, setRetryAfter] = useState<number | undefined>(undefined);

  // Store last sent user message content for retry support
  const lastUserTextRef = useRef<string | null>(null);
  const lastUserImageRef = useRef<ProcessedClientImage | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const latencyTimerRef = useRef<NodeJS.Timeout | null>(null);

  /**
   * Helper to format time for messages
   */
  const formatTime = (): string => {
    return new Date().toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  /**
   * Maps caught errors to friendly error types and user-facing messages
   */
  const handleCatchError = (err: unknown) => {
    if (err instanceof ChatApiError) {
      if (err.isAborted) {
        setErrorType("cancelled");
        setError("Consultation request was cancelled.");
        return;
      }
      if (err.isRateLimit) {
        setErrorType("rate_limit");
        setRetryAfter(err.retryAfter || 10);
        setError(err.message || "You're sending messages very quickly. Please wait a moment.");
        return;
      }
      if (err.isNetworkError) {
        setErrorType("offline");
        setError("You appear to be offline. Check your connection.");
        return;
      }
      setErrorType("error");
      setError(err.message || "Sorry, something went wrong. Please try again.");
      return;
    }

    setErrorType("error");
    setError("Sorry, something went wrong. Please try again.");
  };

  /**
   * Send a message to the assistant (supports optional multimodal photo)
   */
  const sendMessage = useCallback(
    async (text: string, image?: ProcessedClientImage | null) => {
      const trimmed = text.trim();
      // Block if neither text nor image, or oversized messages, or duplicate sends while loading
      if ((!trimmed && !image) || trimmed.length > 1000 || isLoading) {
        return;
      }

      // If user uploaded an image without text, supply standard descriptor
      const effectiveText = trimmed || "Uploaded health photo for review";

      // Record last user message for retry capability
      lastUserTextRef.current = effectiveText;
      lastUserImageRef.current = image || null;
      setError(null);
      setErrorType(null);
      setRetryAfter(undefined);

      const userMessage: Message = {
        id: `user-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
        role: "user",
        content: effectiveText,
        timestamp: formatTime(),
        image: image
          ? {
              dataUrl: image.dataUrl,
              fileName: image.fileName,
              fileSize: image.processedSizeBytes || image.originalSizeBytes,
            }
          : undefined,
      };

      // Immediately append user message to local state
      const updatedMessages = [...messages, userMessage];
      setMessages(updatedMessages);
      setIsLoading(true);

      // Start 8-second latency budget timer & AbortController
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      const controller = new AbortController();
      abortControllerRef.current = controller;

      if (latencyTimerRef.current) {
        clearTimeout(latencyTimerRef.current);
      }
      setIsTakingLong(false);
      latencyTimerRef.current = setTimeout(() => {
        setIsTakingLong(true);
      }, 8000);

      // Extract only role and content, capped at last 20 messages maximum
      const conversationPayload: ApiChatMessage[] = updatedMessages
        .slice(-20)
        .map(({ role, content }) => ({
          role: role === "user" ? "user" : "assistant",
          content,
        }));

      try {
        const response = await sendMessageToApi(
          conversationPayload,
          conversationId,
          options?.language,
          image
            ? {
                dataUrl: image.dataUrl,
                fileName: image.fileName,
                fileSize: image.processedSizeBytes || image.originalSizeBytes,
              }
            : null,
          controller.signal
        );

        if (response.conversationId && response.conversationId !== conversationId) {
          setConversationId(response.conversationId);
          if (options?.onConversationCreated) {
            options.onConversationCreated(response.conversationId);
          }
        }

        const assistantMessage: Message = {
          id: `asst-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
          role: "assistant",
          content: response.content,
          timestamp: formatTime(),
          type: response.type,
          result: response.result,
          quick_replies: response.quick_replies,
          sources: response.sources || response.result?.sources,
          handled_by: response.handled_by || response.result?.handled_by,
          agent: response.agent || response.result?.agent,
          is_low_confidence: response.is_low_confidence ?? response.result?.is_low_confidence,
          flags: response.flags || response.result?.flags,
          missing_information: response.missing_information,
          reportAction: response.reportAction,
          reportId: response.reportId,
          reportUrl: response.reportUrl,
        };

        setMessages((prev) => [...prev, assistantMessage]);

        // If emergency type received, trigger emergency navigation callback with category
        if (response.type === "emergency" && options?.onEmergency) {
          options.onEmergency(response.category);
        }
      } catch (err) {
        handleCatchError(err);
      } finally {
        if (latencyTimerRef.current) {
          clearTimeout(latencyTimerRef.current);
          latencyTimerRef.current = null;
        }
        setIsTakingLong(false);
        setIsLoading(false);
      }
    },
    [messages, isLoading, conversationId, options]
  );

  /**
   * Cancel in-flight consultation turn
   */
  const cancelRequest = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    if (latencyTimerRef.current) {
      clearTimeout(latencyTimerRef.current);
      latencyTimerRef.current = null;
    }
    setIsTakingLong(false);
    setIsLoading(false);
    setErrorType("cancelled");
    setError("Consultation request was cancelled.");
  }, []);

  /**
   * Retry the last attempted user query
   */
  const retry = useCallback(async () => {
    if (!lastUserTextRef.current || isLoading) {
      return;
    }
    setError(null);
    setErrorType(null);
    setRetryAfter(undefined);
    setIsLoading(true);

    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const controller = new AbortController();
    abortControllerRef.current = controller;

    if (latencyTimerRef.current) {
      clearTimeout(latencyTimerRef.current);
    }
    setIsTakingLong(false);
    latencyTimerRef.current = setTimeout(() => {
      setIsTakingLong(true);
    }, 8000);

    // Extract current conversation payload
    const conversationPayload: ApiChatMessage[] = messages
      .slice(-20)
      .map(({ role, content }) => ({
        role: role === "user" ? "user" : "assistant",
        content,
      }));

    try {
      const response = await sendMessageToApi(
        conversationPayload,
        conversationId,
        options?.language,
        lastUserImageRef.current
          ? {
              dataUrl: lastUserImageRef.current.dataUrl,
              fileName: lastUserImageRef.current.fileName,
              fileSize:
                lastUserImageRef.current.processedSizeBytes ||
                lastUserImageRef.current.originalSizeBytes,
            }
          : null,
        controller.signal
      );

      if (response.conversationId && response.conversationId !== conversationId) {
        setConversationId(response.conversationId);
        if (options?.onConversationCreated) {
          options.onConversationCreated(response.conversationId);
        }
      }

      const assistantMessage: Message = {
        id: `asst-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
        role: "assistant",
        content: response.content,
        timestamp: formatTime(),
        type: response.type,
        result: response.result,
        quick_replies: response.quick_replies,
        sources: response.sources || response.result?.sources,
        handled_by: response.handled_by || response.result?.handled_by,
        agent: response.agent || response.result?.agent,
        is_low_confidence: response.is_low_confidence ?? response.result?.is_low_confidence,
        flags: response.flags || response.result?.flags,
        missing_information: response.missing_information,
      };

      setMessages((prev) => [...prev, assistantMessage]);

      if (response.type === "emergency" && options?.onEmergency) {
        options.onEmergency(response.category);
      }
    } catch (err) {
      handleCatchError(err);
    } finally {
      if (latencyTimerRef.current) {
        clearTimeout(latencyTimerRef.current);
        latencyTimerRef.current = null;
      }
      setIsTakingLong(false);
      setIsLoading(false);
    }
  }, [messages, isLoading, conversationId, options]);

  /**
   * Reset conversation back to the initial welcome message
   */
  const resetChat = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    if (latencyTimerRef.current) {
      clearTimeout(latencyTimerRef.current);
    }
    setIsTakingLong(false);
    setMessages([
      {
        ...INITIAL_WELCOME_MESSAGE,
        timestamp: formatTime(),
      },
    ]);
    setConversationId(null);
    setTitle("New health assessment");
    setIsLoading(false);
    setError(null);
    setErrorType(null);
    setRetryAfter(undefined);
    lastUserTextRef.current = null;
  }, []);

  const clearError = useCallback(() => {
    setError(null);
    setErrorType(null);
    setRetryAfter(undefined);
  }, []);

  return {
    messages,
    conversationId,
    title,
    setTitle,
    setConversationId,
    isLoading,
    isTakingLong,
    cancelRequest,
    error,
    errorType,
    retryAfter,
    sendMessage,
    retry,
    resetChat,
    clearError,
  };
}

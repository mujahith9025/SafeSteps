import { ApiChatMessage, ApiResponse } from "@/types/chat";

export class ChatApiError extends Error {
  status?: number;
  retryAfter?: number;
  isRateLimit?: boolean;
  isNetworkError?: boolean;
  isAborted?: boolean;

  constructor(
    message: string,
    options?: { status?: number; retryAfter?: number; isNetworkError?: boolean; isAborted?: boolean }
  ) {
    super(message);
    this.name = "ChatApiError";
    this.status = options?.status;
    this.retryAfter = options?.retryAfter;
    this.isRateLimit = options?.status === 429;
    this.isNetworkError = options?.isNetworkError;
    this.isAborted = options?.isAborted;
  }
}

/**
 * Sends conversation history to the SafeSteps backend API (/api/chat).
 * Calls the real backend route and handles question, result, and emergency responses.
 */
export async function sendMessageToApi(
  messages: ApiChatMessage[],
  conversationId?: string | null,
  language?: string,
  image?: { dataUrl: string; fileName: string; fileSize?: number } | null,
  signal?: AbortSignal
): Promise<ApiResponse> {
  let response: Response;

  try {
    response = await fetch("/api/chat", {
      method: "POST",
      signal,
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messages,
        conversationId: conversationId || undefined,
        language: language || undefined,
        attachmentType: image ? "image" : undefined,
        image: image || undefined,
      }),
    });
  } catch (err: any) {
    if (err?.name === "AbortError" || signal?.aborted) {
      throw new ChatApiError("Consultation request was cancelled.", { isAborted: true });
    }
    // Network offline, DNS failure, or connection drop
    throw new ChatApiError(
      "You appear to be offline. Check your connection.",
      { isNetworkError: true }
    );
  }

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    if (response.status === 429) {
      const retryAfter =
        typeof data.retryAfter === "number" ? data.retryAfter : 10;
      throw new ChatApiError(
        data.error ||
          "You're sending messages very quickly. Please wait a moment.",
        { status: 429, retryAfter }
      );
    }

    if (response.status === 400) {
      throw new ChatApiError(
        data.error ||
          "Please verify your message and try again.",
        { status: 400 }
      );
    }

    const friendlyError =
      data.error ||
      (response.status === 504
        ? "The request took too long to complete. Please try again."
        : "Sorry, something went wrong. Please try again.");

    throw new ChatApiError(friendlyError, { status: response.status });
  }

  // Handle emergency response from checkEmergency bypass
  if (data.type === "emergency") {
    return {
      type: "emergency",
      content:
        data.reason ||
        "CRITICAL ALERT: Your symptoms may indicate an acute medical emergency. Please call emergency services (112) or go to the nearest emergency department immediately.",
      reason: data.reason,
      category: data.category,
      handled_by: data.handled_by || "Emergency Triage",
      agent: data.agent || "router",
      result: {
        urgency: "emergency",
        headline: "Please seek urgent medical care now",
        suggests:
          data.reason ||
          "The combination of symptoms described poses acute clinical risk that requires immediate emergency evaluation.",
        actions: [
          "Call Emergency Help (112) or Ambulance (108) immediately.",
          "Do not wait to see if symptoms improve on their own.",
          "Do not drive yourself to the hospital.",
          "Stay with someone while awaiting emergency assistance.",
        ],
        warning_signs: [
          "Sudden shortness of breath, bluish tint to lips, or chest pressure.",
          "Loss of consciousness, confusion, or sudden facial droop.",
        ],
        handled_by: data.handled_by || "Emergency Triage",
        agent: data.agent || "router",
      },
    };
  }

  // Handle structured result response
  if (data.type === "result") {
    const sources = Array.isArray(data.sources)
      ? data.sources
      : Array.isArray(data.result?.sources)
      ? data.result.sources
      : undefined;

    const is_low_confidence = data.is_low_confidence ?? data.result?.is_low_confidence;
    const flags = data.flags || data.result?.flags;

    return {
      type: "result",
      content: data.content || `${data.headline}\n\n${data.suggests}`,
      conversationId: data.conversationId,
      handled_by: data.handled_by,
      agent: data.agent,
      is_low_confidence,
      flags,
      sources,
      result: {
        ...(data.result || {
          urgency: data.urgency,
          headline: data.headline,
          suggests: data.suggests,
          actions: data.actions || [],
          warning_signs: data.warning_signs || [],
          sources,
          handled_by: data.handled_by,
          agent: data.agent,
        }),
        is_low_confidence,
        flags,
      },
    };
  }

  // Normal question response
  return {
    type: "question",
    content:
      data.message ||
      data.content ||
      "Could you tell me a bit more about what symptoms you are experiencing?",
    quick_replies: Array.isArray(data.quick_replies) ? data.quick_replies : [],
    sources: Array.isArray(data.sources) ? data.sources : undefined,
    conversationId: data.conversationId,
    handled_by: data.handled_by,
    agent: data.agent,
    is_low_confidence: data.is_low_confidence,
    flags: data.flags,
    missing_information: data.missing_information,
  };
}

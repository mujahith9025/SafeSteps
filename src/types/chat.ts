/**
 * Client and API chat type definitions for SafeSteps
 */

import { SourceCitation } from "./response";

export type { SourceCitation };

export type UrgencyLevel = "self_care" | "see_doctor_soon" | "emergency";

/**
 * Structured urgency result displayed in UrgencyCard component
 */
export interface UrgencyResult {
  urgency: UrgencyLevel;
  headline: string;
  suggests: string;
  actions: string[];
  warning_signs: string[];
  sources?: SourceCitation[];
  // Compatibility aliases
  tier?: string;
  summary?: string;
  warningSigns?: string[];
  handled_by?: string;
  agent?: string;
  is_low_confidence?: boolean;
  flags?: string[];
}

/**
 * Chat message model supporting questions, structured results, and emergency alerts
 */
export interface Message {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  timestamp: string;
  type?: "question" | "result" | "emergency";
  result?: UrgencyResult;
  quick_replies?: string[];
  sources?: SourceCitation[];
  handled_by?: string;
  agent?: string;
  is_low_confidence?: boolean;
  flags?: string[];
  missing_information?: string[];
  image?: {
    dataUrl: string;
    fileName: string;
    fileSize?: number;
  };
  reportAction?: {
    label: string;
    href: string;
  };
  reportId?: string;
  reportUrl?: string;
}

/**
 * Client-side conversation state
 */
export interface ChatState {
  messages: Message[];
  isLoading: boolean;
  error: string | null;
}

/**
 * Minimal payload sent to the chat API
 */
export interface ApiChatMessage {
  role: "user" | "assistant";
  content: string;
}

/**
 * Expected response structure from the chat API
 */
export interface ApiResponse {
  content: string;
  type: "question" | "result" | "emergency";
  result?: UrgencyResult;
  reason?: string;
  category?: string;
  quick_replies?: string[];
  sources?: SourceCitation[];
  conversationId?: string | null;
  handled_by?: string;
  agent?: string;
  is_low_confidence?: boolean;
  flags?: string[];
  missing_information?: string[];
  reportAction?: {
    label: string;
    href: string;
  };
  reportId?: string;
  reportUrl?: string;
}

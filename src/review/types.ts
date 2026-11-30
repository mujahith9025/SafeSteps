/**
 * SafeSteps Human-in-the-Loop Review System Types
 */

export type ReviewReason =
  | 'emergency_detected'
  | 'low_confidence'
  | 'user_unsure'
  | 'guardrail_triggered'
  | 'user_reported';

export type ReviewPriority = 'high' | 'medium' | 'low';

export type ReviewStatus = 'new' | 'in_review' | 'resolved' | 'escalated';

export type ClinicalAssessment =
  | 'appropriate'
  | 'too_cautious'
  | 'not_cautious'
  | 'unsafe';

export interface AnonymisedMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: string;
  handled_by?: string;
  agent?: string;
}

export interface AnonymisedTranscript {
  patient_context: {
    age_band: string;
    sex: string;
  };
  messages: AnonymisedMessage[];
  clinical_reasoning?: string;
  sources?: Array<{
    title: string;
    url?: string;
    publisher?: string;
  }>;
}

export interface ReviewCase {
  id: string;
  case_code: string;
  conversation_id?: string | null;
  user_id?: string;
  reasons: ReviewReason[];
  priority: ReviewPriority;
  status: ReviewStatus;
  anonymised_transcript: AnonymisedTranscript;
  assistant_urgency: string | null;
  language: string;
  assignee_id: string | null;
  assignee_name?: string | null;
  escalated_to_admin?: boolean;
  added_to_eval?: boolean;
  created_at: string;
  updated_at: string;
}

export interface ReviewFeedback {
  id: string;
  case_id: string;
  reviewer_id: string | null;
  assessment: ClinicalAssessment;
  suggested_urgency?: string | null;
  notes?: string | null;
  tags: string[];
  created_at: string;
}

export interface EvaluationScenario {
  id: string;
  case_code?: string;
  scenario_text: string;
  expected_urgency: string;
  language: string;
  category: string;
  source: string;
  created_at: string;
}

export interface ReviewAgreementMetrics {
  total_reviewed: number;
  agreement_rate: number; // percentage 0-100
  appropriate_count: number;
  too_cautious_count: number;
  not_cautious_count: number;
  unsafe_count: number;
  by_agent: Record<string, { total: number; agreed: number; agreement_rate: number }>;
  by_reason: Record<string, { total: number; agreed: number; agreement_rate: number }>;
}

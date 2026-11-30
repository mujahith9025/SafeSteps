/**
 * SafeSteps Human-in-the-Loop Review System - Flagging Engine
 * src/review/flagging.ts
 *
 * Requirements:
 * 1. Run after each assistant turn ONLY for users with share_for_review === true.
 * 2. Do NOT flag guests.
 * 3. Flag conditions:
 *    - emergency_detected: Emergency urgency or red-flag triage detection
 *    - low_confidence: Triage agent marked low confidence
 *    - guardrail_triggered: Guardrail blocked or retried a reply
 *    - user_unsure: User indicated confusion or uncertain symptoms
 *    - user_reported: User tapped "Report a problem with this answer"
 * 4. Priority rules:
 *    - emergency_detected & guardrail_triggered: 'high'
 *    - user_reported & user_unsure: 'medium'
 *    - low_confidence: 'low'
 * 5. Privacy invariant: Run anonymisation. If anonymisation fails or is uncertain, DO NOT create the case.
 */

import { anonymiseConversation, RawMessage, UserProfileContext } from './anonymise';
import { ReviewPriority, ReviewReason, ReviewCase } from './types';

export interface TurnEvaluationInput {
  userId?: string | null;
  isGuest?: boolean;
  shareForReview?: boolean | null;
  conversationId?: string | null;
  messages: RawMessage[];
  userProfile?: UserProfileContext | null;
  turnResult?: {
    type?: string;
    urgency?: string | null;
    headline?: string;
    message?: string;
    suggests?: string;
    confidence?: number;
    is_low_confidence?: boolean;
    guardrail_blocked?: boolean;
    guardrail_retried?: boolean;
    user_unsure?: boolean;
    is_emergency?: boolean;
    handled_by?: string;
    agent?: string;
    sources?: any[];
  } | null;
  reasonOverride?: ReviewReason;
  userReportDetails?: {
    reasonTag?: string;
    comment?: string;
  };
  language?: string;
  supabaseClient?: any;
}

export interface FlaggingResult {
  flagged: boolean;
  reasons: ReviewReason[];
  priority?: ReviewPriority;
  caseCode?: string;
  skippedReason?: string;
  error?: string;
}

/**
 * Calculates review priority based on clinical severity hierarchy.
 * High: emergency_detected, guardrail_triggered
 * Medium: user_reported, user_unsure
 * Low: low_confidence
 */
export function determinePriority(reasons: ReviewReason[]): ReviewPriority {
  if (reasons.includes('emergency_detected') || reasons.includes('guardrail_triggered')) {
    return 'high';
  }
  if (reasons.includes('user_reported') || reasons.includes('user_unsure')) {
    return 'medium';
  }
  return 'low';
}

/**
 * Generates human-friendly case code matching Stitch format (e.g. C-2043)
 */
export function generateCaseCode(): string {
  const num = Math.floor(2000 + Math.random() * 8000);
  return `C-${num}`;
}

/**
 * Evaluates conversation turn and flags for clinical review if criteria are met.
 */
export async function evaluateAndFlagConversation(
  input: TurnEvaluationInput
): Promise<FlaggingResult> {
  const {
    userId,
    isGuest,
    shareForReview,
    conversationId,
    messages,
    userProfile,
    turnResult,
    reasonOverride,
    userReportDetails,
    language = 'en',
    supabaseClient,
  } = input;

  // 1. Guard: Check guest status - Do NOT flag guests
  if (!userId || isGuest === true || userId.startsWith('guest-') || userId === 'guest') {
    return {
      flagged: false,
      reasons: [],
      skippedReason: 'Guest users are not flagged for review',
    };
  }

  // 2. Guard: Check consent - ONLY users who opted into share_for_review
  if (shareForReview !== true) {
    return {
      flagged: false,
      reasons: [],
      skippedReason: 'User has not opted into review sharing (share_for_review is false or not set)',
    };
  }

  // 3. Guard: Valid conversation ID
  if (!conversationId) {
    return {
      flagged: false,
      reasons: [],
      skippedReason: 'Missing conversationId',
    };
  }

  // 4. Identify Trigger Reasons
  const reasonsSet = new Set<ReviewReason>();

  if (reasonOverride) {
    reasonsSet.add(reasonOverride);
  }

  // Emergency detected
  if (
    turnResult?.urgency === 'emergency' ||
    turnResult?.is_emergency === true ||
    turnResult?.handled_by === 'Emergency Triage'
  ) {
    reasonsSet.add('emergency_detected');
  }

  // Guardrail triggered (blocked or retried)
  if (turnResult?.guardrail_blocked === true || turnResult?.guardrail_retried === true) {
    reasonsSet.add('guardrail_triggered');
  }

  // Low confidence
  if (
    turnResult?.is_low_confidence === true ||
    (typeof turnResult?.confidence === 'number' && turnResult.confidence < 0.65)
  ) {
    reasonsSet.add('low_confidence');
  }

  // User unsure
  if (turnResult?.user_unsure === true) {
    reasonsSet.add('user_unsure');
  }

  const reasons = Array.from(reasonsSet);

  if (reasons.length === 0) {
    return {
      flagged: false,
      reasons: [],
      skippedReason: 'Turn did not meet any flagging criteria',
    };
  }

  // 5. Determine Priority
  const priority = determinePriority(reasons);

  // 6. Anonymisation Pipeline (Requirement 4)
  // "If anonymisation fails or is uncertain, do not create the case."
  const anonymisation = anonymiseConversation(messages, userProfile, {
    clinical_reasoning: turnResult?.suggests || turnResult?.headline,
    sources: turnResult?.sources,
  });

  if (!anonymisation.success || !anonymisation.transcript) {
    console.warn(
      `[SafeSteps HITL Warning] Case creation aborted: Anonymisation failed or uncertain (${anonymisation.error})`
    );
    return {
      flagged: false,
      reasons,
      error: `Anonymisation uncertain: ${anonymisation.error || 'Failed validation'}`,
      skippedReason: 'Case creation aborted due to uncertain anonymisation',
    };
  }

  // 7. Persist to Database if Supabase client provided
  let caseCode = generateCaseCode();

  if (supabaseClient) {
    try {
      // Check if an unresolved case already exists for this conversation
      const { data: existingCase } = await supabaseClient
        .from('review_cases')
        .select('id, case_code, reasons, priority')
        .eq('conversation_id', conversationId)
        .in('status', ['new', 'in_review'])
        .maybeSingle();

      if (existingCase) {
        // Merge reasons & upgrade priority if higher
        caseCode = existingCase.case_code;
        const mergedReasons = Array.from(
          new Set([...(existingCase.reasons || []), ...reasons])
        );
        const mergedPriority = determinePriority(mergedReasons as ReviewReason[]);

        await supabaseClient
          .from('review_cases')
          .update({
            reasons: mergedReasons,
            priority: mergedPriority,
            anonymised_transcript: anonymisation.transcript,
            assistant_urgency: turnResult?.urgency || null,
          })
          .eq('id', existingCase.id);
      } else {
        // Insert new review case
        const { error: insertError } = await supabaseClient
          .from('review_cases')
          .insert({
            case_code: caseCode,
            conversation_id: conversationId,
            user_id: userId,
            reasons,
            priority,
            status: 'new',
            anonymised_transcript: anonymisation.transcript,
            assistant_urgency: turnResult?.urgency || null,
            language,
          });

        if (insertError) {
          console.warn('[SafeSteps HITL] review_cases insert notice:', insertError.message);
        }
      }
    } catch (dbErr: any) {
      console.warn('[SafeSteps HITL] Database persistence notice:', dbErr?.message);
    }
  }

  return {
    flagged: true,
    reasons,
    priority,
    caseCode,
  };
}

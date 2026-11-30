/**
 * SafeSteps Human-in-the-Loop Review System - Anonymisation Engine
 * src/review/anonymise.ts
 *
 * Privacy Invariants:
 * 1. Strips names, email addresses, phone numbers (multiple international & Indian formats,
 *    landlines, and Indic Tamil/Hindi digits), national IDs (Aadhaar, PAN, NHS), and physical addresses/PIN codes.
 * 2. Replaces patient profile with discrete age band and sex only.
 * 3. Drops all attachments, file links, and image base64 payloads.
 * 4. Fails safely: If anonymisation fails or sensitive patterns remain uncertain post-scrubbing,
 *    it rejects case creation.
 */

import { AnonymisedMessage, AnonymisedTranscript } from './types';

export interface RawMessage {
  id?: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  created_at?: string;
  metadata?: Record<string, any>;
  attachments?: any[];
  image_url?: string;
  files?: any[];
}

export interface UserProfileContext {
  full_name?: string | null;
  age?: number | null;
  sex?: string | null;
  gender?: string | null;
  email?: string | null;
  phone?: string | null;
}

export interface AnonymisationResult {
  success: boolean;
  transcript?: AnonymisedTranscript;
  error?: string;
  redaction_count?: number;
}

/**
 * Indic to Arabic Digit Conversion Maps
 */
const TAMIL_DIGITS: Record<string, string> = {
  '௦': '0', '௧': '1', '௨': '2', '௩': '3', '௪': '4',
  '௫': '5', '௬': '6', '௭': '7', '௮': '8', '௯': '9',
};

const DEVANAGARI_DIGITS: Record<string, string> = {
  '०': '0', '१': '1', '२': '2', '३': '3', '४': '4',
  '५': '5', '६': '6', '७': '7', '८': '8', '९': '9',
};

/**
 * Normalizes Tamil and Hindi digits to standard ASCII '0'-'9'.
 */
export function normalizeIndicDigits(input: string): string {
  if (!input) return '';
  return input
    .replace(/[\u0BE6-\u0BEF]/g, (ch) => TAMIL_DIGITS[ch] || ch)
    .replace(/[\u0966-\u096F]/g, (ch) => DEVANAGARI_DIGITS[ch] || ch);
}

/**
 * Computes privacy-safe discrete age band from numeric age.
 */
export function getAgeBand(age?: number | null): string {
  if (typeof age !== 'number' || isNaN(age) || age <= 0) {
    return 'Unknown age';
  }
  if (age < 18) return '<18 years (Pediatric)';
  if (age <= 29) return '18–29 years';
  if (age <= 39) return '30–39 years';
  if (age <= 49) return '40–49 years';
  if (age <= 59) return '50–59 years';
  if (age <= 69) return '60–69 years';
  return '70+ years (Geriatric)';
}

/**
 * Standardizes biological sex / gender disclosure.
 */
export function getStandardizedSex(sex?: string | null, gender?: string | null): string {
  const val = (sex || gender || '').toLowerCase().trim();
  if (val.includes('female') || val === 'f') return 'female';
  if (val.includes('male') || val === 'm') return 'male';
  if (val.includes('intersex')) return 'intersex';
  if (val.includes('other') || val.includes('non-binary')) return 'other';
  return 'not_disclosed';
}

/**
 * Regex Patterns for PII Scrubbing
 * Note: DIGIT includes standard ASCII digits, Tamil digits (\u0BE6-\u0BEF), and Hindi digits (\u0966-\u096F).
 */
const DIGIT = '[\\d\\u0BE6-\\u0BEF\\u0966-\\u096F]';

// 1. Email pattern
const EMAIL_REGEX = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/gi;

// 2. Aadhaar pattern: 12 digits, often formatted as 4-4-4 or 12 continuous
const AADHAAR_REGEX = new RegExp(
  `(?:\\b|\\s)(?:Aadhaar|Aadhar|UID)?[\\s:]*([2-9\\u0BE8-\\u0BEF\\u0968-\\u096F]${DIGIT}{3}[\\s-]?${DIGIT}{4}[\\s-]?${DIGIT}{4})(?:\\b|\\s)`,
  'gi'
);

// Standalone 12-digit number (strict fallback for Aadhaar even without prefix)
const STANDALONE_12_DIGIT_REGEX = new RegExp(
  `\\b${DIGIT}{4}[\\s-]${DIGIT}{4}[\\s-]${DIGIT}{4}\\b|\\b[2-9\\u0BE8-\\u0BEF\\u0968-\\u096F]${DIGIT}{11}\\b`,
  'g'
);

// 3. PAN card pattern (5 uppercase letters, 4 digits, 1 uppercase letter)
const PAN_REGEX = new RegExp(`\\b[A-Za-z]{5}${DIGIT}{4}[A-Za-z]{1}\\b`, 'gi');

// 4. NHS number pattern (10 digits, formatted as 3-3-4 or 10 digits)
const NHS_REGEX = new RegExp(
  `\\b${DIGIT}{3}[\\s-]${DIGIT}{3}[\\s-]${DIGIT}{4}\\b`,
  'g'
);

// 5. Phone number patterns:
// International formats (+91, +44, +1 etc.)
const PHONE_INTL_REGEX = new RegExp(
  `\\+${DIGIT}{1,3}[-\\s.]?(?:\\(?${DIGIT}{1,4}\\)?[-\\s.]?)?${DIGIT}{2,5}[-\\s.]?${DIGIT}{3,5}[-\\s.]?${DIGIT}{2,5}`,
  'g'
);

// Indian 10-digit mobile (starting with 6, 7, 8, 9) in standard or Indic numerals
const PHONE_INDIAN_MOBILE_REGEX = new RegExp(
  `(?:\\b|\\s)(?:0|\\+91[-\\s]?)?([6-9\\u0BEC-\\u0BEF\\u096C-\\u096F]${DIGIT}{4}[-\\s]?${DIGIT}{5})(?:\\b|\\s)`,
  'g'
);

// Landlines with area/STD code (e.g. 044-24567890, 080 23456789)
const PHONE_LANDLINE_REGEX = new RegExp(
  `\\b0${DIGIT}{2,4}[-\\s]?${DIGIT}{6,8}\\b`,
  'g'
);

// Standard US/UK/common phone with parentheses e.g. (555) 123-4567
const PHONE_PAREN_REGEX = new RegExp(
  `\\(${DIGIT}{3,4}\\)[-\\s.]?${DIGIT}{3,4}[-\\s.]?${DIGIT}{4}`,
  'g'
);

// 6. Indian Postal PIN code (6 digits, non-zero first digit)
const PINCODE_REGEX = new RegExp(
  `(?:\\b(?:PIN|pin|pincode|postal code|zip)?[\\s:]*)?\\b([1-9\\u0BE7-\\u0BEF\\u0967-\\u096F]${DIGIT}{5})\\b`,
  'gi'
);

// 7. Physical address hints
const ADDRESS_KEYWORDS = [
  'flat no', 'flat', 'door no', 'house no', 'plot no', 'apt no', 'apartment',
  'street', 'road', 'salai', 'nagar', 'colony', 'enclave', 'sector', 'layout',
  'cross', 'main road', 'gali', 'mohalla', 'post office'
];

// 8. Self-introduction patterns in English, Tamil, and Hindi
const INTRO_NAME_PATTERNS = [
  /(?:my name is|i am|i'm|this is|call me|name:)\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)*)/gi,
  /(?:என் பெயர்|நான்)\s+([\u0B80-\u0BFF]+(?:\s+[\u0B80-\u0BFF]+)*)/gi,
  /(?:मेरा नाम|मैं)\s+([\u0900-\u097F]+(?:\s+[\u0900-\u097F]+)*)\s*(?:है|हूँ)?/gi,
];

/**
 * Scrubs PII from a single text string using multi-pass pattern matching.
 */
export function scrubText(
  text: string,
  userProfile?: UserProfileContext
): { scrubbed: string; redactions: number } {
  if (!text) return { scrubbed: '', redactions: 0 };

  let current = text;
  let redactions = 0;

  // Pass 0: Drop inline attachments / base64 payloads / URLs to files
  const attachmentRegex = /data:image\/[a-zA-Z]+;base64,[^"'\s]+|https?:\/\/[^\s]+\.(?:png|jpg|jpeg|gif|webp|pdf|docx?|zip)/gi;
  if (attachmentRegex.test(current)) {
    current = current.replace(attachmentRegex, () => {
      redactions++;
      return '[Attachment removed]';
    });
  }

  // Pass 1: Scrub Email addresses
  current = current.replace(EMAIL_REGEX, () => {
    redactions++;
    return '[Email redacted]';
  });

  // Pass 2: Scrub Aadhaar numbers (with or without prefix, in ASCII/Tamil/Hindi numerals)
  current = current.replace(AADHAAR_REGEX, (match) => {
    redactions++;
    return match.replace(new RegExp(`[2-9\\u0BE8-\\u0BEF\\u0968-\\u096F]${DIGIT}{3}[\\s-]?${DIGIT}{4}[\\s-]?${DIGIT}{4}`), '[ID redacted]');
  });
  current = current.replace(STANDALONE_12_DIGIT_REGEX, () => {
    redactions++;
    return '[ID redacted]';
  });

  // Pass 3: Scrub PAN card numbers
  current = current.replace(PAN_REGEX, () => {
    redactions++;
    return '[ID redacted]';
  });

  // Pass 4: Scrub NHS numbers
  current = current.replace(NHS_REGEX, () => {
    redactions++;
    return '[ID redacted]';
  });

  // Pass 5: Scrub Phone numbers (International, Indian Mobile, Landline, Paren)
  current = current.replace(PHONE_INTL_REGEX, () => {
    redactions++;
    return '[Phone redacted]';
  });
  current = current.replace(PHONE_PAREN_REGEX, () => {
    redactions++;
    return '[Phone redacted]';
  });
  current = current.replace(PHONE_LANDLINE_REGEX, () => {
    redactions++;
    return '[Phone redacted]';
  });
  current = current.replace(PHONE_INDIAN_MOBILE_REGEX, (match) => {
    redactions++;
    return match.replace(new RegExp(`[6-9\\u0BEC-\\u0BEF\\u096C-\\u096F]${DIGIT}{4}[-\\s]?${DIGIT}{5}`), '[Phone redacted]');
  });

  // Pass 6: Scrub Indian Postal PIN Codes (with or without prefix, in ASCII/Tamil/Hindi numerals)
  current = current.replace(
    /(?:(?:PIN|pin|pincode|postal code|zip)?(?:\s*(?:is|code|no|:))?[\s:]*)?\b([1-9\u0BE7-\u0BEF\u0967-\u096F][\d\u0BE6-\u0BEF\u0966-\u096F]{5})\b/gi,
    () => {
      redactions++;
      return '[PIN redacted]';
    }
  );

  // Pass 7: Scrub known User Profile PII if provided
  if (userProfile) {
    // Scrub user's full name
    if (userProfile.full_name && userProfile.full_name.trim().length > 1) {
      const nameParts = userProfile.full_name.trim().split(/\s+/).filter((p) => p.length >= 2);
      for (const part of nameParts) {
        const escaped = part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const nameRegex = new RegExp(`\\b${escaped}\\b`, 'gi');
        if (nameRegex.test(current)) {
          current = current.replace(nameRegex, () => {
            redactions++;
            return '[Name redacted]';
          });
        }
      }
    }

    // Scrub user's email if provided
    if (userProfile.email && userProfile.email.includes('@')) {
      const escaped = userProfile.email.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const emailRegex = new RegExp(`\\b${escaped}\\b`, 'gi');
      if (emailRegex.test(current)) {
        current = current.replace(emailRegex, () => {
          redactions++;
          return '[Email redacted]';
        });
      }
    }

    // Scrub user's phone if provided
    if (userProfile.phone && userProfile.phone.length >= 7) {
      const cleanDigits = userProfile.phone.replace(/\D/g, '');
      if (cleanDigits.length >= 7) {
        const phoneRegex = new RegExp(cleanDigits.split('').join('[-\\s]?'), 'g');
        if (phoneRegex.test(current)) {
          current = current.replace(phoneRegex, () => {
            redactions++;
            return '[Phone redacted]';
          });
        }
      }
    }
  }

  // Pass 8: Scrub self-introductions ("My name is John Doe", "I am Priya")
  for (const pattern of INTRO_NAME_PATTERNS) {
    current = current.replace(pattern, (fullMatch, capturedName) => {
      redactions++;
      return fullMatch.replace(capturedName, '[Patient]');
    });
  }

  // Pass 9: Scrub physical address lines with address keywords
  // Match full multi-part street/flat/door addresses (e.g. Flat No. 4B, Emerald Heights, Anna Nagar, Chennai)
  const fullAddressRegex = /\b(?:flat|door|house|plot|apt|apartment)\s*(?:no\.?)?\s*[\w\d/-]+(?:,\s*[^,\\.\n]{2,40}){1,4}/gi;
  if (fullAddressRegex.test(current)) {
    current = current.replace(fullAddressRegex, () => {
      redactions++;
      return '[Address redacted]';
    });
  }

  for (const kw of ADDRESS_KEYWORDS) {
    const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const addrRegex = new RegExp(
      `\\b(?:${escaped})[\\s:,]+[^,\\.\\n]{2,40}(?:,[^,\\.\\n]{2,30})*`,
      'gi'
    );
    if (addrRegex.test(current)) {
      current = current.replace(addrRegex, () => {
        redactions++;
        return '[Address redacted]';
      });
    }
  }

  return { scrubbed: current, redactions };
}

/**
 * Safety Verification: Checks if any residual unredacted PII patterns exist
 * after normalization. If found, anonymisation is marked uncertain.
 */
export function verifyAnonymisationSafety(text: string): { safe: boolean; reason?: string } {
  // Transliterate any remaining Indic digits to ASCII for verification
  const normalized = normalizeIndicDigits(text);

  // 1. Residual email check
  if (EMAIL_REGEX.test(normalized)) {
    return { safe: false, reason: 'Residual email pattern detected post-scrubbing' };
  }

  // 2. Residual Aadhaar / 12-digit number check (excluding already redacted tags)
  const residual12 = /\b[2-9]\d{11}\b|\b\d{4}\s\d{4}\s\d{4}\b/;
  if (residual12.test(normalized)) {
    return { safe: false, reason: 'Residual 12-digit ID pattern detected post-scrubbing' };
  }

  // 3. Residual 10-digit phone number check
  // E.g. starts with 6, 7, 8, 9 followed by 9 digits
  const residualPhone = /\b[6-9]\d{9}\b|\b[6-9]\d{4}\s\d{5}\b|\b[6-9]\d{4}-\d{5}\b/;
  if (residualPhone.test(normalized)) {
    return { safe: false, reason: 'Residual mobile phone number detected post-scrubbing' };
  }

  return { safe: true };
}

/**
 * Main Anonymisation Entry Point
 * Takes raw messages and optional profile, returning an anonymised transcript.
 * Requirement 4: "If anonymisation fails or is uncertain, do not create the case."
 */
export function anonymiseConversation(
  messages: RawMessage[],
  profile?: UserProfileContext | null,
  options?: {
    clinical_reasoning?: string;
    sources?: Array<{ title: string; url?: string; publisher?: string }>;
  }
): AnonymisationResult {
  try {
    if (!messages || !Array.isArray(messages) || messages.length === 0) {
      return { success: false, error: 'Empty conversation transcript' };
    }

    let totalRedactions = 0;
    const anonymisedMessages: AnonymisedMessage[] = [];

    for (let i = 0; i < messages.length; i++) {
      const msg = messages[i];
      if (!msg || typeof msg.content !== 'string') {
        continue;
      }

      // Scrub content
      const { scrubbed, redactions } = scrubText(msg.content, profile || undefined);
      totalRedactions += redactions;

      // Fail-safe post-verification on each message
      const safetyCheck = verifyAnonymisationSafety(scrubbed);
      if (!safetyCheck.safe) {
        return {
          success: false,
          error: `Uncertain anonymisation at message index ${i}: ${safetyCheck.reason}`,
        };
      }

      // Strip attachments and only retain safe fields
      anonymisedMessages.push({
        id: msg.id || `msg-${i + 1}`,
        role: msg.role === 'user' ? 'user' : 'assistant',
        content: scrubbed,
        timestamp: msg.created_at || new Date().toISOString(),
        handled_by: msg.metadata?.handled_by || msg.metadata?.agent_type || undefined,
        agent: msg.metadata?.agent || undefined,
      });
    }

    if (anonymisedMessages.length === 0) {
      return { success: false, error: 'No valid messages found to anonymise' };
    }

    // Scrub clinical reasoning if provided
    let safeReasoning: string | undefined = undefined;
    if (options?.clinical_reasoning) {
      const { scrubbed } = scrubText(options.clinical_reasoning, profile || undefined);
      const reasoningSafety = verifyAnonymisationSafety(scrubbed);
      if (reasoningSafety.safe) {
        safeReasoning = scrubbed;
      }
    }

    const transcript: AnonymisedTranscript = {
      patient_context: {
        age_band: getAgeBand(profile?.age),
        sex: getStandardizedSex(profile?.sex, profile?.gender),
      },
      messages: anonymisedMessages,
      clinical_reasoning: safeReasoning,
      sources: options?.sources?.map((s) => ({
        title: s.title,
        url: s.url,
        publisher: s.publisher,
      })),
    };

    return {
      success: true,
      transcript,
      redaction_count: totalRedactions,
    };
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || 'Unexpected failure during anonymisation pipeline',
    };
  }
}

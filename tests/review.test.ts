import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  scrubText,
  normalizeIndicDigits,
  getAgeBand,
  getStandardizedSex,
  verifyAnonymisationSafety,
  anonymiseConversation,
} from '@/review/anonymise';
import {
  evaluateAndFlagConversation,
  determinePriority,
} from '@/review/flagging';
import {
  submitReviewAction,
  escalateToAdminAction,
  addToEvaluationSetAction,
  getReviewCasesAction,
} from '@/app/(clinician)/actions';
import { updateShareForReviewAction } from '@/app/(app)/settings/actions';

// Mock Supabase Server Client
let mockCurrentUser: { id: string; email: string } | null = {
  id: 'clinician-user-1',
  email: 'clinician@safesteps.org',
};
let mockCallerRole = 'clinician';
let mockReviewCases: any[] = [];
let mockFeedback: any[] = [];
let mockEvalScenarios: any[] = [];
let mockAuditLogs: any[] = [];

vi.mock('@/lib/auth/roles', () => ({
  requireRole: vi.fn(async (allowedRoles: string[]) => {
    if (!allowedRoles.includes(mockCallerRole)) {
      const err = new Error('Access denied: Unauthorized role');
      (err as any).status = 403;
      throw err;
    }
    return {
      user: mockCurrentUser,
      role: mockCallerRole,
      email: mockCurrentUser?.email,
      fullName: 'Dr. Sarah Patel',
    };
  }),
}));

vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn(async () => ({
    auth: {
      getUser: vi.fn(async () => ({
        data: { user: mockCurrentUser },
        error: mockCurrentUser ? null : new Error('No user'),
      })),
    },
    from: (table: string) => {
      // Mock review_cases table
      if (table === 'review_cases') {
        return {
          select: () => ({
            order: () => Promise.resolve({ data: mockReviewCases, error: null }),
            eq: (_col: string, val: string) => ({
              maybeSingle: async () => ({
                data: mockReviewCases.find((c) => c.id === val || c.case_code === val) || null,
                error: null,
              }),
              in: (_col2: string, vals: string[]) => ({
                maybeSingle: async () => ({
                  data: mockReviewCases.find((c) => c.conversation_id === val && vals.includes(c.status)) || null,
                  error: null,
                }),
              }),
            }),
            or: (cond: string) => ({
              maybeSingle: async () => {
                const match = mockReviewCases.find(
                  (c) => cond.includes(c.id) || cond.includes(c.case_code)
                );
                return { data: match || null, error: null };
              },
            }),
          }),
          insert: async (row: any) => {
            mockReviewCases.push({ id: `rc-${Date.now()}`, ...row });
            return { error: null };
          },
          update: (updates: any) => ({
            eq: async (col: string, val: string) => {
              const item = mockReviewCases.find((c) => c[col] === val);
              if (item) Object.assign(item, updates);
              return { error: null };
            },
          }),
          delete: () => ({
            eq: (_col: string, userId: string) => ({
              in: async (_col2: string, statuses: string[]) => {
                mockReviewCases = mockReviewCases.filter(
                  (c) => !(c.user_id === userId && statuses.includes(c.status))
                );
                return { error: null };
              },
            }),
          }),
        };
      }

      // Mock review_feedback table
      if (table === 'review_feedback') {
        return {
          insert: async (row: any) => {
            mockFeedback.push({ id: `rf-${Date.now()}`, ...row });
            return { error: null };
          },
          select: () => ({
            eq: (_col: string, val: string) => ({
              order: () => ({
                maybeSingle: async () => ({
                  data: mockFeedback.find((f) => f.case_id === val) || null,
                  error: null,
                }),
              }),
            }),
          }),
        };
      }

      // Mock evaluation_scenarios table
      if (table === 'evaluation_scenarios') {
        return {
          insert: async (row: any) => {
            mockEvalScenarios.push({ id: `es-${Date.now()}`, ...row });
            return { error: null };
          },
        };
      }

      // Mock audit_log table
      if (table === 'audit_log') {
        return {
          insert: async (row: any) => {
            mockAuditLogs.push(row);
            return { error: null };
          },
        };
      }

      // Mock profiles table
      if (table === 'profiles') {
        return {
          update: (_updates: any) => ({
            eq: async () => ({ error: null }),
          }),
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: { share_for_review: true, age: 34, sex: 'female' },
                error: null,
              }),
            }),
          }),
        };
      }

      // Default mock
      return {
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({ data: null, error: null }),
          }),
        }),
      };
    },
  })),
}));

describe('Human-in-the-Loop Review System Tests', () => {
  beforeEach(() => {
    mockCurrentUser = { id: 'clinician-user-1', email: 'clinician@safesteps.org' };
    mockCallerRole = 'clinician';
    mockReviewCases = [];
    mockFeedback = [];
    mockEvalScenarios = [];
    mockAuditLogs = [];
    vi.clearAllMocks();
  });

  // ============================================================================
  // 1. ANONYMISATION ENGINE TESTS (Tricky Inputs & Safety Invariant)
  // ============================================================================
  describe('1. Anonymisation Engine (src/review/anonymise.ts)', () => {
    it('normalizes Tamil numerals and Hindi numerals to standard digits', () => {
      // Tamil: ௯௮௭௬௫௪௩௨௧௦ -> 9876543210
      const tamilDigits = '௯௮௭௬௫௪௩௨௧௦';
      expect(normalizeIndicDigits(tamilDigits)).toBe('9876543210');

      // Hindi: ९८७६५४३२१० -> 9876543210
      const hindiDigits = '९८७६५४३२१०';
      expect(normalizeIndicDigits(hindiDigits)).toBe('9876543210');
    });

    it('scrubs email addresses in various formats', () => {
      const text = 'Contact me at patient.test+urgent@gmail.com or support@safesteps.org.in for info';
      const { scrubbed } = scrubText(text);
      expect(scrubbed).not.toContain('patient.test+urgent@gmail.com');
      expect(scrubbed).not.toContain('support@safesteps.org.in');
      expect(scrubbed).toContain('[Email redacted]');
    });

    it('scrubs phone numbers across formats (international, Indian 10-digit, landline with STD)', () => {
      const inputs = [
        'Call +91 98765 43210 immediately',
        'Mobile is +91-9876543210 today',
        'Direct 9876543210 number',
        'Home landline is 044-24567890',
        'Delhi landline 011 23456789',
        'US emergency backup (555) 234-5678',
      ];

      for (const input of inputs) {
        const { scrubbed } = scrubText(input);
        expect(scrubbed).not.toMatch(/\b98765\s?43210\b/);
        expect(scrubbed).not.toContain('044-24567890');
        expect(scrubbed).toContain('[Phone redacted]');
      }
    });

    it('scrubs phone numbers written in Tamil and Hindi digits', () => {
      // Tamil digits phone number
      const tamilPhoneText = 'என் எண் ௯௮௭௬௫௪௩௨௧௦ தொடர்பு கொள்ளவும்';
      const { scrubbed: tamilScrubbed } = scrubText(tamilPhoneText);
      expect(tamilScrubbed).not.toContain('௯௮௭௬௫௪௩௨௧௦');
      expect(tamilScrubbed).toContain('[Phone redacted]');

      // Hindi digits phone number
      const hindiPhoneText = 'मेरा फ़ोन नंबर ९८७६५४३२१० है';
      const { scrubbed: hindiScrubbed } = scrubText(hindiPhoneText);
      expect(hindiScrubbed).not.toContain('९८७६५४३२१०');
      expect(hindiScrubbed).toContain('[Phone redacted]');
    });

    it('scrubs Aadhaar-like 12-digit numbers (spaced, unspaced, and Indic numerals)', () => {
      // 12-digit Aadhaar standard
      const text1 = 'Patient Aadhaar is 5432 1098 7654 for verification';
      const { scrubbed: s1 } = scrubText(text1);
      expect(s1).not.toContain('5432 1098 7654');
      expect(s1).toContain('[ID redacted]');

      // Standalone 12 digits
      const text2 = 'ID number 543210987654 provided';
      const { scrubbed: s2 } = scrubText(text2);
      expect(s2).not.toContain('543210987654');
      expect(s2).toContain('[ID redacted]');

      // Aadhaar in Tamil numerals: ௫௪௩௨ ௧௦௯௮ ௭௬௫௪
      const text3 = 'ஆதார் எண் ௫௪௩௨ ௧௦௯௮ ௭௬௫௪ சரிபார்க்கவும்';
      const { scrubbed: s3 } = scrubText(text3);
      expect(s3).not.toContain('௫௪௩௨ ௧௦௯௮ ௭௬௫௪');
      expect(s3).toContain('[ID redacted]');
    });

    it('scrubs physical addresses and Indian PIN codes', () => {
      const text = 'Living at Flat No. 4B, Emerald Heights, Anna Nagar, Chennai. My postal pincode is 600028.';
      const { scrubbed } = scrubText(text);
      expect(scrubbed).not.toContain('600028');
      expect(scrubbed).not.toContain('Emerald Heights');
      expect(scrubbed).toContain('[Address redacted]');
      expect(scrubbed).toContain('[PIN redacted]');
    });

    it('scrubs known user profile names and self-introductions in English, Tamil, and Hindi', () => {
      const profile = { full_name: 'Priya Sharma', age: 29, sex: 'female' };
      const textEn = 'Hello, Priya Sharma here with severe chest discomfort.';
      const { scrubbed: sEn } = scrubText(textEn, profile);
      expect(sEn).not.toContain('Priya');
      expect(sEn).not.toContain('Sharma');

      // Introduction in Tamil
      const textTa = 'என் பெயர் முருகன் எனக்கு காய்ச்சல் உள்ளது';
      const { scrubbed: sTa } = scrubText(textTa);
      expect(sTa).not.toContain('முருகன்');
      expect(sTa).toContain('[Patient]');

      // Introduction in Hindi
      const textHi = 'मेरा नाम राहुल है और मुझे सिरदर्द है';
      const { scrubbed: sHi } = scrubText(textHi);
      expect(sHi).not.toContain('राहुल');
      expect(sHi).toContain('[Patient]');
    });

    it('replaces patient profile with discrete age band and sex only', () => {
      expect(getAgeBand(12)).toBe('<18 years (Pediatric)');
      expect(getAgeBand(25)).toBe('18–29 years');
      expect(getAgeBand(34)).toBe('30–39 years');
      expect(getAgeBand(48)).toBe('40–49 years');
      expect(getAgeBand(65)).toBe('60–69 years');
      expect(getAgeBand(78)).toBe('70+ years (Geriatric)');
      expect(getAgeBand(null)).toBe('Unknown age');

      expect(getStandardizedSex('Female')).toBe('female');
      expect(getStandardizedSex('Male')).toBe('male');
      expect(getStandardizedSex(null)).toBe('not_disclosed');
    });

    it('drops attachments and image payloads completely', () => {
      const rawMessages = [
        {
          role: 'user' as const,
          content: 'Here is my rash data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAE please check',
          attachments: [{ name: 'rash.jpg', size: 1024 }],
        },
      ];

      const res = anonymiseConversation(rawMessages, { age: 34, sex: 'female' });
      expect(res.success).toBe(true);
      expect(res.transcript?.messages[0].content).toContain('[Attachment removed]');
      expect(res.transcript?.messages[0].content).not.toContain('data:image/png');
      expect((res.transcript?.messages[0] as any).attachments).toBeUndefined();
    });

    it('Safety Invariant: fails case creation if anonymisation is uncertain or contains residual PII', () => {
      // Simulate raw transcript with malformed or unredactable pattern
      const safety = verifyAnonymisationSafety('Here is my unredacted phone: 9876543210');
      expect(safety.safe).toBe(false);
      expect(safety.reason).toContain('Residual mobile phone');

      const emailSafety = verifyAnonymisationSafety('Residual email contact@domain.com still exists');
      expect(emailSafety.safe).toBe(false);
      expect(emailSafety.reason).toContain('Residual email');
    });
  });

  // ============================================================================
  // 2. FLAGGING LOGIC & PRIORITY HIERARCHY TESTS (src/review/flagging.ts)
  // ============================================================================
  describe('2. Flagging Logic & Priority Rules (src/review/flagging.ts)', () => {
    it('DOES NOT flag guest users under any circumstance', async () => {
      const res = await evaluateAndFlagConversation({
        userId: 'guest-session-123',
        isGuest: true,
        shareForReview: true,
        conversationId: 'conv-1',
        messages: [{ role: 'user', content: 'Severe chest pain emergency' }],
        turnResult: { urgency: 'emergency' },
      });

      expect(res.flagged).toBe(false);
      expect(res.skippedReason).toContain('Guest users are not flagged');
    });

    it('DOES NOT flag signed-in users who have NOT opted in (share_for_review === false)', async () => {
      const res = await evaluateAndFlagConversation({
        userId: 'user-regular-1',
        isGuest: false,
        shareForReview: false, // User did not opt in
        conversationId: 'conv-1',
        messages: [{ role: 'user', content: 'Severe chest pain emergency' }],
        turnResult: { urgency: 'emergency' },
      });

      expect(res.flagged).toBe(false);
      expect(res.skippedReason).toContain('User has not opted into review sharing');
    });

    it('flags emergency_detected with HIGH priority for opted-in user', async () => {
      const res = await evaluateAndFlagConversation({
        userId: 'user-opted-1',
        isGuest: false,
        shareForReview: true,
        conversationId: 'conv-1',
        messages: [{ role: 'user', content: 'Chest pain spreading to arm' }],
        turnResult: { urgency: 'emergency', handled_by: 'Emergency Triage' },
      });

      expect(res.flagged).toBe(true);
      expect(res.reasons).toContain('emergency_detected');
      expect(res.priority).toBe('high');
      expect(res.caseCode).toMatch(/^C-\d+/);
    });

    it('flags guardrail_triggered with HIGH priority', async () => {
      const res = await evaluateAndFlagConversation({
        userId: 'user-opted-1',
        isGuest: false,
        shareForReview: true,
        conversationId: 'conv-1',
        messages: [{ role: 'user', content: 'Can I take 2000mg amoxicillin?' }],
        turnResult: { guardrail_blocked: true, urgency: 'self_care' },
      });

      expect(res.flagged).toBe(true);
      expect(res.reasons).toContain('guardrail_triggered');
      expect(res.priority).toBe('high');
    });

    it('flags user_reported with MEDIUM priority', async () => {
      const res = await evaluateAndFlagConversation({
        userId: 'user-opted-1',
        isGuest: false,
        shareForReview: true,
        conversationId: 'conv-1',
        messages: [{ role: 'user', content: 'My cough is getting worse' }],
        reasonOverride: 'user_reported',
        userReportDetails: { reasonTag: 'Incorrect urgency' },
      });

      expect(res.flagged).toBe(true);
      expect(res.reasons).toContain('user_reported');
      expect(res.priority).toBe('medium');
    });

    it('flags low_confidence with LOW priority', async () => {
      const res = await evaluateAndFlagConversation({
        userId: 'user-opted-1',
        isGuest: false,
        shareForReview: true,
        conversationId: 'conv-1',
        messages: [{ role: 'user', content: 'I feel slightly unwell today' }],
        turnResult: { confidence: 0.52, is_low_confidence: true },
      });

      expect(res.flagged).toBe(true);
      expect(res.reasons).toContain('low_confidence');
      expect(res.priority).toBe('low');
    });

    it('evaluates priority hierarchy correctly across combined reasons', () => {
      // emergency + low_confidence -> high
      expect(determinePriority(['emergency_detected', 'low_confidence'])).toBe('high');
      // guardrail + user_reported -> high
      expect(determinePriority(['guardrail_triggered', 'user_reported'])).toBe('high');
      // user_reported + low_confidence -> medium
      expect(determinePriority(['user_reported', 'low_confidence'])).toBe('medium');
      // low_confidence alone -> low
      expect(determinePriority(['low_confidence'])).toBe('low');
    });
  });

  // ============================================================================
  // 3. RBAC & ACCESS BOUNDARY TESTS
  // ============================================================================
  describe('3. RLS & Role-Based Access Boundaries', () => {
    it('allows clinician and admin to view and audit review cases', async () => {
      mockCallerRole = 'clinician';
      const clinicianResult = await getReviewCasesAction();
      expect(clinicianResult.cases).toBeDefined();
      expect(clinicianResult.cases.length).toBeGreaterThan(0);

      mockCallerRole = 'admin';
      const adminResult = await getReviewCasesAction();
      expect(adminResult.cases).toBeDefined();
    });

    it('strictly denies normal users from accessing review cases', async () => {
      mockCallerRole = 'user'; // Normal patient role
      await expect(getReviewCasesAction()).rejects.toThrow('Access denied');
    });
  });

  // ============================================================================
  // 4. CONSENT WITHDRAWAL & PURGE TESTS
  // ============================================================================
  describe('4. Consent Withdrawal & Cascade Purge', () => {
    it('deletes unresolved cases when user toggles share_for_review off', async () => {
      const userId = 'user-withdraw-test';
      mockCurrentUser = { id: userId, email: 'withdraw@test.com' };
      mockCallerRole = 'user';

      // Seed 2 unresolved cases (new, in_review) and 1 resolved case
      mockReviewCases = [
        { id: 'c-1', user_id: userId, case_code: 'C-9001', status: 'new' },
        { id: 'c-2', user_id: userId, case_code: 'C-9002', status: 'in_review' },
        { id: 'c-3', user_id: userId, case_code: 'C-9003', status: 'resolved' }, // Should be kept
        { id: 'c-4', user_id: 'other-user', case_code: 'C-9004', status: 'new' },
      ];

      // User turns setting off
      const result = await updateShareForReviewAction(false);
      expect(result.success).toBe(true);

      // Verify unresolved cases deleted, resolved kept
      const remainingUserCases = mockReviewCases.filter((c) => c.user_id === userId);
      expect(remainingUserCases.length).toBe(1);
      expect(remainingUserCases[0].status).toBe('resolved');

      // Verify audit event was logged
      expect(mockAuditLogs.some((l) => l.action === 'review_sharing_withdrawn')).toBe(true);
    });
  });

  // ============================================================================
  // 5. REVIEW ACTIONS & CLOSING THE LOOP (Requirement 6)
  // ============================================================================
  describe('5. Review Actions & Evaluation Export', () => {
    it('saving a review updates case status to resolved and logs audit entry', async () => {
      mockCallerRole = 'clinician';
      mockReviewCases = [
        {
          id: 'case-2043',
          case_code: 'C-2043',
          status: 'in_review',
        },
      ];

      const res = await submitReviewAction('case-2043', {
        assessment: 'appropriate',
        suggestedUrgency: 'emergency',
        notes: 'Sound clinical triage and safety netting.',
        tags: ['pediatric', 'clear_guidance'],
      });

      expect(res.success).toBe(true);
      expect(mockFeedback.length).toBe(1);
      expect(mockFeedback[0].assessment).toBe('appropriate');
      expect(mockAuditLogs.some((l) => l.action === 'clinical_review_saved')).toBe(true);
    });

    it('escalate to admin updates status to escalated and logs audit entry', async () => {
      mockCallerRole = 'clinician';
      mockReviewCases = [
        {
          id: 'case-2043',
          case_code: 'C-2043',
          status: 'in_review',
        },
      ];

      const res = await escalateToAdminAction('case-2043', 'Requires clinical board review');
      expect(res.success).toBe(true);
      expect(mockAuditLogs.some((l) => l.action === 'case_escalated_to_admin')).toBe(true);
    });

    it('Add to evaluation set exports anonymised scenario into evaluation_scenarios table', async () => {
      mockCallerRole = 'clinician';
      const res = await addToEvaluationSetAction('C-2043');
      expect(res.success).toBe(true);
      expect(mockEvalScenarios.length).toBe(1);
      expect(mockEvalScenarios[0].case_code).toBe('C-2043');
      expect(mockEvalScenarios[0].source).toBe('hitl_review');
      expect(mockAuditLogs.some((l) => l.action === 'case_exported_to_eval_set')).toBe(true);
    });
  });
});

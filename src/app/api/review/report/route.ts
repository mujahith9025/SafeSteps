import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { evaluateAndFlagConversation } from '@/review/flagging';

const reportSchema = z.object({
  conversationId: z.string().uuid('Invalid conversation ID'),
  messageId: z.string().optional(),
  reason: z.string().min(1, 'Reason required'),
  details: z.string().max(500, 'Details cannot exceed 500 characters').optional(),
}).strict();

export async function POST(req: NextRequest) {
  try {
    const supabase = await createClient();

    // 1. Verify authenticated user
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: 'Please sign in to report an answer.' },
        { status: 401 }
      );
    }

    // 2. Parse request payload
    const body = await req.json().catch(() => null);
    const parsed = reportSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid input data.' },
        { status: 400 }
      );
    }

    const { conversationId, reason, details } = parsed.data;

    // 3. Fetch user profile
    const { data: profile } = await supabase
      .from('profiles')
      .select('age, sex, full_name, email, share_for_review')
      .eq('id', user.id)
      .maybeSingle();

    if (!profile?.share_for_review) {
      // User has not opted in to review sharing
      return NextResponse.json(
        {
          success: true,
          message:
            'Report recorded. To allow clinical reviewers to examine anonymised flagged conversations, please enable review sharing in Settings > Privacy.',
          flagged: false,
        },
        { status: 200 }
      );
    }

    // 4. Fetch conversation messages
    const { data: dbMessages } = await supabase
      .from('messages')
      .select('id, role, content, created_at')
      .eq('conversation_id', conversationId)
      .order('created_at', { ascending: true });

    const messages = (dbMessages || []).map((m) => ({
      id: m.id,
      role: m.role as 'user' | 'assistant',
      content: m.content,
      created_at: m.created_at,
    }));

    // 5. Evaluate and flag with user_reported reason
    const result = await evaluateAndFlagConversation({
      userId: user.id,
      isGuest: false,
      shareForReview: Boolean(profile.share_for_review),
      conversationId,
      messages,
      userProfile: {
        age: profile.age,
        sex: profile.sex,
        full_name: profile.full_name || user.user_metadata?.full_name || null,
        email: profile.email || user.email,
      },
      reasonOverride: 'user_reported',
      userReportDetails: {
        reasonTag: reason,
        comment: details,
      },
      supabaseClient: supabase,
    });

    return NextResponse.json(
      {
        success: true,
        flagged: result.flagged,
        caseCode: result.caseCode,
        message: 'Thank you for your report. Our clinical team reviews flagged answers to keep SafeSteps safe.',
      },
      { status: 200 }
    );
  } catch (err: any) {
    console.error('[SafeSteps Review Report Error]:', err?.message);
    return NextResponse.json(
      { error: 'Failed to process report. Please try again later.' },
      { status: 500 }
    );
  }
}

import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { checkEmergency } from '@/safety/emergency';
import { evaluateCheckInOutcome } from '@/checkins/rules';
import { getCheckInTemplate } from '@/checkins/templates';
import { CheckIn, CheckInAnswer } from '@/checkins/types';

const checkInActionSchema = z.object({
  action: z.enum(['answer', 'skip', 'reschedule', 'cancel']).default('answer'),
  answer: z.enum(['worse', 'same', 'better']).optional(),
  note: z.string().max(1000).optional().nullable(),
  hours: z.number().min(1).max(72).optional().default(2),
}).strict();

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 });
    }

    const { data: rawCheckIn, error } = await supabase
      .from('check_ins')
      .select('*, conversations(title, id, created_at)')
      .eq('id', id)
      .eq('user_id', user.id)
      .single();

    if (error || !rawCheckIn) {
      return NextResponse.json({ error: 'Check-in not found.' }, { status: 404 });
    }

    const checkIn: CheckIn = {
      ...rawCheckIn,
      conversation_title: rawCheckIn.conversations?.title || 'Health Consultation',
    };

    const template = getCheckInTemplate(checkIn.question_key);

    return NextResponse.json({
      success: true,
      checkIn,
      template,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Server error.' }, { status: 500 });
  }
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 });
    }

    const body = await req.json().catch(() => null);
    const parsed = checkInActionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid check-in response payload.', issues: parsed.error.issues },
        { status: 400 }
      );
    }

    const { action = 'answer', answer, note, hours = 2 } = parsed.data;

    // 1. Fetch current check-in
    const { data: checkIn, error: fetchErr } = await supabase
      .from('check_ins')
      .select('*')
      .eq('id', id)
      .eq('user_id', user.id)
      .single();

    if (fetchErr || !checkIn) {
      return NextResponse.json({ error: 'Check-in not found.' }, { status: 404 });
    }

    // 2. ACTION: Reschedule
    if (action === 'reschedule') {
      const newScheduledFor = new Date(Date.now() + hours * 60 * 60 * 1000);
      const { data, error } = await supabase
        .from('check_ins')
        .update({
          scheduled_for: newScheduledFor.toISOString(),
          status: 'scheduled',
          updated_at: new Date().toISOString(),
        })
        .eq('id', id)
        .select()
        .single();

      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      return NextResponse.json({ success: true, checkIn: data, message: `Rescheduled for ${hours} hours later.` });
    }

    // 3. ACTION: Skip
    if (action === 'skip') {
      const { data, error } = await supabase
        .from('check_ins')
        .update({
          status: 'skipped',
          updated_at: new Date().toISOString(),
        })
        .eq('id', id)
        .select()
        .single();

      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      return NextResponse.json({ success: true, checkIn: data, message: 'Check-in skipped.' });
    }

    // 4. ACTION: Cancel
    if (action === 'cancel') {
      const { data, error } = await supabase
        .from('check_ins')
        .update({
          status: 'cancelled',
          updated_at: new Date().toISOString(),
        })
        .eq('id', id)
        .select()
        .single();

      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      return NextResponse.json({ success: true, checkIn: data, message: 'Check-in cancelled.' });
    }

    // 5. ACTION: Answer
    if (action === 'answer') {
      if (!answer || !['better', 'same', 'worse'].includes(answer)) {
        return NextResponse.json({ error: 'Valid answer (better, same, or worse) is required.' }, { status: 400 });
      }

      const noteText = typeof note === 'string' ? note.trim().slice(0, 300) : null;

      // ========================================================================
      // HARD CLINICAL SAFETY INVARIANT:
      // Any text entered in check-in note runs through checkEmergency() first.
      // If an emergency is detected, halt submission and redirect to /emergency!
      // ========================================================================
      if (noteText) {
        const emergencyCheck = checkEmergency(noteText);
        if (emergencyCheck.isEmergency) {
          return NextResponse.json({
            success: false,
            emergencyRedirect: true,
            category: emergencyCheck.category || 'general',
            reason: emergencyCheck.reason || 'Critical red-flag symptom detected in check-in response.',
            message: 'A potential medical emergency was identified in your notes. Please seek immediate emergency medical care.',
          });
        }
      }

      // Count prior consecutive 'same' answers for this conversation
      let consecutiveSameCount = 0;
      if (checkIn.conversation_id) {
        const { data: priorSame } = await supabase
          .from('check_ins')
          .select('id, answer')
          .eq('conversation_id', checkIn.conversation_id)
          .eq('answer', 'same')
          .neq('id', checkIn.id);

        consecutiveSameCount = priorSame?.length || 0;
      }

      // Evaluate clinical outcome
      const outcome = evaluateCheckInOutcome(
        answer as CheckInAnswer,
        consecutiveSameCount,
        checkIn.original_urgency || 'self_care'
      );

      // Save answer
      const { data: updatedCheckIn, error: updateErr } = await supabase
        .from('check_ins')
        .update({
          answer,
          answer_note: noteText,
          status: 'answered',
          answered_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq('id', id)
        .select()
        .single();

      if (updateErr) {
        return NextResponse.json({ error: updateErr.message }, { status: 500 });
      }

      return NextResponse.json({
        success: true,
        checkIn: updatedCheckIn,
        outcome,
      });
    }

    return NextResponse.json({ error: 'Unsupported action.' }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Operation failed.' }, { status: 500 });
  }
}

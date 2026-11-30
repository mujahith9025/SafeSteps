import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { calculateCheckInSchedule, MAX_CHECKINS_PER_DAY } from '@/checkins/rules';
import { inferTemplateKey } from '@/checkins/templates';
import { CheckIn, NotificationSettings } from '@/checkins/types';

const createCheckInSchema = z.object({
  conversationId: z.string().uuid().optional().nullable(),
  urgency: z.enum(['self_care', 'see_doctor_soon', 'emergency']).optional().default('self_care'),
  symptomText: z.string().max(1000).optional(),
}).strict();

export async function GET(req: NextRequest) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 });
    }

    const filter = req.nextUrl.searchParams.get('filter'); // 'all' | 'upcoming' | 'completed'

    let query = supabase
      .from('check_ins')
      .select('*, conversations(title)')
      .eq('user_id', user.id)
      .order('scheduled_for', { ascending: false });

    if (filter === 'upcoming') {
      query = query.in('status', ['scheduled', 'sent']);
    } else if (filter === 'completed') {
      query = query.in('status', ['answered', 'skipped', 'cancelled']);
    }

    const { data: rawCheckIns, error } = await query;
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const checkIns: CheckIn[] = (rawCheckIns || []).map((c: any) => ({
      ...c,
      conversation_title: c.conversations?.title || 'Health Consultation',
    }));

    // Calculate tab counts
    const allCount = checkIns.length;
    const upcomingCount = checkIns.filter((c) => c.status === 'scheduled' || c.status === 'sent').length;
    const completedCount = checkIns.filter((c) => c.status === 'answered' || c.status === 'skipped' || c.status === 'cancelled').length;

    return NextResponse.json({
      success: true,
      checkIns,
      counts: {
        all: allCount,
        upcoming: upcomingCount,
        completed: completedCount,
      },
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Failed to fetch check-ins.' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 });
    }

    const body = await req.json().catch(() => null);
    const parsed = createCheckInSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid check-in request payload.', issues: parsed.error.issues },
        { status: 400 }
      );
    }

    const { conversationId, urgency = 'self_care', symptomText } = parsed.data;

    // 1. Fetch user notification settings
    const { data: settingsData } = await supabase
      .from('notification_settings')
      .select('*')
      .eq('user_id', user.id)
      .single();

    const settings = settingsData as NotificationSettings | null;

    // 2. Count existing check-ins scheduled for today
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const { count: existingCount } = await supabase
      .from('check_ins')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', user.id)
      .gte('created_at', todayStart.toISOString());

    // 3. Compute scheduling using deterministic rules
    const schedule = calculateCheckInSchedule({
      urgency,
      fromDate: new Date(),
      settings: settings || undefined,
      existingCheckInsTodayCount: existingCount || 0,
    });

    if (!schedule.canSchedule || !schedule.scheduledFor) {
      return NextResponse.json(
        {
          success: false,
          reason: schedule.reason || 'Cannot schedule follow-up check-in.',
        },
        { status: 400 }
      );
    }

    // 4. Select deterministic question template key
    const questionKey = inferTemplateKey(symptomText);

    // 5. Insert new check-in
    const { data, error } = await supabase
      .from('check_ins')
      .insert({
        user_id: user.id,
        conversation_id: conversationId || null,
        question_key: questionKey,
        scheduled_for: schedule.scheduledFor.toISOString(),
        status: 'scheduled',
        created_at: new Date().toISOString(),
      })
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      checkIn: data,
      scheduledFor: schedule.scheduledFor.toISOString(),
      delayHours: schedule.delayHours,
      adjustedForQuietHours: schedule.adjustedForQuietHours,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Failed to schedule check-in.' }, { status: 500 });
  }
}

import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { NotificationSettings } from '@/checkins/types';
import { logAuditEntry } from '@/lib/audit';

const updateSettingsSchema = z.object({
  medicine_reminders: z.boolean().optional(),
  check_ins: z.boolean().optional(),
  browser_push: z.boolean().optional(),
  email: z.boolean().optional(),
  quiet_start: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, 'Invalid quiet_start time format').optional(),
  quiet_end: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, 'Invalid quiet_end time format').optional(),
  timezone: z.string().max(60).optional(),
}).strict();

export async function GET() {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 });
    }

    const { data, error } = await supabase
      .from('notification_settings')
      .select('*')
      .eq('user_id', user.id)
      .single();

    if (error && error.code !== 'PGRST116') {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const settings: NotificationSettings = data || {
      user_id: user.id,
      medicine_reminders: true,
      check_ins: true,
      browser_push: false,
      email: false,
      quiet_start: '22:00',
      quiet_end: '07:00',
      timezone: 'Asia/Kolkata',
    };

    return NextResponse.json({ success: true, settings });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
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
    const parsed = updateSettingsSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid settings payload.', issues: parsed.error.issues },
        { status: 400 }
      );
    }

    const {
      medicine_reminders = true,
      check_ins = true,
      browser_push = false,
      email = false,
      quiet_start = '22:00',
      quiet_end = '07:00',
      timezone = 'Asia/Kolkata',
    } = parsed.data;

    const { data, error } = await supabase
      .from('notification_settings')
      .upsert(
        {
          user_id: user.id,
          medicine_reminders: Boolean(medicine_reminders),
          check_ins: Boolean(check_ins),
          browser_push: Boolean(browser_push),
          email: Boolean(email),
          quiet_start,
          quiet_end,
          timezone,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id' }
      )
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    await logAuditEntry({
      action: 'checkin_settings_change',
      entity: 'checkins',
      userId: user.id,
      actorRole: 'user',
      outcome: 'success',
    });

    return NextResponse.json({
      success: true,
      message: 'Notification preferences saved successfully.',
      settings: data,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

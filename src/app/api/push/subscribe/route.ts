import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';

const pushSubscriptionSchema = z.object({
  subscription: z.object({
    endpoint: z.string().url('Endpoint must be a valid URL'),
    keys: z.object({
      p256dh: z.string().min(1),
      auth: z.string().min(1),
    }).strict(),
    expirationTime: z.number().nullable().optional(),
  }).strict(),
  userAgent: z.string().max(500).optional().nullable(),
}).strict();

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
    const parsed = pushSubscriptionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid push subscription payload.', issues: parsed.error.issues },
        { status: 400 }
      );
    }

    const { subscription, userAgent } = parsed.data;

    // Upsert subscription
    const { data, error } = await supabase
      .from('push_subscriptions')
      .upsert(
        {
          user_id: user.id,
          endpoint: subscription.endpoint,
          keys: subscription.keys,
          user_agent: userAgent || null,
          created_at: new Date().toISOString(),
        },
        { onConflict: 'endpoint' }
      )
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    // Also update notification_settings.browser_push = true
    await supabase
      .from('notification_settings')
      .upsert({ user_id: user.id, browser_push: true }, { onConflict: 'user_id' });

    return NextResponse.json({ success: true, subscription: data });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 });
    }

    const { searchParams } = req.nextUrl;
    const endpoint = searchParams.get('endpoint');
    const all = searchParams.get('all') === 'true';

    if (all) {
      // Unsubscribe all devices for this user
      await supabase.from('push_subscriptions').delete().eq('user_id', user.id);
      await supabase
        .from('notification_settings')
        .update({ browser_push: false })
        .eq('user_id', user.id);
    } else if (endpoint) {
      await supabase
        .from('push_subscriptions')
        .delete()
        .eq('user_id', user.id)
        .eq('endpoint', endpoint);
    } else {
      // Default delete for user
      await supabase.from('push_subscriptions').delete().eq('user_id', user.id);
      await supabase
        .from('notification_settings')
        .update({ browser_push: false })
        .eq('user_id', user.id);
    }

    return NextResponse.json({ success: true, message: 'Push subscription successfully removed.' });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

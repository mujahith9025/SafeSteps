import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { createInAppNotification } from '@/notifications/service';
import { sendWebPushNotification } from '@/notifications/webpush';
import { PushSubscriptionRecord } from '@/checkins/types';

const testNotificationSchema = z.object({
  message: z.string().max(200).optional(),
}).strict().optional();

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const parsed = testNotificationSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid test notification payload.' }, { status: 400 });
    }
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 });
    }

    // 1. Create in-app notification
    const inApp = await createInAppNotification({
      userId: user.id,
      kind: 'system',
      title: 'SafeSteps Notification Test',
      body: 'Notifications are functioning correctly on your device.',
      data: { test: true },
    });

    // 2. Fetch push subscriptions if any
    const { data: pushSubs } = await supabase
      .from('push_subscriptions')
      .select('*')
      .eq('user_id', user.id);

    let pushSent = false;
    if (pushSubs && pushSubs.length > 0) {
      for (const sub of pushSubs as PushSubscriptionRecord[]) {
        const result = await sendWebPushNotification(
          { endpoint: sub.endpoint, keys: sub.keys },
          {
            title: 'SafeSteps Test Notification',
            body: 'Notifications are functioning correctly on your device.',
            url: '/settings/notifications',
          }
        );
        if (result.success) pushSent = true;
      }
    }

    return NextResponse.json({
      success: true,
      message: 'Test notification delivered successfully.',
      inAppId: inApp?.id,
      pushSent,
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || 'Failed to dispatch test notification.' },
      { status: 500 }
    );
  }
}

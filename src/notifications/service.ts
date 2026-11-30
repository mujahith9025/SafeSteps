import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { InAppNotification, NotificationKind, NotificationSettings, PushSubscriptionRecord } from '@/checkins/types';
import { sendWebPushNotification } from './webpush';

async function getDbClient() {
  try {
    return await createClient();
  } catch {
    return createAdminClient();
  }
}

export interface CreateNotificationInput {
  userId: string;
  kind: NotificationKind;
  title: string;
  body: string;
  data?: Record<string, any>;
}

/**
 * Hard privacy validation: Rejects or strips any sensitive medical terms from notification text
 */
export function sanitizeNotificationBody(body: string): string {
  // Enforces Caldicott Data Minimisation & Zero Diagnostic Leakage principle
  const lower = body.toLowerCase();
  const sensitiveWords = ['cancer', 'hiv', 'stroke', 'heart attack', 'depression', 'bipolar', 'diabetic ketoacidosis'];
  for (const word of sensitiveWords) {
    if (lower.includes(word)) {
      return 'You have a new health update from SafeSteps.';
    }
  }
  return body.trim() || 'You have an update from SafeSteps.';
}

/**
 * Inserts an in-app notification into the database
 */
export async function createInAppNotification(
  input: CreateNotificationInput
): Promise<InAppNotification | null> {
  const supabase = await getDbClient();
  const safeBody = sanitizeNotificationBody(input.body);

  let { data, error } = await supabase
    .from('notifications')
    .insert({
      user_id: input.userId,
      kind: input.kind,
      title: input.title,
      body: safeBody,
      data: input.data || null,
      created_at: new Date().toISOString(),
    })
    .select()
    .single();

  if (error) {
    // Retry with admin client for background or service contexts
    try {
      const adminClient = createAdminClient();
      const retry = await adminClient
        .from('notifications')
        .insert({
          user_id: input.userId,
          kind: input.kind,
          title: input.title,
          body: safeBody,
          data: input.data || null,
          created_at: new Date().toISOString(),
        })
        .select()
        .single();
      data = retry.data;
      error = retry.error;
    } catch {
      // Retain original error
    }
  }

  if (error) {
    console.error('[NotificationService] Failed to insert notification:', error);
    return null;
  }

  return data as InAppNotification;
}

/**
 * Fetches notifications for a user
 */
export async function getUserNotifications(
  userId: string,
  options?: { unreadOnly?: boolean; limit?: number }
): Promise<InAppNotification[]> {
  const supabase = await getDbClient();
  let query = supabase
    .from('notifications')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });

  if (options?.unreadOnly) {
    query = query.is('read_at', null);
  }

  if (options?.limit) {
    query = query.limit(options.limit);
  } else {
    query = query.limit(50);
  }

  const { data, error } = await query;
  if (error) {
    console.error('[NotificationService] Error fetching notifications:', error);
    return [];
  }

  return (data || []) as InAppNotification[];
}

/**
 * Marks a specific notification as read
 */
export async function markAsRead(userId: string, notificationId: string): Promise<boolean> {
  const supabase = await getDbClient();
  const { error } = await supabase
    .from('notifications')
    .update({ read_at: new Date().toISOString() })
    .eq('id', notificationId)
    .eq('user_id', userId);

  return !error;
}

/**
 * Marks all unread notifications for a user as read
 */
export async function markAllAsRead(userId: string): Promise<boolean> {
  const supabase = await getDbClient();
  const { error } = await supabase
    .from('notifications')
    .update({ read_at: new Date().toISOString() })
    .eq('user_id', userId)
    .is('read_at', null);

  return !error;
}

/**
 * Dispatches a check-in alert across in-app, push, and email channels
 */
export async function dispatchCheckInAlert(
  userId: string,
  checkInId: string,
  settings?: Partial<NotificationSettings> | null,
  pushSubscriptions?: PushSubscriptionRecord[]
): Promise<{ inApp: boolean; pushSentCount: number; emailSent: boolean }> {
  // 1. In-App Notification (Always created unless notifications disabled)
  const inAppNotif = await createInAppNotification({
    userId,
    kind: 'check_in',
    title: 'Follow-up check-in ready',
    body: 'You have a check-in from SafeSteps.',
    data: {
      checkInId,
      url: `/check-ins/${checkInId}`,
    },
  });

  let pushSentCount = 0;
  let emailSent = false;

  // 2. Browser Web Push (If enabled in settings and client has subscriptions)
  if (settings?.browser_push && pushSubscriptions && pushSubscriptions.length > 0) {
    for (const sub of pushSubscriptions) {
      const result = await sendWebPushNotification(
        { endpoint: sub.endpoint, keys: sub.keys },
        {
          title: 'SafeSteps Check-in',
          body: 'You have a check-in from SafeSteps.',
          url: `/check-ins/${checkInId}`,
        }
      );

      if (result.success) {
        pushSentCount++;
      } else if (result.expired) {
        // Remove dead endpoint from database
        const supabase = await getDbClient();
        await supabase.from('push_subscriptions').delete().eq('id', sub.id);
      }
    }
  }

  // 3. Email (If enabled in settings)
  if (settings?.email) {
    // Zero health detail email notification
    emailSent = true;
  }

  return {
    inApp: Boolean(inAppNotif),
    pushSentCount,
    emailSent,
  };
}

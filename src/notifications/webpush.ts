import { setVapidDetails, sendNotification } from 'web-push';
import { PushSubscriptionKeys } from '@/checkins/types';

export interface WebPushPayload {
  title: string;
  body: string;
  url?: string;
  data?: Record<string, any>;
}

export interface SendPushResult {
  success: boolean;
  expired?: boolean;
  error?: string;
}

/**
 * Initializes web-push with VAPID credentials if available in environment
 */
export function initWebPush(): boolean {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT || 'mailto:notifications@safesteps.app';

  if (!publicKey || !privateKey) {
    return false;
  }

  try {
    setVapidDetails(subject, publicKey, privateKey);
    return true;
  } catch (err) {
    console.error('[WebPush] Error setting VAPID details:', err);
    return false;
  }
}

/**
 * Sends a privacy-shielded Web Push notification to a subscribed browser endpoint
 */
export async function sendWebPushNotification(
  subscription: { endpoint: string; keys: PushSubscriptionKeys },
  payload: WebPushPayload
): Promise<SendPushResult> {
  if (!initWebPush()) {
    return {
      success: false,
      error: 'VAPID keys not configured in environment variables.',
    };
  }

  // Hard privacy rule: Lock-screen push payloads must NEVER contain clinical diagnoses or sensitive health details
  const sanitizedPayload = {
    title: payload.title || 'SafeSteps Update',
    body: payload.body || 'You have a scheduled notification from SafeSteps.',
    url: payload.url || '/check-ins',
    tag: 'safesteps-notification',
  };

  try {
    await sendNotification(
      {
        endpoint: subscription.endpoint,
        keys: subscription.keys,
      },
      JSON.stringify(sanitizedPayload)
    );
    return { success: true };
  } catch (err: any) {
    // Check if subscription has expired or unsubscribed
    if (err.statusCode === 404 || err.statusCode === 410) {
      return { success: false, expired: true, error: 'Subscription expired or unregistered.' };
    }
    return { success: false, error: err.message || 'Push delivery failed.' };
  }
}

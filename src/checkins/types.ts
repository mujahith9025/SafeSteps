/**
 * SafeSteps Check-ins & Notification Types
 */

export type CheckInStatus = 'scheduled' | 'sent' | 'answered' | 'skipped' | 'cancelled';
export type CheckInAnswer = 'better' | 'same' | 'worse';

export interface CheckIn {
  id: string;
  user_id: string;
  conversation_id: string | null;
  question_key: string;
  scheduled_for: string; // ISO string
  status: CheckInStatus;
  answer?: CheckInAnswer | null;
  answer_note?: string | null;
  answered_at?: string | null;
  created_at: string;
  updated_at?: string;
  // Hydrated consultation summary
  conversation_title?: string;
  original_urgency?: string;
}

export interface NotificationSettings {
  user_id: string;
  medicine_reminders: boolean;
  check_ins: boolean;
  browser_push: boolean;
  email: boolean;
  quiet_start: string; // HH:mm format e.g. "22:00"
  quiet_end: string;   // HH:mm format e.g. "07:00"
  timezone: string;    // IANA timezone e.g. "Asia/Kolkata"
  created_at?: string;
  updated_at?: string;
}

export interface PushSubscriptionKeys {
  p256dh: string;
  auth: string;
}

export interface PushSubscriptionRecord {
  id: string;
  user_id: string;
  endpoint: string;
  keys: PushSubscriptionKeys;
  user_agent?: string | null;
  created_at: string;
}

export type NotificationKind = 'check_in' | 'medicine_reminder' | 'system' | 'interaction';

export interface InAppNotification {
  id: string;
  user_id: string;
  kind: NotificationKind;
  title: string;
  body: string;
  data?: {
    checkInId?: string;
    url?: string;
    medicineId?: string;
    conversationId?: string;
  } | null;
  read_at?: string | null;
  created_at: string;
}

export interface CheckInOutcome {
  outcome: 'improving' | 'escalate_doctor' | 'monitor';
  title: string;
  guidance: string;
  badge: 'green' | 'amber' | 'blue';
  recommendDoctorVisit: boolean;
}

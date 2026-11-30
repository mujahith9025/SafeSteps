import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { getUserNotifications, markAsRead, markAllAsRead } from '@/notifications/service';

const notificationActionSchema = z.object({
  action: z.enum(['mark_all_read', 'mark_read']),
  notificationId: z.string().uuid().optional(),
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

    const unreadOnly = req.nextUrl.searchParams.get('unread') === 'true';
    const limitParam = req.nextUrl.searchParams.get('limit');
    const limit = limitParam ? parseInt(limitParam, 10) : 50;

    const notifications = await getUserNotifications(user.id, { unreadOnly, limit });
    const unreadCount = notifications.filter((n) => !n.read_at).length;

    return NextResponse.json({
      success: true,
      notifications,
      unreadCount,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Failed to fetch notifications.' }, { status: 500 });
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
    const parsed = notificationActionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid notification action request.', issues: parsed.error.issues },
        { status: 400 }
      );
    }

    const { action, notificationId } = parsed.data;

    if (action === 'mark_all_read') {
      await markAllAsRead(user.id);
      return NextResponse.json({ success: true, message: 'All notifications marked as read.' });
    }

    if (action === 'mark_read' && notificationId) {
      await markAsRead(user.id, notificationId);
      return NextResponse.json({ success: true, message: 'Notification marked as read.' });
    }

    return NextResponse.json({ error: 'Invalid action parameter.' }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Operation failed.' }, { status: 500 });
  }
}

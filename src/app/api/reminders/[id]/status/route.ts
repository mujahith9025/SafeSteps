import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { z } from 'zod'

const statusSchema = z.object({
  status: z.enum(['taken', 'skipped', 'pending']),
})

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const supabase = await createClient()
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 })
    }

    const body = await req.json()
    const parsed = statusSchema.safeParse(body)

    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid status. Must be taken, skipped, or pending.' }, { status: 400 })
    }

    const { data: updated, error } = await supabase
      .from('reminder_events')
      .update({
        status: parsed.data.status,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .eq('user_id', user.id)
      .select()
      .single()

    if (error || !updated) {
      return NextResponse.json({ error: 'Reminder event not found or update failed.' }, { status: 404 })
    }

    return NextResponse.json({ event: updated })
  } catch (error: any) {
    return NextResponse.json(
      { error: error?.message || 'Failed to update reminder status.' },
      { status: 500 }
    )
  }
}

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { invalidateTrendsCache } from '@/agents/trends'

export async function DELETE(
  _req: NextRequest,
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
      return NextResponse.json({ error: 'Unauthorized. Please sign in.' }, { status: 401 })
    }

    // Retrieve reading first to know metric for cache invalidation
    const { data: reading } = await supabase
      .from('health_readings')
      .select('id, metric, user_id')
      .eq('id', id)
      .eq('user_id', user.id)
      .single()

    const { error: deleteError } = await supabase
      .from('health_readings')
      .delete()
      .eq('id', id)
      .eq('user_id', user.id)

    if (deleteError) {
      console.error('[API /api/trends/[id] DELETE] Error:', deleteError)
      return NextResponse.json({ error: 'Failed to delete health reading.' }, { status: 500 })
    }

    if (reading) {
      invalidateTrendsCache(user.id, reading.metric)
    }

    return NextResponse.json({ success: true, id })
  } catch (error: any) {
    console.error('[API /api/trends/[id] DELETE] Unexpected error:', error)
    return NextResponse.json(
      { error: error?.message || 'Failed to delete health reading.' },
      { status: 500 }
    )
  }
}

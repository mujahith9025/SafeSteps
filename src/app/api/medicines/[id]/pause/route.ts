import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'

const pauseMedicineSchema = z.object({
  paused: z.boolean().optional(),
}).strict()

export async function PATCH(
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

    const body = await req.json().catch(() => ({}))
    const parsed = pauseMedicineSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid pause state payload.', issues: parsed.error.issues },
        { status: 400 }
      )
    }

    // If explicit paused state provided, use it, otherwise toggle
    let newPausedState: boolean
    if (typeof parsed.data.paused === 'boolean') {
      newPausedState = parsed.data.paused
    } else {
      const { data: current, error: fetchErr } = await supabase
        .from('user_medicines')
        .select('paused')
        .eq('id', id)
        .eq('user_id', user.id)
        .single()

      if (fetchErr || !current) {
        return NextResponse.json({ error: 'Medicine not found.' }, { status: 404 })
      }

      newPausedState = !current.paused
    }

    const { data: updated, error } = await supabase
      .from('user_medicines')
      .update({
        paused: newPausedState,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .eq('user_id', user.id)
      .select()
      .single()

    if (error || !updated) {
      return NextResponse.json({ error: 'Failed to update pause state.' }, { status: 500 })
    }

    return NextResponse.json({ medicine: updated })
  } catch (error: any) {
    return NextResponse.json(
      { error: error?.message || 'Failed to toggle pause.' },
      { status: 500 }
    )
  }
}

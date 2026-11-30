import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { userMedicineSchema } from '@/medications/validation'

export async function GET(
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
      return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 })
    }

    const { data: medicine, error } = await supabase
      .from('user_medicines')
      .select('*')
      .eq('id', id)
      .eq('user_id', user.id)
      .single()

    if (error || !medicine) {
      return NextResponse.json({ error: 'Medicine not found.' }, { status: 404 })
    }

    return NextResponse.json({ medicine })
  } catch (error: any) {
    return NextResponse.json(
      { error: error?.message || 'Failed to fetch medicine.' },
      { status: 500 }
    )
  }
}

export async function PUT(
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
    const parsed = userMedicineSchema.safeParse(body)

    if (!parsed.success) {
      const issues = parsed.error.issues.map((i) => i.message)
      return NextResponse.json(
        { error: issues[0] || 'Invalid medication details.', issues },
        { status: 400 }
      )
    }

    const { data: updated, error } = await supabase
      .from('user_medicines')
      .update({
        name: parsed.data.name,
        generic_name: parsed.data.generic_name || null,
        purpose: parsed.data.purpose || null,
        schedule: parsed.data.schedule,
        dose_text: parsed.data.dose_text || null,
        start_date: parsed.data.start_date,
        end_date: parsed.data.end_date || null,
        reminders_enabled: parsed.data.reminders_enabled ?? true,
        paused: parsed.data.paused ?? false,
        notes: parsed.data.notes || null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .eq('user_id', user.id)
      .select()
      .single()

    if (error || !updated) {
      return NextResponse.json(
        { error: 'Failed to update medicine. Medicine not found.' },
        { status: 404 }
      )
    }

    return NextResponse.json({ medicine: updated })
  } catch (error: any) {
    return NextResponse.json(
      { error: error?.message || 'Failed to update medicine.' },
      { status: 500 }
    )
  }
}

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
      return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 })
    }

    const { error } = await supabase
      .from('user_medicines')
      .delete()
      .eq('id', id)
      .eq('user_id', user.id)

    if (error) {
      return NextResponse.json({ error: 'Failed to delete medicine.' }, { status: 500 })
    }

    return NextResponse.json({ success: true })
  } catch (error: any) {
    return NextResponse.json(
      { error: error?.message || 'Failed to delete medicine.' },
      { status: 500 }
    )
  }
}

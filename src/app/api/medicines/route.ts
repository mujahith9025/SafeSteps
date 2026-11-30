import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { userMedicineSchema } from '@/medications/validation'
import { getMedicinesPageData, createMedicine } from '@/lib/medicines'
import { logAuditEntry } from '@/lib/audit'

export async function GET() {
  try {
    const supabase = await createClient()
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized. Please sign in.' }, { status: 401 })
    }

    const pageData = await getMedicinesPageData(supabase, user.id)
    return NextResponse.json(pageData)
  } catch (error: any) {
    console.error('[API /api/medicines GET] Error:', error)
    return NextResponse.json(
      { error: error?.message || 'Failed to load medicines.' },
      { status: 500 }
    )
  }
}

export async function POST(req: NextRequest) {
  try {
    const supabase = await createClient()
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized. Please sign in.' }, { status: 401 })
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

    const newMedicine = await createMedicine(supabase, user.id, parsed.data)

    await logAuditEntry({
      action: 'medication_settings_change',
      entity: 'medications',
      userId: user.id,
      actorRole: 'user',
      outcome: 'success',
    })

    return NextResponse.json({ medicine: newMedicine }, { status: 201 })
  } catch (error: any) {
    console.error('[API /api/medicines POST] Error:', error)
    return NextResponse.json(
      { error: error?.message || 'Failed to add medicine.' },
      { status: 500 }
    )
  }
}

import { NextRequest, NextResponse } from 'next/server'
import { requireRole } from '@/lib/auth/roles'
import { checkAdminRateLimit, getClientIp } from '@/lib/rateLimit'
import { getAdminUsersAction, updateUserRoleAction } from '@/app/(admin)/actions'

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  try {
    const adminUser = await requireRole(['admin'], { isApi: true })
    const ip = getClientIp(req.headers)
    const rateLimit = checkAdminRateLimit(`${adminUser.user.id}:${ip}`)

    if (!rateLimit.allowed) {
      return NextResponse.json(
        { error: 'Too Many Requests', message: 'Rate limit exceeded.' },
        { status: 429, headers: { 'Retry-After': String(Math.ceil((rateLimit.resetTime - Date.now()) / 1000)) } }
      )
    }

    const { searchParams } = new URL(req.url)
    const search = searchParams.get('q') || ''
    const role = searchParams.get('role') || 'all'

    const res = await getAdminUsersAction(search, role)
    if (!res.success) {
      return NextResponse.json({ error: res.error }, { status: 500 })
    }

    return NextResponse.json(res.data)
  } catch (err: any) {
    if (err instanceof Response) return err
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 })
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const adminUser = await requireRole(['admin'], { isApi: true })
    const ip = getClientIp(req.headers)
    const rateLimit = checkAdminRateLimit(`${adminUser.user.id}:${ip}`)

    if (!rateLimit.allowed) {
      return NextResponse.json(
        { error: 'Too Many Requests', message: 'Rate limit exceeded.' },
        { status: 429, headers: { 'Retry-After': String(Math.ceil((rateLimit.resetTime - Date.now()) / 1000)) } }
      )
    }

    const body = await req.json()
    const { userId, role, reason } = body

    if (!userId || !role) {
      return NextResponse.json({ error: 'Missing userId or role parameter' }, { status: 400 })
    }

    const res = await updateUserRoleAction(userId, role, reason)
    if (!res.success) {
      return NextResponse.json({ error: res.error }, { status: 400 })
    }

    return NextResponse.json({ success: true })
  } catch (err: any) {
    if (err instanceof Response) return err
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 })
  }
}

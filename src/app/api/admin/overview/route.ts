import { NextRequest, NextResponse } from 'next/server'
import { requireRole } from '@/lib/auth/roles'
import { checkAdminRateLimit, getClientIp } from '@/lib/rateLimit'
import { getAdminOverviewStatsAction } from '@/app/(admin)/actions'

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  try {
    const adminUser = await requireRole(['admin'], { isApi: true })
    const ip = getClientIp(req.headers)
    const rateLimit = checkAdminRateLimit(`${adminUser.user.id}:${ip}`)

    if (!rateLimit.allowed) {
      return NextResponse.json(
        { error: 'Too Many Requests', message: 'Rate limit exceeded for admin routes.' },
        {
          status: 429,
          headers: {
            'Retry-After': String(Math.ceil((rateLimit.resetTime - Date.now()) / 1000)),
          },
        }
      )
    }

    const res = await getAdminOverviewStatsAction()
    if (!res.success) {
      return NextResponse.json({ error: res.error }, { status: 500 })
    }

    return NextResponse.json(res.data)
  } catch (err: any) {
    if (err instanceof Response) return err
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 })
  }
}

import { NextRequest, NextResponse } from 'next/server'
import { requireRole } from '@/lib/auth/roles'
import { checkAdminRateLimit, getClientIp } from '@/lib/rateLimit'
import { getAdminAuditLogsAction, exportAuditLogCsvAction } from '@/app/(admin)/actions'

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
    const role = searchParams.get('role') || 'ALL'
    const outcome = searchParams.get('outcome') || 'ALL'
    const page = parseInt(searchParams.get('page') || '1', 10)
    const limit = parseInt(searchParams.get('limit') || '20', 10)

    const res = await getAdminAuditLogsAction({ search, role, outcome, page, limit })
    if (!res.success) {
      return NextResponse.json({ error: res.error }, { status: 500 })
    }

    return NextResponse.json({
      events: res.data,
      totalCount: res.totalCount,
    })
  } catch (err: any) {
    if (err instanceof Response) return err
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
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

    const res = await exportAuditLogCsvAction()
    if (!res.success || !res.csv) {
      return NextResponse.json({ error: res.error || 'Export failed.' }, { status: 500 })
    }

    return new NextResponse(res.csv, {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="safesteps_audit_log_${new Date().toISOString().split('T')[0]}.csv"`,
      },
    })
  } catch (err: any) {
    if (err instanceof Response) return err
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 })
  }
}

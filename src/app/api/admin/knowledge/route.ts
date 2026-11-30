import { NextRequest, NextResponse } from 'next/server'
import { requireRole } from '@/lib/auth/roles'
import { checkAdminRateLimit, getClientIp } from '@/lib/rateLimit'
import {
  getKnowledgeBaseDocsAction,
  uploadAndIndexDocAction,
  deleteDocAction,
} from '@/app/(admin)/actions'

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

    const res = await getKnowledgeBaseDocsAction()
    if (!res.success) {
      return NextResponse.json({ error: res.error }, { status: 500 })
    }

    return NextResponse.json(res.data)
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

    const formData = await req.formData()
    const res = await uploadAndIndexDocAction(formData)

    if (!res.success) {
      return NextResponse.json({ error: res.error }, { status: 400 })
    }

    return NextResponse.json({ success: true, docId: res.docId, chunksCount: res.chunksCount })
  } catch (err: any) {
    if (err instanceof Response) return err
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 })
  }
}

export async function DELETE(req: NextRequest) {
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
    const docId = searchParams.get('id')
    if (!docId) {
      return NextResponse.json({ error: 'Missing document id parameter' }, { status: 400 })
    }

    const res = await deleteDocAction(docId)
    if (!res.success) {
      return NextResponse.json({ error: res.error }, { status: 500 })
    }

    return NextResponse.json({ success: true })
  } catch (err: any) {
    if (err instanceof Response) return err
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 })
  }
}

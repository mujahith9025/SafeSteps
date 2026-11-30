import React from 'react'
import { getAdminAuditLogsAction } from '@/app/(admin)/actions'
import { AdminAuditClient } from './AdminAuditClient'

export const dynamic = 'force-dynamic'

export default async function AdminAuditPage() {
  const res = await getAdminAuditLogsAction()

  return (
    <AdminAuditClient
      initialEvents={res.success && res.data ? res.data : []}
      initialTotal={res.totalCount || 0}
    />
  )
}

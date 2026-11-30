import React from 'react'
import { getAdminUsersAction } from '@/app/(admin)/actions'
import { AdminUsersClient } from './AdminUsersClient'

export const dynamic = 'force-dynamic'

export default async function AdminUsersPage() {
  const res = await getAdminUsersAction()

  return <AdminUsersClient initialUsers={res.success && res.data ? res.data : []} />
}

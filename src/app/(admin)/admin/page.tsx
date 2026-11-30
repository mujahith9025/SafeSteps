import React from 'react'
import { getAdminOverviewStatsAction, getAdminSystemHealthAction } from '@/app/(admin)/actions'
import { AdminOverviewClient } from './AdminOverviewClient'

export const dynamic = 'force-dynamic'

export default async function AdminOverviewPage() {
  const [statsRes, healthRes] = await Promise.all([
    getAdminOverviewStatsAction(),
    getAdminSystemHealthAction(),
  ])

  if (!statsRes.success || !statsRes.data) {
    return (
      <div className="p-8 text-center text-red-600 bg-red-50 rounded-2xl border border-red-200">
        <h2 className="text-lg font-bold">Failed to load platform overview</h2>
        <p className="text-sm mt-1">{statsRes.error || 'Unknown error occurred.'}</p>
      </div>
    )
  }

  return (
    <AdminOverviewClient
      initialStats={statsRes.data}
      healthData={healthRes.success ? healthRes.data : undefined}
    />
  )
}

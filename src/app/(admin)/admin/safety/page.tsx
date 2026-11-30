import React from 'react'
import { getAdminSafetyQualityAction } from '@/app/(admin)/actions'
import { AdminSafetyClient } from './AdminSafetyClient'

export const dynamic = 'force-dynamic'

export default async function AdminSafetyPage() {
  const res = await getAdminSafetyQualityAction()

  if (!res.success || !res.data) {
    return (
      <div className="p-8 text-center text-red-600 bg-red-50 rounded-2xl border border-red-200">
        <h2 className="text-lg font-bold">Failed to load safety metrics</h2>
        <p className="text-sm mt-1">{res.error || 'Unknown error occurred.'}</p>
      </div>
    )
  }

  return <AdminSafetyClient initialData={res.data} />
}

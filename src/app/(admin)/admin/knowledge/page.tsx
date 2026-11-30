import React from 'react'
import { getKnowledgeBaseDocsAction } from '@/app/(admin)/actions'
import { AdminKnowledgeClient } from './AdminKnowledgeClient'

export const dynamic = 'force-dynamic'

export default async function AdminKnowledgePage() {
  const res = await getKnowledgeBaseDocsAction()

  return <AdminKnowledgeClient initialDocs={res.success && res.data ? res.data : []} />
}

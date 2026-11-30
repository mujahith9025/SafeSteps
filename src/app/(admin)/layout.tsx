import React, { Suspense } from 'react'
import { requireRole } from '@/lib/auth/roles'
import { AdminShellClient } from '@/components/shell'

export const dynamic = 'force-dynamic'

interface AdminLayoutProps {
  children: React.ReactNode
}

async function AdminShellContainer({ children }: { children: React.ReactNode }) {
  const userWithRole = await requireRole(['admin'], {
    returnUrl: '/admin',
  })

  const userInfo = {
    id: userWithRole.user.id,
    name: userWithRole.fullName || userWithRole.user.email || 'System Administrator',
    email: userWithRole.email,
    role: userWithRole.role,
  }

  return <AdminShellClient user={userInfo}>{children}</AdminShellClient>
}

export default function AdminLayout({ children }: AdminLayoutProps) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#F8F9FF] flex items-center justify-center">
          <div className="w-10 h-10 rounded-2xl bg-blue-100 flex items-center justify-center animate-pulse">
            <div className="w-5 h-5 rounded-full border-2 border-blue-700 border-t-transparent animate-spin" />
          </div>
        </div>
      }
    >
      <AdminShellContainer>{children}</AdminShellContainer>
    </Suspense>
  )
}

import React, { Suspense } from 'react'
import { requireRole } from '@/lib/auth/roles'
import { ClinicianShellClient } from '@/components/shell'

export const dynamic = 'force-dynamic'

interface ClinicianLayoutProps {
  children: React.ReactNode
}

async function ClinicianShellContainer({ children }: { children: React.ReactNode }) {
  const userWithRole = await requireRole(['clinician', 'admin'], {
    returnUrl: '/clinician',
  })

  const userInfo = {
    id: userWithRole.user.id,
    name: userWithRole.fullName || userWithRole.user.email || 'Clinician Auditor',
    email: userWithRole.email,
    role: userWithRole.role,
  }

  return <ClinicianShellClient user={userInfo}>{children}</ClinicianShellClient>
}

export default function ClinicianLayout({ children }: ClinicianLayoutProps) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#F8F9FF] flex items-center justify-center">
          <div className="w-10 h-10 rounded-2xl bg-teal-100 flex items-center justify-center animate-pulse">
            <div className="w-5 h-5 rounded-full border-2 border-teal-700 border-t-transparent animate-spin" />
          </div>
        </div>
      }
    >
      <ClinicianShellContainer>{children}</ClinicianShellContainer>
    </Suspense>
  )
}

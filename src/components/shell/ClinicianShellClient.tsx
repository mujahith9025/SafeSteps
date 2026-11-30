'use client'

import React, { useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  Inbox,
  CheckCircle,
  PlusCircle,
  ShieldCheck,
  Menu,
  X,
  ArrowLeft,
  LogOut,
  PhoneCall,
  UserCheck,
} from 'lucide-react'
import { Logo } from '@/components/layout/Logo'
import { logoutAction } from '@/app/(auth)/actions'

export interface ClinicianShellProps {
  user?: {
    id?: string
    name?: string | null
    email?: string | null
    role?: string
  }
  children: React.ReactNode
}

const CLINICIAN_NAV = [
  { label: 'Review queue', href: '/clinician', icon: Inbox },
  { label: 'My reviews', href: '/clinician/reviews', icon: CheckCircle },
]

export function ClinicianShellClient({ user, children }: ClinicianShellProps) {
  const pathname = usePathname()
  const [isMobileOpen, setIsMobileOpen] = useState(false)

  const displayName = user?.name || 'Dr. Rachel Green, MBChB'
  const displayEmail = user?.email || 'rachel.green@stjude.nhs.uk'
  const initials = displayName
    .split(' ')
    .filter((_, i, arr) => i === 0 || i === arr.length - 1)
    .map(w => w[0])
    .join('')
    .toUpperCase()
    .substring(0, 2) || 'RG'

  return (
    <div className="min-h-screen h-screen flex flex-col bg-[#F8F9FF] overflow-hidden text-[#0D1C2E]">
      {/* 1. Regulatory & Emergency Bar */}
      <div className="h-10 bg-[#DCE9FF]/90 backdrop-blur-md z-50 flex items-center justify-between px-4 sm:px-8 border-b border-[#BDC9C6]/30 text-xs text-[#0D1C2E]">
        <div className="flex items-center gap-2">
          <span className="text-[#005C55] font-semibold">info</span>
          <span className="text-[#3E4947] truncate">
            Clinical Guidance & Audit Protocol • Strict Caldicott Principles Enforced
          </span>
        </div>
        <a
          href="tel:112"
          className="inline-flex items-center gap-1 bg-[#BA1A1A] text-white px-2.5 py-1 rounded-full font-semibold hover:bg-[#93000A] transition-colors"
        >
          <PhoneCall className="w-3 h-3" />
          <span>Emergency 112</span>
        </a>
      </div>

      {/* 2. Main Frame */}
      <div className="flex-1 flex w-full overflow-hidden relative">
        {/* Mobile Backdrop */}
        {isMobileOpen && (
          <div
            className="fixed inset-0 bg-slate-900/50 z-40 lg:hidden backdrop-blur-xs"
            onClick={() => setIsMobileOpen(false)}
          />
        )}

        {/* Clinician Sidebar */}
        <aside
          className={`fixed inset-y-0 left-0 top-10 z-40 w-64 bg-white border-r border-[#BDC9C6]/40 flex flex-col justify-between p-4 transition-transform duration-300 lg:static lg:translate-x-0 ${
            isMobileOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full'
          }`}
        >
          <div className="flex flex-col gap-4">
            {/* Brand Header */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Logo />
              </div>
              <button
                type="button"
                onClick={() => setIsMobileOpen(false)}
                className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Portal Badge */}
            <div className="bg-[#E6EEFF] rounded-xl p-3 border border-[#BDC9C6]/20">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#005C55] uppercase tracking-wider mb-0.5">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Clinician Portal</span>
              </div>
              <p className="text-xs text-[#3E4947]">Clinical Audit & Governance</p>
            </div>

            {/* Primary Action Button */}
            <Link
              href="/clinician"
              onClick={() => setIsMobileOpen(false)}
              className="w-full h-11 bg-[#0F766E] hover:bg-[#115E59] text-white font-semibold text-sm rounded-xl flex items-center justify-center gap-2 shadow-sm transition-colors"
            >
              <PlusCircle className="w-4 h-4" />
              <span>+ Claim Next Case</span>
            </Link>

            {/* Nav Links */}
            <nav className="flex flex-col gap-1 mt-2">
              {CLINICIAN_NAV.map(item => {
                const isActive = pathname === item.href || (item.href !== '/clinician' && pathname.startsWith(item.href))
                const Icon = item.icon
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setIsMobileOpen(false)}
                    className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                      isActive
                        ? 'bg-[#BDECE2] text-[#00201C] font-semibold shadow-xs'
                        : 'text-[#3E4947] hover:bg-[#EFF4FF] hover:text-[#0D1C2E]'
                    }`}
                  >
                    <Icon className="w-5 h-5 shrink-0" />
                    <span>{item.label}</span>
                  </Link>
                )
              })}

              <div className="pt-2 mt-2 border-t border-[#BDC9C6]/20">
                <Link
                  href="/chat"
                  onClick={() => setIsMobileOpen(false)}
                  className="flex items-center gap-3 px-3 py-2 rounded-xl text-xs text-[#3E4947] hover:bg-[#EFF4FF] hover:text-[#0D1C2E] transition-colors"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Back to Patient Care</span>
                </Link>
              </div>
            </nav>
          </div>

          {/* Bottom Clinician Profile Card */}
          <div className="pt-4 border-t border-[#BDC9C6]/20 flex flex-col gap-2">
            <div className="flex items-center gap-2 px-1">
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#BDECE2] text-[#00201C]">
                <UserCheck className="w-3 h-3 text-[#005C55]" />
                Clinician • GMC #84291
              </span>
            </div>

            <div className="flex items-center justify-between p-2 rounded-xl bg-[#F8F9FF] border border-[#BDC9C6]/20">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-full bg-[#9CF2E8] text-[#00201D] font-bold text-xs flex items-center justify-center shrink-0">
                  {initials}
                </div>
                <div className="min-w-0 flex flex-col">
                  <span className="text-xs font-semibold text-[#0D1C2E] truncate">{displayName}</span>
                  <span className="text-[11px] text-[#3E4947] truncate">{displayEmail}</span>
                </div>
              </div>

              <form action={logoutAction}>
                <button
                  type="submit"
                  title="Sign out"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </form>
            </div>
          </div>
        </aside>

        {/* 3. Workspace Column */}
        <div className="flex-1 flex flex-col min-w-0 bg-[#F8F9FF] overflow-hidden">
          {/* Top Bar */}
          <header className="h-16 bg-white/80 backdrop-blur-xl border-b border-[#BDC9C6]/30 flex items-center justify-between px-4 sm:px-8 z-30">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setIsMobileOpen(true)}
                className="lg:hidden p-2 rounded-xl text-slate-600 hover:bg-slate-100"
              >
                <Menu className="w-5 h-5" />
              </button>
              <div className="flex items-center gap-1.5 text-xs text-[#3E4947]">
                <span>SafeSteps Clinician Portal</span>
                <span className="text-slate-300">/</span>
                <span className="text-[#0D1C2E] font-medium">Clinical Audit & Governance</span>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <span className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-[#BDECE2] text-[#00201C]">
                <ShieldCheck className="w-3.5 h-3.5 text-[#005C55]" />
                Verified GMC Environment
              </span>
            </div>
          </header>

          {/* Main Content Area */}
          <main id="clinician-content" className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8">
            <div className="max-w-6xl mx-auto">{children}</div>
          </main>
        </div>
      </div>
    </div>
  )
}

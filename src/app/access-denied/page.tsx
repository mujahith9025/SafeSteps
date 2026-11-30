'use client'

import React from 'react'
import Link from 'next/link'
import { ShieldAlert, Home, LogIn, ArrowRight } from 'lucide-react'

export default function AccessDeniedPage() {
  return (
    <div className="min-h-screen bg-[#F8F9FF] flex flex-col items-center justify-center p-4 sm:p-6 lg:p-8">
      {/* Top Banner Disclaimer */}
      <div className="fixed top-0 left-0 right-0 h-10 bg-[#DCE9FF]/90 backdrop-blur-md z-50 flex items-center justify-between px-4 sm:px-8 border-b border-[#BDC9C6]/30 text-[#0D1C2E]">
        <div className="flex items-center gap-2 text-xs sm:text-sm font-medium">
          <span className="text-[#005C55]">info</span>
          <span className="text-[#3E4947] truncate">
            SafeSteps Role Verification & Access Governance Protocol
          </span>
        </div>
        <a
          href="tel:112"
          className="inline-flex items-center gap-1 bg-[#BA1A1A] text-white text-xs font-semibold px-2.5 py-1 rounded-full hover:bg-[#93000A] transition-colors"
        >
          <span>Emergency 112</span>
        </a>
      </div>

      {/* Main Access Denied Card */}
      <div className="w-full max-w-xl bg-white rounded-2xl p-6 sm:p-8 shadow-sm border border-[#BDC9C6]/40 mt-12">
        <div className="flex items-start justify-between mb-6">
          <div className="w-12 h-12 rounded-xl bg-[#FFDAD6] text-[#BA1A1A] flex items-center justify-center">
            <ShieldAlert className="w-7 h-7" aria-hidden="true" />
          </div>
          <span className="px-2.5 py-1 rounded-full bg-[#E6EEFF] text-[#3E4947] font-medium text-xs">
            Role Verification • 403
          </span>
        </div>

        <h1 className="text-2xl sm:text-3xl font-bold text-[#0D1C2E] tracking-tight mb-2">
          You don&apos;t have access to this page
        </h1>

        <p className="text-base text-[#3E4947] leading-relaxed mb-4">
          This section requires verified clinician or administrative credentials. Your current
          account is registered as a patient user.
        </p>

        <div className="text-sm text-[#3E4947] bg-[#EFF4FF] border border-[#BDC9C6]/30 rounded-xl p-4 mb-6 leading-relaxed">
          If you are an NHS healthcare professional, clinical safety officer, or designated auditor,
          please sign in with your verified NHS trust email or contact your administrator.
        </div>

        <div className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <Link
            href="/chat"
            className="h-12 px-5 bg-[#0F766E] hover:bg-[#115E59] text-white font-semibold text-sm rounded-xl flex items-center justify-center gap-2 transition-colors shadow-sm"
          >
            <Home className="w-4 h-4" />
            <span>Back to SafeSteps Home</span>
          </Link>

          <Link
            href="/login"
            className="h-12 px-5 bg-[#E6EEFF] hover:bg-[#DCE9FF] text-[#0D1C2E] font-semibold text-sm rounded-xl flex items-center justify-center gap-2 transition-colors"
          >
            <LogIn className="w-4 h-4" />
            <span>Sign in with different account</span>
          </Link>
        </div>

        <div className="mt-6 pt-4 border-t border-[#BDC9C6]/20 flex items-center justify-between">
          <a
            href="mailto:clinical-audit@safesteps.nhs.uk?subject=Role%20Access%20Request"
            className="text-xs text-[#0F766E] hover:underline font-medium inline-flex items-center gap-1"
          >
            <span>Request clinical reviewer access</span>
            <ArrowRight className="w-3 h-3" />
          </a>
          <span className="text-xs text-[#6E7977]">Caldicott Guardian Aligned</span>
        </div>
      </div>
    </div>
  )
}

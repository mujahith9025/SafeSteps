'use client'

import React, { useState, useEffect, useCallback } from 'react'
import {
  Pill,
  CheckCircle2,
  Activity,
  Mic,
  Camera,
  Calendar,
  Bell,
  ChevronRight,
  ChevronLeft,
  X,
  ShieldCheck,
  Sparkles,
} from 'lucide-react'
import { useModalA11y } from '@/hooks/useModalA11y'

export interface OnboardingTourProps {
  userId?: string
}

export const TOUR_STORAGE_KEY_PREFIX = 'safesteps_tour_completed_'

/**
 * Triggers the onboarding tour from anywhere in the application (e.g. Settings, Header, User Menu).
 */
export function openOnboardingTour() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('open-safesteps-tour'))
  }
}

export function OnboardingTour({ userId }: OnboardingTourProps) {
  const [isOpen, setIsOpen] = useState(false)
  const [currentStep, setCurrentStep] = useState(1)

  const storageKey = `${TOUR_STORAGE_KEY_PREFIX}${userId || 'guest'}`

  // Show once per user on initial load
  useEffect(() => {
    if (typeof window === 'undefined') return
    const seen = localStorage.getItem(storageKey)
    if (!seen) {
      const timer = setTimeout(() => {
        setIsOpen(true)
      }, 700)
      return () => clearTimeout(timer)
    }
  }, [storageKey])

  // Listen for global open requests (from Settings or User Menu)
  useEffect(() => {
    const handleOpen = () => {
      setCurrentStep(1)
      setIsOpen(true)
    }
    window.addEventListener('open-safesteps-tour', handleOpen)
    return () => window.removeEventListener('open-safesteps-tour', handleOpen)
  }, [])

  const handleClose = useCallback(() => {
    if (typeof window !== 'undefined') {
      localStorage.setItem(storageKey, 'true')
    }
    setIsOpen(false)
  }, [storageKey])

  const handleNext = () => {
    if (currentStep < 4) {
      setCurrentStep((prev) => prev + 1)
    } else {
      handleClose()
    }
  }

  const handlePrev = () => {
    if (currentStep > 1) {
      setCurrentStep((prev) => prev - 1)
    }
  }

  // Keyboard navigation for Left/Right arrow keys
  useEffect(() => {
    if (!isOpen) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') {
        handleNext()
      } else if (e.key === 'ArrowLeft') {
        handlePrev()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, currentStep])

  const modalRef = useModalA11y<HTMLDivElement>({
    isOpen,
    onClose: handleClose,
  })

  if (!isOpen) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-slate-950/60 backdrop-blur-xs animate-in fade-in duration-200"
      role="presentation"
    >
      <div
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="tour-modal-title"
        aria-describedby="tour-modal-desc"
        className="w-full max-w-3xl bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[92vh] focus:outline-none"
      >
        {/* Top Header Bar */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-teal-700 text-white flex items-center justify-center shadow-xs">
              <ShieldCheck className="w-4 h-4" aria-hidden="true" />
            </div>
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-teal-800 dark:text-teal-400">
                Welcome to SafeSteps
              </span>
              <span className="text-slate-400 dark:text-slate-600 mx-2">•</span>
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                Step {currentStep} of 4
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {/* Step Indicators */}
            <div className="flex items-center gap-1.5" role="tablist" aria-label="Tour steps">
              {[1, 2, 3, 4].map((step) => (
                <button
                  key={step}
                  type="button"
                  role="tab"
                  aria-selected={currentStep === step}
                  aria-label={`Go to step ${step} of 4`}
                  onClick={() => setCurrentStep(step)}
                  className={`transition-all rounded-full ${
                    currentStep === step
                      ? 'w-6 h-2.5 bg-teal-700 dark:bg-teal-500'
                      : 'w-2.5 h-2.5 bg-slate-200 dark:bg-slate-700 hover:bg-slate-300'
                  }`}
                />
              ))}
            </div>

            <button
              type="button"
              onClick={handleClose}
              aria-label="Close tour"
              className="w-11 h-11 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Content Body */}
        <div className="p-6 sm:p-8 overflow-y-auto flex-1">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            {/* Left Column: Interactive Visual Specimen Preview (Matching Stitch) */}
            <div className="lg:col-span-6 bg-slate-50 dark:bg-slate-800/60 rounded-2xl p-5 sm:p-6 min-h-[300px] flex flex-col justify-center border border-slate-200/80 dark:border-slate-700/60 shadow-xs">
              {currentStep === 1 && (
                <div className="flex flex-col gap-3.5 animate-in fade-in duration-200">
                  <div className="flex items-center gap-3 bg-white dark:bg-slate-900 p-3.5 rounded-xl shadow-xs border border-slate-100 dark:border-slate-800">
                    <div className="w-10 h-10 rounded-lg bg-teal-50 dark:bg-teal-950 text-teal-700 dark:text-teal-300 flex items-center justify-center shrink-0 border border-teal-200/50">
                      <Pill className="w-5 h-5" aria-hidden="true" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold text-sm text-slate-900 dark:text-white">
                        Atorvastatin 20mg
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        Once daily in the evening
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-semibold">
                      <CheckCircle2 className="w-3 h-3 text-emerald-600" aria-hidden="true" />
                      Active
                    </span>
                  </div>

                  <div className="flex items-center gap-3 bg-white dark:bg-slate-900 p-3.5 rounded-xl shadow-xs border border-slate-100 dark:border-slate-800">
                    <div className="w-10 h-10 rounded-lg bg-sky-50 dark:bg-sky-950 text-sky-700 dark:text-sky-300 flex items-center justify-center shrink-0 border border-sky-200/50">
                      <Pill className="w-5 h-5" aria-hidden="true" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold text-sm text-slate-900 dark:text-white">
                        Amoxicillin 500mg
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        Three times daily with food
                      </div>
                    </div>
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200 text-xs font-semibold">
                      7-day course
                    </span>
                  </div>

                  <div className="bg-teal-50/80 dark:bg-teal-950/50 rounded-xl p-3.5 flex items-start gap-2.5 border border-teal-200/60 dark:border-teal-800">
                    <CheckCircle2 className="w-5 h-5 text-teal-700 dark:text-teal-400 shrink-0 mt-0.5" aria-hidden="true" />
                    <div className="text-xs text-slate-700 dark:text-slate-300">
                      <strong className="font-bold text-teal-900 dark:text-teal-200 block mb-0.5">
                        No known interactions found
                      </strong>
                      Both medicines are safe to take concurrently based on your current health record.
                    </div>
                  </div>
                </div>
              )}

              {currentStep === 2 && (
                <div className="flex flex-col gap-3.5 animate-in fade-in duration-200">
                  <div className="bg-white dark:bg-slate-900 p-4 rounded-xl shadow-xs border border-slate-100 dark:border-slate-800">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Blood Pressure Summary
                      </span>
                      <span className="text-xs font-bold text-teal-700 dark:text-teal-400 bg-teal-50 dark:bg-teal-950/60 px-2 py-0.5 rounded-md border border-teal-200/60">
                        Normal range
                      </span>
                    </div>
                    <div className="flex items-baseline gap-2 mb-3">
                      <span className="text-2xl font-bold text-slate-900 dark:text-white">118/78</span>
                      <span className="text-xs text-slate-500">mmHg • 3-day average</span>
                    </div>
                    <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                      <div className="h-full bg-teal-600 rounded-full w-[72%]" />
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5 p-3.5 bg-white dark:bg-slate-900 rounded-xl shadow-xs border border-slate-100 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400">
                    <Activity className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" aria-hidden="true" />
                    <span>Summarized automatically for quick sharing with your GP or specialist.</span>
                  </div>
                </div>
              )}

              {currentStep === 3 && (
                <div className="flex flex-col gap-3.5 animate-in fade-in duration-200">
                  <div className="bg-white dark:bg-slate-900 p-4 rounded-xl shadow-xs border border-slate-100 dark:border-slate-800 flex items-center gap-3.5">
                    <div className="w-11 h-11 rounded-full bg-teal-100 dark:bg-teal-950 text-teal-700 dark:text-teal-300 flex items-center justify-center shrink-0">
                      <Mic className="w-5 h-5" aria-hidden="true" />
                    </div>
                    <div>
                      <span className="text-sm font-bold text-slate-900 dark:text-white block">
                        Hands-free voice consultation
                      </span>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Speak naturally in plain English, Tamil, or Hindi.
                      </p>
                    </div>
                  </div>

                  <div className="bg-white dark:bg-slate-900 p-4 rounded-xl shadow-xs border border-slate-100 dark:border-slate-800 flex items-center gap-3.5">
                    <div className="w-11 h-11 rounded-xl bg-sky-100 dark:bg-sky-950 text-sky-700 dark:text-sky-300 flex items-center justify-center shrink-0">
                      <Camera className="w-5 h-5" aria-hidden="true" />
                    </div>
                    <div>
                      <span className="text-sm font-bold text-slate-900 dark:text-white block">
                        Photo triage guidance
                      </span>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Attach images of physical symptoms or paper lab reports safely.
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {currentStep === 4 && (
                <div className="flex flex-col gap-3.5 animate-in fade-in duration-200">
                  <div className="bg-white dark:bg-slate-900 p-4 rounded-xl shadow-xs border border-slate-100 dark:border-slate-800">
                    <div className="flex items-center gap-2 mb-2 text-teal-700 dark:text-teal-400 font-bold text-xs uppercase tracking-wider">
                      <Calendar className="w-4 h-4" aria-hidden="true" />
                      <span>Scheduled recovery touchpoint</span>
                    </div>
                    <p className="text-xs sm:text-sm text-slate-800 dark:text-slate-200 leading-relaxed mb-3">
                      &ldquo;SafeSteps will message you tomorrow at 10:00 AM to see if your symptoms have improved.&rdquo;
                    </p>
                    <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 border-t border-slate-100 dark:border-slate-800 pt-2">
                      <Bell className="w-3.5 h-3.5 text-teal-600" aria-hidden="true" />
                      <span>Gentle, non-intrusive in-app follow-up</span>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Right Column: Copy & Narrative Spine */}
            <div className="lg:col-span-6 flex flex-col justify-between h-full space-y-5">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-teal-700 dark:text-teal-400 flex items-center gap-1.5 mb-2">
                  <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                  Key Capability
                </span>

                <h2
                  id="tour-modal-title"
                  className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight leading-snug"
                >
                  {currentStep === 1 && 'Keep track of your medicines'}
                  {currentStep === 2 && 'Log vitals & identify health trends'}
                  {currentStep === 3 && 'Speak or share photos of symptoms'}
                  {currentStep === 4 && 'Receive proactive recovery check-ins'}
                </h2>

                <p
                  id="tour-modal-desc"
                  className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed mt-3"
                >
                  {currentStep === 1 &&
                    'Add your prescriptions and over-the-counter remedies. SafeSteps automatically checks for known interactions and contraindications so you can stay safe.'}
                  {currentStep === 2 &&
                    'Track blood pressure, temperature, glucose, and oxygen readings. Get plain-language summaries prepared to show your GP or specialist.'}
                  {currentStep === 3 &&
                    'Ask medical queries naturally using live microphone input or upload clear images of physical symptoms and paper test results for instant clarity.'}
                  {currentStep === 4 &&
                    'SafeSteps gently checks in with you over the next few days to see if symptoms ease or if medical escalation might be recommended.'}
                </p>
              </div>

              {/* Step Navigation Actions */}
              <div className="flex items-center justify-between pt-6 border-t border-slate-100 dark:border-slate-800 mt-6 gap-3 flex-wrap">
                <button
                  type="button"
                  onClick={handleClose}
                  className="text-xs sm:text-sm font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 transition-colors py-2.5 px-3 min-h-[44px] min-w-[44px] rounded-xl cursor-pointer"
                >
                  Skip tour
                </button>

                <div className="flex items-center gap-2.5">
                  {currentStep > 1 && (
                    <button
                      type="button"
                      onClick={handlePrev}
                      className="inline-flex items-center gap-1 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors min-h-[44px] cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                      Back
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={handleNext}
                    className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs sm:text-sm font-semibold shadow-xs transition-colors min-h-[44px] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700"
                  >
                    <span>
                      {currentStep === 1 && 'Next: Health trends'}
                      {currentStep === 2 && 'Next: Voice & Photos'}
                      {currentStep === 3 && 'Next: Proactive Check-ins'}
                      {currentStep === 4 && 'Get started with SafeSteps'}
                    </span>
                    <ChevronRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

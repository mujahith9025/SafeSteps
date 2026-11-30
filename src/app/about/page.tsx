'use client'

import React, { useState } from 'react'
import Link from 'next/link'
import {
  ShieldAlert,
  Info,
  AlertTriangle,
  HeartHandshake,
  PhoneCall,
  ArrowLeft,
  CheckCircle2,
  FileText,
  Lock,
  Stethoscope,
} from 'lucide-react'
import { useTranslations } from 'next-intl'

export default function AboutPage() {
  const [activeLang, setActiveLang] = useState<'all' | 'en' | 'ta' | 'hi'>('all')
  const t = useTranslations('about')

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-between selection:bg-teal-100 selection:text-teal-900">
      {/* Sticky Header */}
      <header className="w-full bg-white border-b border-slate-200/80 px-4 py-4 sticky top-0 z-40 backdrop-blur-sm">
        <div className="max-w-5xl mx-auto flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-sm font-semibold text-slate-700 hover:text-teal-700 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Home</span>
          </Link>

          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-teal-50 text-teal-800 border border-teal-200 font-mono">
              SafeSteps v3
            </span>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-5xl w-full mx-auto px-4 py-8 sm:py-12">
        <div className="bg-white rounded-3xl border border-slate-200 shadow-xs p-6 sm:p-10">
          {/* Hero Section */}
          <div className="border-b border-slate-100 pb-8 mb-8 text-left">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-teal-700 text-white flex items-center justify-center shrink-0 shadow-sm">
                  <Stethoscope className="w-6 h-6" />
                </div>
                <div>
                  <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
                    About SafeSteps
                  </h1>
                  <p className="text-sm text-slate-500 font-medium">
                    Level 3 Intelligent Health Companion • Release Version v3.0
                  </p>
                </div>
              </div>

              {/* Language View Filter */}
              <div className="inline-flex p-1 bg-slate-100 rounded-xl border border-slate-200 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setActiveLang('all')}
                  className={`px-3 py-1.5 rounded-lg transition-all ${
                    activeLang === 'all'
                      ? 'bg-white text-slate-900 shadow-xs font-bold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  All Languages
                </button>
                <button
                  type="button"
                  onClick={() => setActiveLang('en')}
                  className={`px-3 py-1.5 rounded-lg transition-all ${
                    activeLang === 'en'
                      ? 'bg-white text-slate-900 shadow-xs font-bold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  English
                </button>
                <button
                  type="button"
                  onClick={() => setActiveLang('ta')}
                  className={`px-3 py-1.5 rounded-lg transition-all ${
                    activeLang === 'ta'
                      ? 'bg-white text-slate-900 shadow-xs font-bold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  தமிழ்
                </button>
                <button
                  type="button"
                  onClick={() => setActiveLang('hi')}
                  className={`px-3 py-1.5 rounded-lg transition-all ${
                    activeLang === 'hi'
                      ? 'bg-white text-slate-900 shadow-xs font-bold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  हिंदी
                </button>
              </div>
            </div>

            {/* Academic Notice Banner */}
            <div className="p-4 bg-amber-50/80 border border-amber-200 rounded-2xl flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
              <div className="text-xs sm:text-sm text-amber-900 leading-relaxed">
                <strong>Academic Engineering & Research Project:</strong> SafeSteps is an advanced collegiate engineering submission. It is explicitly <strong>not</strong> an authorized medical service, medical device, or diagnostic authority.
              </div>
            </div>
          </div>

          {/* Section 1: English Content */}
          {(activeLang === 'all' || activeLang === 'en') && (
            <section className="mb-12 border-b border-slate-100 pb-10" lang="en">
              <div className="flex items-center gap-2 mb-6">
                <span className="text-xs uppercase tracking-wider font-bold px-2 py-0.5 rounded bg-blue-100 text-blue-800">
                  English
                </span>
                <h2 className="text-xl font-bold text-slate-900">System Purpose, Limitations & Disclaimer</h2>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {/* Purpose Card */}
                <div className="p-6 rounded-2xl bg-teal-50/60 border border-teal-200/80 flex flex-col gap-3">
                  <div className="flex items-center gap-2 text-teal-800 font-bold text-base">
                    <Info className="w-5 h-5 text-teal-700 shrink-0" />
                    <span>Purpose & Scope</span>
                  </div>
                  <p className="text-sm text-slate-700 leading-relaxed">
                    SafeSteps provides non-diagnostic, supportive health triage, structured medication schedule tracking, drug-drug interaction alerts, longitudinal vitals logging, and plain-language report summaries.
                  </p>
                  <ul className="text-xs text-slate-600 space-y-1.5 mt-2">
                    <li className="flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                      Multilingual triage (EN, TA, HI)
                    </li>
                    <li className="flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                      Deterministic emergency overrides
                    </li>
                    <li className="flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                      Zero-cloud-storage document analysis
                    </li>
                  </ul>
                </div>

                {/* Limitations Card */}
                <div className="p-6 rounded-2xl bg-amber-50/60 border border-amber-200/80 flex flex-col gap-3">
                  <div className="flex items-center gap-2 text-amber-900 font-bold text-base">
                    <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0" />
                    <span>Clinical Limitations</span>
                  </div>
                  <p className="text-sm text-slate-700 leading-relaxed">
                    SafeSteps is <strong>not a medical device</strong> and has not received FDA, CDSCO, or CE clearance. It cannot prescribe medications, provide definitive clinical diagnoses, or substitute for physician consultations.
                  </p>
                  <ul className="text-xs text-slate-600 space-y-1.5 mt-2">
                    <li className="flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                      No clinical prescription generation
                    </li>
                    <li className="flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                      Evaluated on synthetic benchmarks
                    </li>
                    <li className="flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                      Model outputs require professional validation
                    </li>
                  </ul>
                </div>

                {/* Disclaimer Card */}
                <div className="p-6 rounded-2xl bg-rose-50/60 border border-rose-200/80 flex flex-col gap-3">
                  <div className="flex items-center gap-2 text-rose-900 font-bold text-base">
                    <ShieldAlert className="w-5 h-5 text-rose-700 shrink-0" />
                    <span>Emergency Disclaimer</span>
                  </div>
                  <p className="text-sm text-slate-700 leading-relaxed">
                    In life-threatening situations (severe chest pain, breathing difficulty, stroke symptoms, uncontrolled bleeding), do not use this app. Immediately dial <strong>112</strong> or <strong>108</strong>.
                  </p>
                  <div className="mt-auto pt-3">
                    <Link
                      href="/emergency"
                      className="inline-flex items-center gap-2 px-3 py-1.5 bg-rose-700 text-white rounded-lg text-xs font-semibold hover:bg-rose-800 transition-colors"
                    >
                      <PhoneCall className="w-3.5 h-3.5" />
                      <span>View Emergency Page</span>
                    </Link>
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* Section 2: Tamil Content */}
          {(activeLang === 'all' || activeLang === 'ta') && (
            <section className="mb-12 border-b border-slate-100 pb-10" lang="ta">
              <div className="flex items-center gap-2 mb-6">
                <span className="text-xs uppercase tracking-wider font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800">
                  தமிழ் (Tamil)
                </span>
                <h2 className="text-xl font-bold text-slate-900">நோக்கம், வரம்புகள் மற்றும் மருத்துவ மறுப்பு</h2>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {/* Purpose Card - Tamil */}
                <div className="p-6 rounded-2xl bg-teal-50/60 border border-teal-200/80 flex flex-col gap-3">
                  <div className="flex items-center gap-2 text-teal-800 font-bold text-base">
                    <Info className="w-5 h-5 text-teal-700 shrink-0" />
                    <span>திட்டத்தின் நோக்கம்</span>
                  </div>
                  <p className="text-sm text-slate-700 leading-relaxed">
                    SafeSteps என்பது நோயாளிகள் தங்கள் அறிகுறிகளைப் புரிந்து கொள்ளவும், அவசர அறிகுறிகளை உடனே கண்டறியவும், மருந்து அட்டவணைகளைப் பராமரிக்கவும், மருந்து எதிர்வினைகளைச் சரிபார்க்கவும் உதவும் ஒரு புத்திசாலித்தனமான சுகாதாரத் துணையாகும்.
                  </p>
                </div>

                {/* Limitations Card - Tamil */}
                <div className="p-6 rounded-2xl bg-amber-50/60 border border-amber-200/80 flex flex-col gap-3">
                  <div className="flex items-center gap-2 text-amber-900 font-bold text-base">
                    <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0" />
                    <span>மருத்துவ வரம்புகள்</span>
                  </div>
                  <p className="text-sm text-slate-700 leading-relaxed">
                    SafeSteps ஒரு சான்றளிக்கப்பட்ட மருத்துவ சாதனம் அல்ல. இது FDA அல்லது CDSCO அமைப்புகளால் அங்கீகரிக்கப்படவில்லை. இது எந்தவொரு நோயையும் சுயமாகக் கண்டறியவோ, மருந்து பரிந்துரைக்கவோ அல்லது மருத்துவரின் ஆலோசனையை மாற்றவோ முடியாது.
                  </p>
                </div>

                {/* Disclaimer Card - Tamil */}
                <div className="p-6 rounded-2xl bg-rose-50/60 border border-rose-200/80 flex flex-col gap-3">
                  <div className="flex items-center gap-2 text-rose-900 font-bold text-base">
                    <ShieldAlert className="w-5 h-5 text-rose-700 shrink-0" />
                    <span>கட்டாய அவசர மறுப்பு</span>
                  </div>
                  <p className="text-sm text-slate-700 leading-relaxed">
                    மார்பு வலி, மூச்சுத் திணறல், பக்கவாதம் போன்ற உயிருக்கு ஆபத்தான சூழ்நிலைகளில் இந்த செயலியைப் பயன்படுத்த வேண்டாம். உடனடியாக தேசிய அவசர உதவி எண் <strong>112</strong> அல்லது ஆம்புலன்ஸ் எண் <strong>108</strong> ஐ அழைக்கவும்.
                  </p>
                  <div className="mt-auto pt-3">
                    <Link
                      href="/emergency"
                      className="inline-flex items-center gap-2 px-3 py-1.5 bg-rose-700 text-white rounded-lg text-xs font-semibold hover:bg-rose-800 transition-colors"
                    >
                      <PhoneCall className="w-3.5 h-3.5" />
                      <span>அவசர உதவிப் பக்கம்</span>
                    </Link>
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* Section 3: Hindi Content */}
          {(activeLang === 'all' || activeLang === 'hi') && (
            <section className="mb-8" lang="hi">
              <div className="flex items-center gap-2 mb-6">
                <span className="text-xs uppercase tracking-wider font-bold px-2 py-0.5 rounded bg-purple-100 text-purple-800">
                  हिंदी (Hindi)
                </span>
                <h2 className="text-xl font-bold text-slate-900">उद्देश्य, सीमाएं और अस्वीकरण</h2>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {/* Purpose Card - Hindi */}
                <div className="p-6 rounded-2xl bg-teal-50/60 border border-teal-200/80 flex flex-col gap-3">
                  <div className="flex items-center gap-2 text-teal-800 font-bold text-base">
                    <Info className="w-5 h-5 text-teal-700 shrink-0" />
                    <span>परियोजना का उद्देश्य</span>
                  </div>
                  <p className="text-sm text-slate-700 leading-relaxed">
                    SafeSteps एक बुद्धिमान स्वास्थ्य सहायक है जो मरीजों को उनके लक्षणों को समझने, आपातकालीन रेड-फ्लैग लक्षणों की पहचान करने, दवा शेड्यूल प्रबंधित करने और स्वास्थ्य संकेतकों को ट्रैक करने में सहायता करता है।
                  </p>
                </div>

                {/* Limitations Card - Hindi */}
                <div className="p-6 rounded-2xl bg-amber-50/60 border border-amber-200/80 flex flex-col gap-3">
                  <div className="flex items-center gap-2 text-amber-900 font-bold text-base">
                    <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0" />
                    <span>चिकित्सीय सीमाएं</span>
                  </div>
                  <p className="text-sm text-slate-700 leading-relaxed">
                    SafeSteps एक प्रमाणित चिकित्सा उपकरण नहीं है और इसे FDA या CDSCO द्वारा अनुमोदित नहीं किया गया है। यह बीमारियों का निदान नहीं कर सकता, दवाएं नहीं लिख सकता, या किसी डॉक्टर के परामर्श का विकल्प नहीं हो सकता।
                  </p>
                </div>

                {/* Disclaimer Card - Hindi */}
                <div className="p-6 rounded-2xl bg-rose-50/60 border border-rose-200/80 flex flex-col gap-3">
                  <div className="flex items-center gap-2 text-rose-900 font-bold text-base">
                    <ShieldAlert className="w-5 h-5 text-rose-700 shrink-0" />
                    <span>अनिवार्य आपातकालीन अस्वीकरण</span>
                  </div>
                  <p className="text-sm text-slate-700 leading-relaxed">
                    सीने में गंभीर दर्द, सांस लेने में तकलीफ, बेहोशी या स्ट्रोक जैसी आपातकालीन स्थितियों में तुरंत राष्ट्रीय आपातकालीन सेवा <strong>112</strong> या एम्बुलेंस <strong>108</strong> पर कॉल करें।
                  </p>
                  <div className="mt-auto pt-3">
                    <Link
                      href="/emergency"
                      className="inline-flex items-center gap-2 px-3 py-1.5 bg-rose-700 text-white rounded-lg text-xs font-semibold hover:bg-rose-800 transition-colors"
                    >
                      <PhoneCall className="w-3.5 h-3.5" />
                      <span>आपातकालीन पृष्ठ देखें</span>
                    </Link>
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* Architecture & Privacy Commitments */}
          <div className="pt-8 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
            <div className="flex items-center gap-4">
              <span className="flex items-center gap-1.5 font-medium text-slate-700">
                <Lock className="w-3.5 h-3.5 text-teal-700" />
                Zero-PHI Logging
              </span>
              <span>•</span>
              <span className="flex items-center gap-1.5 font-medium text-slate-700">
                <FileText className="w-3.5 h-3.5 text-teal-700" />
                Complete Data Erasure
              </span>
            </div>

            <div className="flex items-center gap-4">
              <Link href="/privacy" className="hover:text-teal-700 transition-colors font-medium">
                Privacy Policy
              </Link>
              <span>•</span>
              <Link href="/terms" className="hover:text-teal-700 transition-colors font-medium">
                Terms of Service
              </Link>
            </div>
          </div>
        </div>
      </main>
    </div>
  )
}

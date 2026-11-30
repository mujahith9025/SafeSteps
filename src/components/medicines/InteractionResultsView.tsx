'use client'

import React, { useState } from 'react'
import Link from 'next/link'
import {
  ArrowLeft,
  CheckCircle2,
  AlertTriangle,
  AlertOctagon,
  X,
  Search,
  Plus,
  ShieldCheck,
  RefreshCw,
  BookOpen,
  HelpCircle,
  Pill,
} from 'lucide-react'
import { CheckInteractionsResult } from '@/medications/types'
import { MEDICINES } from '@/medications/data/medicines'
import { checkInteractions } from '@/medications/checkInteractions'

interface InteractionResultsViewProps {
  initialMedicines: string[]
  profileContext?: {
    conditions?: string[]
    allergies?: string[]
  }
}

export function InteractionResultsView({
  initialMedicines,
  profileContext = {},
}: InteractionResultsViewProps) {
  const [selectedMedicines, setSelectedMedicines] = useState<string[]>(
    initialMedicines.length > 0 ? initialMedicines : ['Paracetamol', 'Ibuprofen']
  )
  const [searchQuery, setSearchQuery] = useState('')
  const [isSearching, setIsSearching] = useState(false)

  // Run deterministic checkInteractions on selected items
  const result: CheckInteractionsResult = checkInteractions(
    selectedMedicines,
    profileContext
  )

  const handleAddMedicine = (medName: string) => {
    if (!medName.trim()) return
    const trimmed = medName.trim()
    if (!selectedMedicines.includes(trimmed)) {
      setSelectedMedicines([...selectedMedicines, trimmed])
    }
    setSearchQuery('')
    setIsSearching(false)
  }

  const handleRemoveMedicine = (nameToRemove: string) => {
    setSelectedMedicines(selectedMedicines.filter((m) => m !== nameToRemove))
  }

  // Filter autocomplete suggestions from the catalog
  const suggestions = searchQuery.trim().length >= 2
    ? MEDICINES.filter(
        (m) =>
          m.genericName.toLowerCase().includes(searchQuery.toLowerCase()) ||
          m.aliases.some((a) => a.toLowerCase().includes(searchQuery.toLowerCase()))
      ).slice(0, 5)
    : []

  return (
    <div className="max-w-[1120px] mx-auto space-y-8 pb-20">
      {/* Top Header */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
          <Link href="/medicines" className="hover:text-slate-800 transition-colors flex items-center gap-1">
            <ArrowLeft className="w-3.5 h-3.5" />
            Medicines
          </Link>
          <span>/</span>
          <span className="text-teal-700">Interaction check</span>
        </div>

        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pt-1">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
              Check for interactions
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              Screen your current medicines, OTC remedies, and supplements for potential interactions.
            </p>
          </div>
          <div className="flex items-center gap-1.5 bg-slate-100 text-slate-700 px-3.5 py-1.5 rounded-full text-xs font-semibold self-start md:self-auto border border-slate-200">
            <ShieldCheck className="w-4 h-4 text-teal-600" />
            <span>Deterministic Clinical Rules (BNF 85 / NICE)</span>
          </div>
        </div>
      </div>

      {/* Clinical Notice Banner */}
      <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 sm:p-5 flex items-start gap-4 shadow-sm">
        <div className="w-10 h-10 rounded-xl bg-teal-100 text-teal-800 flex items-center justify-center shrink-0 mt-0.5">
          <ShieldCheck className="w-5 h-5" />
        </div>
        <div className="flex-1 text-xs text-slate-600 leading-relaxed">
          <div className="font-semibold text-slate-900 text-sm mb-0.5">
            Prescription & OTC Safety Protocol
          </div>
          Cross-referencing your selected medications against known pharmacological rules, class duplicates,
          and your registered health profile (allergies & conditions).
        </div>
      </div>

      {/* Medicine Selection & Input Section */}
      <section className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-5">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-slate-900">
            Select medicines to check together
          </h2>
          <span className="text-xs text-slate-500 font-medium">
            {selectedMedicines.length} items checked
          </span>
        </div>

        {/* Selected Chips */}
        <div className="flex flex-wrap items-center gap-2">
          {selectedMedicines.map((med) => (
            <div
              key={med}
              className="inline-flex items-center gap-2 bg-teal-50 text-teal-900 border border-teal-200 px-3.5 py-2 rounded-xl text-xs font-semibold shadow-sm"
            >
              <CheckCircle2 className="w-4 h-4 text-teal-700" />
              <span>{med}</span>
              <button
                type="button"
                onClick={() => handleRemoveMedicine(med)}
                aria-label={`Remove ${med}`}
                className="hover:text-red-600 p-0.5 rounded-full hover:bg-teal-100/60 transition-colors"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}

          {selectedMedicines.length === 0 && (
            <span className="text-xs text-slate-400 italic">
              No medicines currently selected. Search and add items below.
            </span>
          )}
        </div>

        {/* Search Input Bar */}
        <div className="relative">
          <div className="flex flex-col sm:flex-row gap-2 bg-slate-50 p-2 rounded-xl border border-slate-200">
            <div className="relative flex-1 flex items-center">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value)
                  setIsSearching(true)
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    handleAddMedicine(searchQuery)
                  }
                }}
                placeholder="Add another medicine or supplement to check (e.g. Dolo, Gelusil, Aspirin)..."
                className="w-full h-10 pl-9 pr-4 bg-transparent text-slate-900 text-xs font-medium placeholder:text-slate-400 focus:outline-none"
              />
            </div>
            <button
              type="button"
              onClick={() => handleAddMedicine(searchQuery)}
              disabled={!searchQuery.trim()}
              className="h-10 px-4 bg-white hover:bg-slate-100 text-teal-800 border border-slate-200 rounded-lg text-xs font-semibold flex items-center justify-center gap-1 transition-colors disabled:opacity-40"
            >
              <Plus className="w-4 h-4" />
              Add to check
            </button>
          </div>

          {/* Autocomplete Dropdown */}
          {isSearching && suggestions.length > 0 && (
            <div className="absolute left-0 right-0 top-16 bg-white rounded-xl shadow-xl border border-slate-200 p-2 z-20 flex flex-col gap-1">
              {suggestions.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => handleAddMedicine(m.aliases[0] || m.genericName)}
                  className="w-full text-left p-2.5 rounded-lg hover:bg-teal-50 flex items-center justify-between text-xs transition-colors"
                >
                  <div>
                    <div className="font-semibold text-slate-900">
                      {m.genericName}{' '}
                      {m.aliases.length > 0 && (
                        <span className="text-slate-500 font-normal">
                          ({m.aliases.slice(0, 3).join(', ')})
                        </span>
                      )}
                    </div>
                    <div className="text-slate-500 text-[11px]">{m.drugClass}</div>
                  </div>
                  <span className="text-teal-700 font-medium">Add</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Screening Results Section */}
      <section className="space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xl font-bold text-slate-900">Screening Results</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {result.interactions.length} drug-drug interaction(s),{' '}
              {result.duplicate_therapy.length} duplicate therapy warning(s),{' '}
              {result.allergy_conflicts.length} allergy conflict(s), and{' '}
              {result.condition_cautions.length} health condition caution(s).
            </p>
          </div>

          <div className="flex items-center gap-2 text-xs font-semibold">
            {result.has_critical_findings ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-red-100 text-red-900 border border-red-200">
                <span className="w-2 h-2 rounded-full bg-red-600 animate-pulse" />
                Critical findings present
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-100 text-emerald-900 border border-emerald-200">
                <span className="w-2 h-2 rounded-full bg-emerald-600" />
                No critical conflicts
              </span>
            )}
          </div>
        </div>

        {/* 1. Allergy Conflicts */}
        {result.allergy_conflicts.map((allergy, idx) => (
          <article
            key={`allergy-${idx}`}
            className="bg-white rounded-2xl border-l-4 border-l-red-600 border border-slate-200 shadow-md p-5 sm:p-6 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 bg-red-100 text-red-950 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider">
                <AlertOctagon className="w-4 h-4 text-red-700" />
                Allergy Conflict: {allergy.matchedAllergy}
              </span>
              <span className="text-[11px] font-semibold text-slate-500 bg-slate-100 px-2.5 py-0.5 rounded-full">
                Patient Profile Allergy
              </span>
            </div>

            <div>
              <h3 className="text-lg font-bold text-slate-900">{allergy.medicine} vs Allergy Profile</h3>
              <p className="text-sm text-slate-700 mt-1 leading-relaxed">{allergy.explanation}</p>
            </div>

            <div className="bg-red-50 rounded-xl p-4 flex items-start gap-3 border border-red-200">
              <AlertTriangle className="w-5 h-5 text-red-700 shrink-0 mt-0.5" />
              <div className="text-xs text-red-950 space-y-1">
                <strong className="font-semibold block text-red-900">What to do:</strong>
                <span>{allergy.recommendedAction}</span>
              </div>
            </div>
          </article>
        ))}

        {/* 2. Serious Drug Interactions */}
        {result.interactions
          .filter((i) => i.severity === 'serious')
          .map((item) => (
            <article
              key={item.id}
              className="bg-white rounded-2xl border-l-4 border-l-red-600 border border-slate-200 shadow-md p-5 sm:p-6 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 bg-red-100 text-red-950 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider">
                  <AlertOctagon className="w-4 h-4 text-red-700" />
                  Serious Interaction
                </span>
                <span className="text-[11px] font-medium text-slate-600 bg-slate-100 px-2.5 py-0.5 rounded-full flex items-center gap-1">
                  <BookOpen className="w-3 h-3 text-teal-600" />
                  Source: {item.source}
                </span>
              </div>

              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  {item.medicineA} + {item.medicineB}
                </h3>
                <div className="flex items-center gap-2 mt-2">
                  <span className="px-3 py-1 rounded-lg bg-slate-100 text-slate-800 text-xs font-medium">
                    {item.medicineA}
                  </span>
                  <RefreshCw className="w-4 h-4 text-red-600" />
                  <span className="px-3 py-1 rounded-lg bg-slate-100 text-slate-800 text-xs font-medium">
                    {item.medicineB}
                  </span>
                </div>
                <p className="text-sm text-slate-700 mt-3 leading-relaxed">{item.explanation}</p>
              </div>

              <div className="bg-red-50 rounded-xl p-4 flex items-start gap-3 border border-red-200">
                <AlertTriangle className="w-5 h-5 text-red-700 shrink-0 mt-0.5" />
                <div className="text-xs text-red-950 space-y-1">
                  <strong className="font-semibold block text-red-900">What to do:</strong>
                  <span>{item.recommendedAction}</span>
                </div>
              </div>
            </article>
          ))}

        {/* 3. Caution Drug Interactions */}
        {result.interactions
          .filter((i) => i.severity === 'caution')
          .map((item) => (
            <article
              key={item.id}
              className="bg-white rounded-2xl border-l-4 border-l-amber-500 border border-slate-200 shadow-sm p-5 sm:p-6 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 bg-amber-100 text-amber-950 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider">
                  <AlertTriangle className="w-4 h-4 text-amber-700" />
                  Caution
                </span>
                <span className="text-[11px] font-medium text-slate-600 bg-slate-100 px-2.5 py-0.5 rounded-full flex items-center gap-1">
                  <BookOpen className="w-3 h-3 text-teal-600" />
                  Source: {item.source}
                </span>
              </div>

              <div>
                <h3 className="text-base sm:text-lg font-bold text-slate-900">
                  {item.medicineA} + {item.medicineB}
                </h3>
                <p className="text-sm text-slate-700 mt-2 leading-relaxed">{item.explanation}</p>
              </div>

              <div className="bg-amber-50 rounded-xl p-4 flex items-start gap-3 border border-amber-200">
                <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                <div className="text-xs text-amber-950 space-y-1">
                  <strong className="font-semibold block text-amber-900">What to do:</strong>
                  <span>{item.recommendedAction}</span>
                </div>
              </div>
            </article>
          ))}

        {/* 4. Duplicate Therapy Warnings */}
        {result.duplicate_therapy.map((dup, idx) => (
          <article
            key={`dup-${idx}`}
            className="bg-white rounded-2xl border-l-4 border-l-amber-500 border border-slate-200 shadow-sm p-5 sm:p-6 space-y-3"
          >
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 bg-amber-100 text-amber-950 px-3 py-0.5 rounded-full text-xs font-bold uppercase">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-700" />
                Duplicate Therapy ({dup.type === 'same_ingredient' ? 'Same Active Drug' : 'Same Drug Class'})
              </span>
            </div>
            <h3 className="text-base font-bold text-slate-900">
              {dup.medicineA} and {dup.medicineB}
            </h3>
            <p className="text-sm text-slate-700 leading-relaxed">{dup.detail}</p>
            <div className="bg-amber-50 rounded-xl p-3 text-xs text-amber-950 border border-amber-200">
              <strong className="block text-amber-900 mb-0.5">Recommended Action:</strong>
              {dup.recommendedAction}
            </div>
          </article>
        ))}

        {/* 5. Health Condition Cautions */}
        {result.condition_cautions.map((caution, idx) => (
          <article
            key={`caution-${idx}`}
            className="bg-white rounded-2xl border-l-4 border-l-sky-500 border border-slate-200 shadow-sm p-5 sm:p-6 space-y-3"
          >
            <span className="inline-flex items-center gap-1 bg-sky-100 text-sky-950 px-3 py-0.5 rounded-full text-xs font-bold uppercase">
              <HelpCircle className="w-3.5 h-3.5 text-sky-700" />
              Health Condition Caution: {caution.matchedCondition}
            </span>
            <h3 className="text-base font-bold text-slate-900">{caution.medicine}</h3>
            <p className="text-sm text-slate-700 leading-relaxed">{caution.caution}</p>
            <div className="bg-sky-50 rounded-xl p-3 text-xs text-sky-950 border border-sky-200">
              <strong className="block text-sky-900 mb-0.5">Recommended Action:</strong>
              {caution.recommendedAction}
            </div>
          </article>
        ))}

        {/* 6. Unknown Items Notice */}
        {result.unknown_items.length > 0 && (
          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-5 space-y-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 block">
              Items Not in Reference Catalog
            </span>
            <p className="text-xs text-slate-700 leading-relaxed">
              SafeSteps could not match the following name(s) to its verified reference list:{' '}
              <strong className="font-semibold">{result.unknown_items.join(', ')}</strong>. Because these
              names are unverified or outside the catalog, interactions for them cannot be ruled out.
            </p>
          </div>
        )}

        {/* 7. No Interactions / Safe Combination Card */}
        {result.interactions.length === 0 &&
          result.duplicate_therapy.length === 0 &&
          result.allergy_conflicts.length === 0 && (
            <article className="bg-white rounded-2xl border-l-4 border-l-teal-600 border border-slate-200 shadow-sm p-6 space-y-4">
              <div className="inline-flex items-center gap-1.5 bg-teal-50 text-teal-900 px-3 py-1 rounded-full text-xs font-bold">
                <CheckCircle2 className="w-4 h-4 text-teal-700" />
                <span>No Known Interactions in Catalog</span>
              </div>
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  {selectedMedicines.join(' & ')}
                </h3>
                <p className="text-sm text-slate-700 mt-1 leading-relaxed">
                  No known drug interactions were found between these medications in the SafeSteps
                  reference catalog.
                </p>
              </div>

              {/* Mandatory Reference Boundary Quote */}
              <div className="bg-teal-50/70 rounded-xl p-3.5 border border-teal-100">
                <p className="text-xs font-semibold text-teal-900 italic">
                  “This list is not complete. Always check with a pharmacist.”
                </p>
              </div>
            </article>
          )}

        {/* Pharmacist Consultation CTA */}
        <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="space-y-1">
            <h3 className="font-bold text-slate-900 text-base">
              Questions about changing your medicines?
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed max-w-xl">
              Never start, stop, or change doses on your own. Speak to your community pharmacist or prescribing doctor for professional clinical advice.
            </p>
          </div>
          <Link
            href="/chat"
            className="h-11 px-5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-medium text-xs flex items-center justify-center gap-1.5 transition-colors shrink-0 shadow-sm"
          >
            <Pill className="w-4 h-4" />
            <span>Ask Medication AI</span>
          </Link>
        </div>

        {/* Mandatory Footer Disclaimer */}
        <footer className="text-center pt-4 space-y-1">
          <p className="text-xs font-semibold text-slate-700">
            General information only. Not medical advice.
          </p>
          <p className="text-[11px] text-slate-500 max-w-2xl mx-auto">
            SafeSteps checks verified clinical reference databases but cannot account for all individual health factors, herbal remedies, or unlisted supplements.
          </p>
        </footer>
      </section>
    </div>
  )
}

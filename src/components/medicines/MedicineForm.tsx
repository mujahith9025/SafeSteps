'use client'

import React, { useState, useMemo } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import {
  ArrowLeft,
  Search,
  CheckCircle,
  Plus,
  Trash2,
  Clock,
  Shield,
  Save,
  AlertCircle,
} from 'lucide-react'
import { MEDICINES } from '@/medications/data/medicines'
import {
  UserMedicineInput,
  UserMedicineRecord,
  containsNoContactDetails,
} from '@/medications/validation'

interface MedicineFormProps {
  initialData?: UserMedicineRecord
  isEditing?: boolean
}

export function MedicineForm({ initialData, isEditing = false }: MedicineFormProps) {
  const router = useRouter()

  const [name, setName] = useState(initialData?.name || '')
  const [genericName, setGenericName] = useState(initialData?.generic_name || '')
  const [purpose, setPurpose] = useState(initialData?.purpose || '')
  const [doseText, setDoseText] = useState(initialData?.dose_text || '')
  const [startDate, setStartDate] = useState(
    initialData?.start_date || new Date().toISOString().split('T')[0]
  )
  const [endDate, setEndDate] = useState(initialData?.end_date || '')
  const [remindersEnabled, setRemindersEnabled] = useState(
    initialData?.reminders_enabled ?? true
  )
  const [notes, setNotes] = useState(initialData?.notes || '')

  // Times of day list (max 6)
  const [times, setTimes] = useState<string[]>(
    initialData?.schedule?.times || ['08:00', '20:00']
  )
  const [newTimeInput, setNewTimeInput] = useState('12:00')

  // Search / Autocomplete suggestions state
  const [searchFocused, setSearchFocused] = useState(false)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [isSubmitting, setIsSubmitting] = useState(false)

  // Filter catalog matches based on typed name
  const filteredSuggestions = useMemo(() => {
    const q = name.trim().toLowerCase()
    if (!q || q.length < 2) return []

    return MEDICINES.filter(
      (m) =>
        m.genericName.toLowerCase().includes(q) ||
        m.aliases.some((a) => a.toLowerCase().includes(q))
    ).slice(0, 5)
  }, [name])

  const selectSuggestion = (m: (typeof MEDICINES)[0]) => {
    setName(m.aliases[0] || m.genericName)
    setGenericName(m.genericName)
    if (!purpose) {
      setPurpose(m.generallyUsedFor)
    }
    setSearchFocused(false)
  }

  // Frequency Presets
  const applyPreset = (preset: 'once' | 'twice' | 'thrice' | 'prn') => {
    switch (preset) {
      case 'once':
        setTimes(['08:00'])
        break
      case 'twice':
        setTimes(['08:00', '20:00'])
        break
      case 'thrice':
        setTimes(['08:00', '14:00', '20:00'])
        break
      case 'prn':
        setTimes([])
        break
    }
  }

  const addTime = () => {
    if (times.length >= 6) {
      setErrors((prev) => ({
        ...prev,
        times: 'Maximum 6 reminder times per day.',
      }))
      return
    }
    if (!times.includes(newTimeInput)) {
      setTimes([...times, newTimeInput].sort())
      setErrors((prev) => {
        const copy = { ...prev }
        delete copy.times
        return copy
      })
    }
  }

  const removeTime = (timeToRemove: string) => {
    setTimes(times.filter((t) => t !== timeToRemove))
  }

  // Client Validation
  const validate = (): boolean => {
    const newErrors: Record<string, string> = {}

    if (!name.trim()) {
      newErrors.name = 'Medicine name is required.'
    } else if (name.trim().length > 60) {
      newErrors.name = 'Medicine name cannot exceed 60 characters.'
    } else if (!containsNoContactDetails(name)) {
      newErrors.name = 'Medicine name cannot contain phone numbers or email addresses.'
    }

    if (purpose && !containsNoContactDetails(purpose)) {
      newErrors.purpose = 'Purpose description cannot contain phone numbers or email addresses.'
    }

    if (notes && !containsNoContactDetails(notes)) {
      newErrors.notes = 'Notes cannot contain phone numbers or email addresses.'
    }

    if (times.length > 6) {
      newErrors.times = 'A maximum of 6 reminder times per day is permitted.'
    }

    if (endDate && startDate && new Date(endDate) < new Date(startDate)) {
      newErrors.endDate = 'End date cannot be earlier than start date.'
    }

    setErrors(newErrors)
    return Object.keys(newErrors).length === 0
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!validate()) return

    setIsSubmitting(true)
    try {
      const payload: UserMedicineInput = {
        name: name.trim(),
        generic_name: genericName.trim() || null,
        purpose: purpose.trim() || null,
        dose_text: doseText.trim() || null,
        schedule: {
          type: times.length === 0 ? 'as_needed' : 'daily',
          days: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'],
          times,
        },
        start_date: startDate,
        end_date: endDate || null,
        reminders_enabled: remindersEnabled,
        paused: initialData?.paused ?? false,
        notes: notes.trim() || null,
      }

      const url = isEditing ? `/api/medicines/${initialData?.id}` : '/api/medicines'
      const method = isEditing ? 'PUT' : 'POST'

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })

      const data = await res.json()

      if (!res.ok) {
        throw new Error(data.error || 'Failed to save medicine.')
      }

      router.push('/medicines')
      router.refresh()
    } catch (err: any) {
      setErrors((prev) => ({
        ...prev,
        form: err.message || 'Something went wrong.',
      }))
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="max-w-2xl mx-auto space-y-6 pb-24">
      {/* Top Header */}
      <div className="flex items-center justify-between pb-4 border-b border-slate-200">
        <div className="flex items-center gap-3">
          <Link
            href="/medicines"
            className="w-10 h-10 flex items-center justify-center rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
              {isEditing ? 'Edit medicine' : 'Add medicine'}
            </h1>
            <p className="text-xs sm:text-sm text-slate-500">
              Personal medication schedule and interaction screening
            </p>
          </div>
        </div>

        <Link
          href="/medicines"
          className="text-xs sm:text-sm font-medium text-slate-500 hover:text-slate-800"
        >
          Cancel
        </Link>
      </div>

      {errors.form && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm flex items-start gap-3">
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
          <span>{errors.form}</span>
        </div>
      )}

      {/* Safety Reassurance Banner */}
      <div className="bg-teal-50 border border-teal-100 rounded-2xl p-4 flex items-start gap-3.5">
        <div className="w-9 h-9 rounded-xl bg-teal-100 text-teal-800 flex items-center justify-center shrink-0 mt-0.5">
          <Shield className="w-5 h-5" />
        </div>
        <div className="text-xs text-teal-900 leading-relaxed">
          <strong className="font-semibold block text-teal-950 mb-0.5">
            Automatic Interaction Guard
          </strong>
          SafeSteps cross-references this medicine with your health profile and other prescriptions to check for harmful combinations.
        </div>
      </div>

      {/* 1. Medicine Name & Suggestions */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200/90 shadow-sm space-y-4">
        <div>
          <label htmlFor="medicine-name" className="block text-sm font-semibold text-slate-900 mb-1">
            Medicine name or brand <span className="text-red-500">*</span>
          </label>
          <div className="relative">
            <div className="relative flex items-center">
              <Search className="w-5 h-5 text-slate-400 absolute left-3.5 pointer-events-none" />
              <input
                id="medicine-name"
                type="text"
                value={name}
                onChange={(e) => {
                  setName(e.target.value)
                  setSearchFocused(true)
                }}
                onFocus={() => setSearchFocused(true)}
                placeholder="e.g. Dolo 650, Metformin, Amoxicillin, Telma"
                maxLength={60}
                className={`w-full h-12 pl-11 pr-4 rounded-xl border bg-slate-50 text-slate-900 text-sm focus:bg-white focus:outline-none focus:ring-2 transition-all ${
                  errors.name
                    ? 'border-red-300 focus:ring-red-200'
                    : 'border-slate-200 focus:ring-teal-200 focus:border-teal-600'
                }`}
              />
            </div>

            {/* Autocomplete Dropdown */}
            {searchFocused && filteredSuggestions.length > 0 && (
              <div className="absolute left-0 right-0 top-14 bg-white rounded-xl shadow-xl border border-slate-200 p-2 z-30 flex flex-col gap-1">
                <div className="px-3 py-1 text-[11px] font-semibold uppercase text-teal-700 tracking-wider flex items-center gap-1 border-b border-slate-100 pb-1.5 mb-1">
                  <CheckCircle className="w-3.5 h-3.5" />
                  Verified Indian Formulations
                </div>
                {filteredSuggestions.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => selectSuggestion(m)}
                    className="w-full text-left p-2.5 rounded-lg hover:bg-teal-50/60 flex items-center justify-between text-xs transition-colors"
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
                      <div className="text-slate-500 text-[11px] mt-0.5">{m.drugClass}</div>
                    </div>
                    <span className="text-teal-700 font-medium text-[11px]">Select</span>
                  </button>
                ))}
              </div>
            )}
          </div>
          {errors.name && <p className="text-xs text-red-600 mt-1">{errors.name}</p>}
        </div>

        {/* Generic Name */}
        <div>
          <label htmlFor="generic-name" className="block text-xs font-medium text-slate-700 mb-1">
            Active generic substance (Optional, used for interactions)
          </label>
          <input
            id="generic-name"
            type="text"
            value={genericName}
            onChange={(e) => setGenericName(e.target.value)}
            placeholder="e.g. Paracetamol, Metformin Hydrochloride"
            className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-slate-50 text-slate-900 text-xs focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-200"
          />
        </div>

        {/* Free text dose / packaging note */}
        <div>
          <label htmlFor="dose-text" className="block text-xs font-medium text-slate-700 mb-1">
            Dose / Strength as written on your box (Only shown back to you)
          </label>
          <input
            id="dose-text"
            type="text"
            value={doseText}
            onChange={(e) => setDoseText(e.target.value)}
            placeholder="e.g. 1 tablet, 500mg after breakfast, 2 puffs"
            maxLength={100}
            className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-slate-50 text-slate-900 text-xs focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-200"
          />
          <span className="text-[11px] text-slate-500 mt-0.5 block">
            SafeSteps never advises doses. This is kept solely for your personal reference.
          </span>
        </div>

        {/* Purpose */}
        <div>
          <label htmlFor="purpose" className="block text-xs font-medium text-slate-700 mb-1">
            What is this medicine generally used for?
          </label>
          <input
            id="purpose"
            type="text"
            value={purpose}
            onChange={(e) => setPurpose(e.target.value)}
            placeholder="e.g. Blood pressure regulation, fever relief, diabetes control"
            maxLength={200}
            className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-slate-50 text-slate-900 text-xs focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-200"
          />
          {errors.purpose && <p className="text-xs text-red-600 mt-1">{errors.purpose}</p>}
        </div>
      </div>

      {/* 2. Schedule & Reminder Times */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200/90 shadow-sm space-y-4">
        <div>
          <label className="block text-sm font-semibold text-slate-900 mb-2">
            Schedule & Dosing Times
          </label>

          {/* Presets */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-4">
            <button
              type="button"
              onClick={() => applyPreset('once')}
              className={`h-10 px-3 rounded-xl text-xs font-medium border transition-colors ${
                times.length === 1
                  ? 'bg-teal-700 text-white border-teal-700'
                  : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
              }`}
            >
              Once daily (8 AM)
            </button>
            <button
              type="button"
              onClick={() => applyPreset('twice')}
              className={`h-10 px-3 rounded-xl text-xs font-medium border transition-colors ${
                times.length === 2
                  ? 'bg-teal-700 text-white border-teal-700'
                  : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
              }`}
            >
              Twice daily
            </button>
            <button
              type="button"
              onClick={() => applyPreset('thrice')}
              className={`h-10 px-3 rounded-xl text-xs font-medium border transition-colors ${
                times.length === 3
                  ? 'bg-teal-700 text-white border-teal-700'
                  : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
              }`}
            >
              3 times daily
            </button>
            <button
              type="button"
              onClick={() => applyPreset('prn')}
              className={`h-10 px-3 rounded-xl text-xs font-medium border transition-colors ${
                times.length === 0
                  ? 'bg-teal-700 text-white border-teal-700'
                  : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
              }`}
            >
              As needed (PRN)
            </button>
          </div>

          {/* Current Scheduled Times Chips */}
          <div className="space-y-2">
            <span className="text-xs font-medium text-slate-600 block">
              Configured Reminder Times ({times.length}/6 max per day):
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {times.length === 0 ? (
                <span className="text-xs text-slate-500 italic">
                  No fixed times set (as-needed basis).
                </span>
              ) : (
                times.map((t) => (
                  <span
                    key={t}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-teal-50 border border-teal-200 text-teal-900 text-xs font-semibold"
                  >
                    <Clock className="w-3.5 h-3.5 text-teal-700" />
                    {t}
                    <button
                      type="button"
                      onClick={() => removeTime(t)}
                      aria-label={`Remove time ${t}`}
                      className="hover:text-red-600 p-0.5 ml-1 rounded-full hover:bg-teal-100/50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </span>
                ))
              )}
            </div>
            {errors.times && <p className="text-xs text-red-600 mt-1">{errors.times}</p>}
          </div>

          {/* Add custom time */}
          {times.length < 6 && (
            <div className="flex items-center gap-2 pt-3 mt-3 border-t border-slate-100">
              <input
                type="time"
                value={newTimeInput}
                onChange={(e) => setNewTimeInput(e.target.value)}
                className="h-10 px-3 rounded-xl border border-slate-200 bg-slate-50 text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-200"
              />
              <button
                type="button"
                onClick={addTime}
                className="h-10 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium text-xs flex items-center gap-1.5 transition-colors"
              >
                <Plus className="w-4 h-4" />
                Add reminder time
              </button>
            </div>
          )}
        </div>

        {/* Reminders Toggle */}
        <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
          <div>
            <span className="text-sm font-semibold text-slate-900 block">
              Enable dose reminders
            </span>
            <span className="text-xs text-slate-500">
              Send notifications to your enabled channels at scheduled times
            </span>
          </div>
          <label className="relative inline-flex items-center cursor-pointer">
            <input
              type="checkbox"
              checked={remindersEnabled}
              onChange={(e) => setRemindersEnabled(e.target.checked)}
              className="sr-only peer"
            />
            <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-teal-700"></div>
          </label>
        </div>
      </div>

      {/* 3. Duration & Dates */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200/90 shadow-sm space-y-4">
        <label className="block text-sm font-semibold text-slate-900 mb-1">
          Course Duration
        </label>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="start-date" className="block text-xs font-medium text-slate-700 mb-1">
              Start Date
            </label>
            <input
              id="start-date"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-slate-50 text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-200"
            />
          </div>

          <div>
            <label htmlFor="end-date" className="block text-xs font-medium text-slate-700 mb-1">
              End Date (Optional for finite antibiotic courses)
            </label>
            <input
              id="end-date"
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-slate-50 text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-200"
            />
          </div>
        </div>
        {errors.endDate && <p className="text-xs text-red-600">{errors.endDate}</p>}
      </div>

      {/* 4. Notes (Never Logged) */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200/90 shadow-sm space-y-2">
        <label htmlFor="notes" className="block text-sm font-semibold text-slate-900">
          Personal Notes (Private, never logged)
        </label>
        <textarea
          id="notes"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          rows={3}
          maxLength={500}
          placeholder="e.g. Prescribed by Dr. Sharma at Apollo, finish complete pack."
          className="w-full p-3 rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-200"
        />
        {errors.notes && <p className="text-xs text-red-600">{errors.notes}</p>}
      </div>

      {/* Submit Button */}
      <div className="flex items-center justify-end gap-3 pt-4">
        <Link
          href="/medicines"
          className="h-12 px-5 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-700 font-medium text-sm flex items-center justify-center transition-colors"
        >
          Cancel
        </Link>
        <button
          type="submit"
          disabled={isSubmitting}
          className="h-12 px-6 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-medium text-sm flex items-center justify-center gap-2 shadow-sm transition-colors focus:ring-4 focus:ring-teal-200 disabled:opacity-50"
        >
          <Save className="w-4 h-4" />
          <span>{isSubmitting ? 'Saving...' : isEditing ? 'Update medicine' : 'Save medicine'}</span>
        </button>
      </div>
    </form>
  )
}

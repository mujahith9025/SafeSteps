'use client'

import React, { useState, useEffect } from 'react'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft, Loader2, AlertCircle } from 'lucide-react'
import { MedicineForm } from '@/components/medicines/MedicineForm'
import { UserMedicineRecord } from '@/medications/validation'

export default function EditMedicinePage() {
  const params = useParams()
  const id = params?.id as string

  const [medicine, setMedicine] = useState<UserMedicineRecord | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!id) return
    const fetchMed = async () => {
      try {
        setIsLoading(true)
        setError(null)
        const res = await fetch(`/api/medicines/${id}`)
        if (!res.ok) {
          if (res.status === 404) {
            setError('Medication record not found.')
            return
          }
          throw new Error('Failed to load medication details.')
        }
        const data = await res.json()
        setMedicine(data.medicine)
      } catch (err: any) {
        setError(err?.message || 'Error loading medication.')
      } finally {
        setIsLoading(false)
      }
    }
    fetchMed()
  }, [id])

  if (isLoading) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-16 flex flex-col items-center justify-center gap-3">
        <Loader2 className="w-8 h-8 animate-spin text-teal-700" />
        <p className="text-sm text-slate-500">Loading medication schedule...</p>
      </div>
    )
  }

  if (error || !medicine) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-12">
        <div className="p-6 bg-red-50 border border-red-200 rounded-2xl text-center space-y-4">
          <AlertCircle className="w-8 h-8 text-red-600 mx-auto" />
          <h2 className="text-lg font-semibold text-slate-900">{error || 'Medication Not Found'}</h2>
          <p className="text-sm text-slate-600">
            The medication record may have been removed or you do not have permission to view it.
          </p>
          <Link
            href="/medicines"
            className="inline-flex items-center gap-2 px-4 py-2 bg-slate-900 text-white rounded-xl text-sm font-medium hover:bg-slate-800 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to My Medicines</span>
          </Link>
        </div>
      </div>
    )
  }

  return (
    <div className="max-w-4xl mx-auto px-4 py-8">
      <MedicineForm initialData={medicine} isEditing={true} />
    </div>
  )
}

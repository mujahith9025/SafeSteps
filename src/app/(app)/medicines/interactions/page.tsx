'use client'

import React, { useState, useEffect } from 'react'
import { InteractionResultsView } from '@/components/medicines/InteractionResultsView'
import { Loader2 } from 'lucide-react'

export default function InteractionsPage() {
  const [initialMedicines, setInitialMedicines] = useState<string[]>([])
  const [profileContext, setProfileContext] = useState<{
    allergies?: string[]
    conditions?: string[]
  }>({})
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    const loadUserData = async () => {
      try {
        const res = await fetch('/api/medicines')
        if (res.ok) {
          const data = await res.json()
          if (data?.medicines && Array.isArray(data.medicines)) {
            const activeMeds = data.medicines
              .filter((m: any) => !m.paused)
              .map((m: any) => m.name)
            setInitialMedicines(activeMeds)
          }
          if (data?.profileContext) {
            setProfileContext(data.profileContext)
          }
        }
      } catch (err) {
        console.warn('Could not load user medicines for interaction check:', err)
      } finally {
        setIsLoading(false)
      }
    }
    loadUserData()
  }, [])

  if (isLoading) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-16 flex flex-col items-center justify-center gap-3">
        <Loader2 className="w-8 h-8 animate-spin text-teal-700" />
        <p className="text-sm text-slate-500">Checking medication interactions...</p>
      </div>
    )
  }

  return (
    <div className="max-w-5xl mx-auto px-4 py-8">
      <InteractionResultsView
        initialMedicines={initialMedicines}
        profileContext={profileContext}
      />
    </div>
  )
}

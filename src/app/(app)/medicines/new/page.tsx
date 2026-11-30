'use client'

import React from 'react'
import { MedicineForm } from '@/components/medicines/MedicineForm'

export default function NewMedicinePage() {
  return (
    <div className="max-w-4xl mx-auto px-4 py-8">
      <MedicineForm isEditing={false} />
    </div>
  )
}

import React from 'react';
import type { Metadata } from 'next';
import { getReviewCasesAction } from '@/app/(clinician)/actions';
import { ClinicianQueueClient } from './ClinicianQueueClient';

export const metadata: Metadata = {
  title: 'Cases to Review | SafeSteps Clinician Portal',
  description: 'Clinical safety audit queue for flagged and anonymised triage consultations.',
};

export const dynamic = 'force-dynamic';

export default async function ClinicianQueuePage() {
  const data = await getReviewCasesAction();

  return (
    <ClinicianQueueClient
      initialCases={data.cases}
      initialCounts={data.counts}
    />
  );
}

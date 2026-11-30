import React from 'react';
import type { Metadata } from 'next';
import { getCaseDetailAction } from '@/app/(clinician)/actions';
import { ClinicianCaseDetailClient } from './ClinicianCaseDetailClient';

interface CaseDetailPageProps {
  params: Promise<{ id: string }>;
}

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: CaseDetailPageProps): Promise<Metadata> {
  const { id } = await params;
  return {
    title: `Case ${id} | SafeSteps Clinician Audit`,
    description: `Clinical safety audit and review assessment for case ${id}.`,
  };
}

export default async function ClinicianCaseDetailPage({ params }: CaseDetailPageProps) {
  const { id } = await params;
  const { caseItem, existingFeedback } = await getCaseDetailAction(id);

  return (
    <ClinicianCaseDetailClient
      caseItem={caseItem}
      existingFeedback={existingFeedback}
    />
  );
}

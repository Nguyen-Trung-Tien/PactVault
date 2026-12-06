'use client';

import { useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import { PactStudio } from '@/features/pacts/components/pact-studio';

function NewPactContent() {
  const searchParams = useSearchParams();
  const templateId = searchParams.get('templateId') ?? undefined;
  return <PactStudio mode="create" templateId={templateId} />;
}

export default function NewPactPage() {
  return (
    <Suspense fallback={<Skeleton className="h-[560px] w-full rounded-2xl" />}>
      <NewPactContent />
    </Suspense>
  );
}

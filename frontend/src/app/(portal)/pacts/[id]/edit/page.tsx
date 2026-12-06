'use client';

import { useParams } from 'next/navigation';
import { PactStudio } from '@/features/pacts/components/pact-studio';

export default function EditPactPage() {
  const params = useParams<{ id: string }>();
  return <PactStudio mode="edit" pactId={params.id} />;
}

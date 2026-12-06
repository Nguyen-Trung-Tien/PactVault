'use client';

import { useParams } from 'next/navigation';
import { PactRoom } from '@/features/pacts/components/pact-room';

export default function PactDetailPage() {
  const params = useParams<{ id: string }>();
  return <PactRoom pactId={params.id} />;
}

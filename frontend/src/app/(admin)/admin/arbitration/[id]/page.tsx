import { ArbitrationWarRoom } from '@/features/admin/components/war-room';

export default async function AdminArbitrationDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <ArbitrationWarRoom disputeId={id} />;
}

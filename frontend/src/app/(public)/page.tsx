import { HealthStatusCard } from '@/features/health/components/health-status-card';

export default function HomePage() {
  return (
    <main className="flex min-h-dvh w-full items-center justify-center px-4 py-10">
      <HealthStatusCard />
    </main>
  );
}

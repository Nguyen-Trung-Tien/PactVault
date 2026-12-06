import type { ReactNode } from 'react';
import { AppShell } from '@/components/shared/app-shell';
import { PortalAuthGuard } from '@/features/auth/auth-provider';

export default function PortalLayout({ children }: { children: ReactNode }) {
  return (
    <PortalAuthGuard>
      <AppShell variant="portal">{children}</AppShell>
    </PortalAuthGuard>
  );
}

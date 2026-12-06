import type { ReactNode } from 'react';
import { AppShell } from '@/components/shared/app-shell';
import { AdminAuthGuard } from '@/features/auth/auth-provider';

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <AdminAuthGuard>
      <AppShell variant="admin">{children}</AppShell>
    </AdminAuthGuard>
  );
}

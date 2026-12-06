import type { ReactNode } from 'react';

export type PactVaultRole = 'USER' | 'ARBITRATOR' | 'SUPER_ADMIN';

export interface RoleGateProps {
  currentRole?: PactVaultRole | null;
  allowedRoles: PactVaultRole[];
  fallback?: ReactNode;
  children: ReactNode;
}

export function RoleGate({
  currentRole,
  allowedRoles,
  fallback = null,
  children,
}: RoleGateProps) {
  if (!currentRole || !allowedRoles.includes(currentRole)) {
    return <>{fallback}</>;
  }
  return <>{children}</>;
}

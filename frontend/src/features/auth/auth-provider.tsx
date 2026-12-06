'use client';

import { useQueryClient } from '@tanstack/react-query';
import { usePathname, useRouter } from 'next/navigation';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import { apiClient } from '@/shared/api/client';
import { clearAccessToken, getAccessToken, setAccessToken } from '@/shared/api/token-store';
import type { AuthResponsePayload, LoginInput, RegisterInput, UserProfile } from './types';

interface AuthContextValue {
  user: UserProfile | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  login: (input: LoginInput) => Promise<UserProfile>;
  register: (input: RegisterInput) => Promise<UserProfile>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<UserProfile | null>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [user, setUser] = useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const refreshSession = useCallback(async (): Promise<UserProfile | null> => {
    try {
      let token = getAccessToken();
      if (!token) {
        const refreshRes = await apiClient.post<{ accessToken: string }>('/auth/refresh', undefined, {
          skipAuth: true,
          skipRefresh: true,
        });
        token = refreshRes.data.accessToken;
        setAccessToken(token);
      }

      const meRes = await apiClient.get<UserProfile>('/users/me');
      setUser(meRes.data);
      return meRes.data;
    } catch {
      clearAccessToken();
      setUser(null);
      return null;
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      await refreshSession();
      if (active) {
        setIsLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [refreshSession]);

  const login = useCallback(
    async (input: LoginInput): Promise<UserProfile> => {
      const res = await apiClient.post<AuthResponsePayload>('/auth/login', input, {
        skipAuth: true,
        skipRefresh: true,
      });
      setAccessToken(res.data.accessToken);
      setUser(res.data.user);
      queryClient.clear();
      return res.data.user;
    },
    [queryClient],
  );

  const register = useCallback(
    async (input: RegisterInput): Promise<UserProfile> => {
      const res = await apiClient.post<AuthResponsePayload>('/auth/register', input, {
        skipAuth: true,
        skipRefresh: true,
      });
      setAccessToken(res.data.accessToken);
      setUser(res.data.user);
      queryClient.clear();
      return res.data.user;
    },
    [queryClient],
  );

  const logout = useCallback(async () => {
    try {
      await apiClient.post('/auth/logout', undefined, { skipRefresh: true });
    } catch {
      // Ignore logout network error; always clear local session
    } finally {
      clearAccessToken();
      setUser(null);
      queryClient.clear();
    }
  }, [queryClient]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isLoading,
      isAuthenticated: Boolean(user),
      login,
      register,
      logout,
      refreshSession,
    }),
    [user, isLoading, login, register, logout, refreshSession],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}

function AuthShellSkeleton() {
  return (
    <div className="flex h-dvh w-full overflow-hidden bg-[var(--bg-canvas)]">
      <div className="hidden w-64 shrink-0 border-r border-[var(--border-hairline)] bg-[var(--bg-card)] p-4 lg:block">
        <Skeleton className="mb-6 h-8 w-36" />
        <div className="space-y-2">
          {Array.from({ length: 6 }).map((_, idx) => (
            <Skeleton key={idx} className="h-9 w-full rounded-xl" />
          ))}
        </div>
      </div>
      <div className="flex flex-1 flex-col overflow-hidden">
        <div className="flex h-14 items-center justify-between border-b border-[var(--border-hairline)] px-6">
          <Skeleton className="h-5 w-32" />
          <div className="flex items-center gap-2">
            <Skeleton className="h-8 w-8 rounded-lg" />
            <Skeleton className="h-8 w-8 rounded-lg" />
            <Skeleton className="h-8 w-8 rounded-lg" />
          </div>
        </div>
        <div className="flex-1 p-6">
          <div className="mx-auto max-w-[1440px] space-y-6">
            <Skeleton className="h-10 w-64" />
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
              <Skeleton className="h-36 rounded-2xl" />
              <Skeleton className="h-36 rounded-2xl" />
              <Skeleton className="h-36 rounded-2xl md:col-span-2" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function PortalAuthGuard({ children }: { children: ReactNode }) {
  const { isAuthenticated, isLoading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      const nextParam = pathname ? `?next=${encodeURIComponent(pathname)}` : '';
      router.replace(`/login${nextParam}`);
    }
  }, [isAuthenticated, isLoading, pathname, router]);

  if (isLoading || !isAuthenticated) {
    return <AuthShellSkeleton />;
  }

  return <>{children}</>;
}

export function AdminAuthGuard({ children }: { children: ReactNode }) {
  const { user, isAuthenticated, isLoading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  const hasAdminAccess =
    isAuthenticated && (user?.role === 'ARBITRATOR' || user?.role === 'SUPER_ADMIN');

  useEffect(() => {
    if (isLoading) return;
    if (!isAuthenticated) {
      const nextParam = pathname ? `?next=${encodeURIComponent(pathname)}` : '';
      router.replace(`/login${nextParam}`);
      return;
    }
    if (user?.role === 'USER') {
      router.replace('/dashboard');
    }
  }, [isAuthenticated, isLoading, pathname, router, user?.role]);

  if (isLoading || !hasAdminAccess) {
    return <AuthShellSkeleton />;
  }

  return <>{children}</>;
}

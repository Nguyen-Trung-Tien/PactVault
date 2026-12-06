'use client';

import {
  Bell,
  BookOpenCheck,
  FileSignature,
  Gavel,
  LayoutDashboard,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Scale,
  ScrollText,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useState, type ReactNode } from 'react';
import { LanguageSwitcher } from '@/components/shared/language-switcher';
import { NotificationPopover } from '@/components/shared/notification-popover';
import { ThemeToggle } from '@/components/shared/theme-toggle';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { cn } from '@/shared/lib/cn';

export interface AppNavItem {
  href: string;
  labelKey: string;
  icon: LucideIcon;
}

const PORTAL_NAV_ITEMS: AppNavItem[] = [
  { href: '/dashboard', labelKey: 'nav.dashboard', icon: LayoutDashboard },
  { href: '/pacts', labelKey: 'nav.pacts', icon: FileSignature },
  { href: '/pacts/new', labelKey: 'nav.studio', icon: ShieldCheck },
  { href: '/wallet', labelKey: 'nav.wallet', icon: Wallet },
  { href: '/disputes', labelKey: 'nav.disputes', icon: ShieldAlert },
  { href: '/notifications', labelKey: 'nav.notifications', icon: Bell },
  { href: '/settings', labelKey: 'nav.settings', icon: Settings },
];

const ADMIN_NAV_ITEMS: AppNavItem[] = [
  { href: '/admin/arbitration', labelKey: 'nav.adminQueue', icon: Gavel },
  { href: '/admin/rules', labelKey: 'nav.adminRules', icon: BookOpenCheck },
  { href: '/admin/ledger', labelKey: 'nav.adminLedger', icon: Scale },
  { href: '/admin/users', labelKey: 'nav.adminUsers', icon: Users },
  { href: '/admin/audit-logs', labelKey: 'nav.adminAuditLogs', icon: ScrollText },
];

export interface AppShellProps {
  variant: 'portal' | 'admin';
  children: ReactNode;
}

export function AppShell({ variant, children }: AppShellProps) {
  const t = useTranslations();
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems = variant === 'admin' ? ADMIN_NAV_ITEMS : PORTAL_NAV_ITEMS;
  const workspaceLabel = variant === 'admin' ? t('nav.adminLabel') : t('nav.portalLabel');

  const renderNavLinks = (isCollapsed: boolean, onNavigate?: () => void) => (
    <nav className="flex-1 space-y-1 overflow-y-auto px-2 py-3">
      {navItems.map((item) => {
        const Icon = item.icon;
        const isActive = pathname === item.href || pathname.startsWith(`${item.href}/`);
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            title={isCollapsed ? t(item.labelKey) : undefined}
            className={cn(
              'flex min-w-0 items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors',
              isActive
                ? 'bg-[var(--accent-primary)]/12 text-[var(--accent-primary)]'
                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]',
              isCollapsed && 'justify-center px-2',
            )}
          >
            <Icon className="h-4 w-4 shrink-0" />
            {!isCollapsed ? <span className="truncate">{t(item.labelKey)}</span> : null}
          </Link>
        );
      })}
    </nav>
  );

  return (
    <div className="flex h-dvh w-full overflow-hidden bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          'hidden shrink-0 flex-col border-r border-[var(--border-hairline)] bg-[var(--bg-card)] transition-[width] duration-200 lg:flex',
          collapsed ? 'w-16' : 'w-64',
        )}
      >
        <div
          className={cn(
            'flex h-14 shrink-0 items-center border-b border-[var(--border-hairline)] px-3',
            collapsed ? 'justify-center' : 'justify-between',
          )}
        >
          {!collapsed ? (
            <Link href="/" className="flex min-w-0 items-center gap-2">
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--accent-primary)] text-white">
                <ShieldCheck className="h-4 w-4" />
              </div>
              <span className="truncate text-sm font-semibold tracking-tight">
                {t('brand.name')}
              </span>
            </Link>
          ) : null}
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => setCollapsed((prev) => !prev)}
            aria-label={collapsed ? t('nav.openMenu') : t('nav.closeMenu')}
            className="h-8 w-8 shrink-0"
          >
            {collapsed ? (
              <PanelLeftOpen className="h-4 w-4" />
            ) : (
              <PanelLeftClose className="h-4 w-4" />
            )}
          </Button>
        </div>
        {renderNavLinks(collapsed)}
      </aside>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <header className="progressive-blur sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between gap-3 border-b border-[var(--border-hairline)] px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            {/* Mobile Sheet Navigation */}
            <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
              <SheetTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={t('nav.openMenu')}
                  className="lg:hidden"
                >
                  <Menu className="h-5 w-5" />
                </Button>
              </SheetTrigger>
              <SheetContent side="left" className="p-0">
                <div className="flex h-14 items-center gap-2 border-b border-[var(--border-hairline)] px-4">
                  <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--accent-primary)] text-white">
                    <ShieldCheck className="h-4 w-4" />
                  </div>
                  <SheetTitle className="truncate text-sm font-semibold">
                    {t('brand.name')}
                  </SheetTitle>
                </div>
                {renderNavLinks(false, () => setMobileOpen(false))}
              </SheetContent>
            </Sheet>

            <span className="truncate text-xs font-medium uppercase tracking-wider text-[var(--text-secondary)]">
              {workspaceLabel}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <NotificationPopover />
            <LanguageSwitcher />
            <ThemeToggle />
          </div>
        </header>

        <main className="flex-1 min-w-0 overflow-y-auto overflow-x-clip">
          <div className="mx-auto w-full max-w-[1440px] min-w-0 p-4 sm:p-6">{children}</div>
        </main>
      </div>
    </div>
  );
}

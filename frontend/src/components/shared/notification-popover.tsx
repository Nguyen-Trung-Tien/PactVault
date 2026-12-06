'use client';

import { Bell, CheckCheck } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/shared/lib/cn';

export interface NotificationItem {
  id: string;
  title: string;
  body?: string;
  createdAt: string;
  read: boolean;
}

export interface NotificationPopoverProps {
  items?: NotificationItem[];
  unreadCount?: number;
  onMarkRead?: (id: string) => void;
  onMarkAllRead?: () => void;
}

export function NotificationPopover({
  items = [],
  unreadCount = 0,
  onMarkRead,
  onMarkAllRead,
}: NotificationPopoverProps) {
  const t = useTranslations('notifications');

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={t('title')}
          className="relative"
        >
          <Bell className="h-4 w-4" />
          {unreadCount > 0 ? (
            <span className="absolute right-1.5 top-1.5 flex h-2 w-2 rounded-full bg-[var(--status-risk-high)]" />
          ) : null}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-0">
        <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-4 py-3">
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold">{t('title')}</span>
            {unreadCount > 0 ? (
              <span className="rounded-full bg-[var(--accent-primary)]/15 px-2 py-0.5 font-mono text-[11px] font-medium tabular-nums text-[var(--accent-primary)]">
                {unreadCount}
              </span>
            ) : null}
          </div>
          {unreadCount > 0 && onMarkAllRead ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onMarkAllRead}
              className="h-7 px-2 text-xs"
            >
              <CheckCheck className="h-3.5 w-3.5" />
              <span>{t('markAllRead')}</span>
            </Button>
          ) : null}
        </div>

        <div className="max-h-72 overflow-y-auto divide-y divide-[var(--border-hairline)]">
          {items.length === 0 ? (
            <p className="px-4 py-8 text-center text-xs text-[var(--text-secondary)]">
              {t('empty')}
            </p>
          ) : (
            items.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onMarkRead?.(item.id)}
                className={cn(
                  'flex w-full flex-col gap-1 px-4 py-3 text-left transition-colors hover:bg-[var(--bg-card)] cursor-pointer',
                  !item.read && 'bg-[var(--accent-primary)]/5',
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-xs font-medium text-[var(--text-primary)]">
                    {item.title}
                  </span>
                  {!item.read ? (
                    <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent-primary)]" />
                  ) : null}
                </div>
                {item.body ? (
                  <p className="line-clamp-2 text-xs text-[var(--text-secondary)]">{item.body}</p>
                ) : null}
                <span className="font-mono text-[11px] tabular-nums text-[var(--text-secondary)]">
                  {item.createdAt}
                </span>
              </button>
            ))
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}

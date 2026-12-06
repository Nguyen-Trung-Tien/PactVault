'use client';

import { AlertTriangle, Eye, EyeOff } from 'lucide-react';
import { useTranslations } from 'next-intl';
import * as React from 'react';
import { Input } from '@/components/ui/input';
import { cn } from '@/shared/lib/cn';

export type PasswordInputProps = Omit<React.ComponentProps<'input'>, 'type'>;

const PasswordInput = React.forwardRef<HTMLInputElement, PasswordInputProps>(
  ({ className, onKeyDown, onKeyUp, onBlur, ...props }, ref) => {
    const t = useTranslations('auth');
    const [visible, setVisible] = React.useState(false);
    const [capsLockOn, setCapsLockOn] = React.useState(false);

    const handleKeyEvent = (event: React.KeyboardEvent<HTMLInputElement>) => {
      if (typeof event.getModifierState === 'function') {
        setCapsLockOn(event.getModifierState('CapsLock'));
      }
    };

    return (
      <div className="space-y-1.5">
        <div className="relative">
          <Input
            ref={ref}
            type={visible ? 'text' : 'password'}
            className={cn('pr-10', className)}
            onKeyDown={(e) => {
              handleKeyEvent(e);
              onKeyDown?.(e);
            }}
            onKeyUp={(e) => {
              handleKeyEvent(e);
              onKeyUp?.(e);
            }}
            onBlur={(e) => {
              setCapsLockOn(false);
              onBlur?.(e);
            }}
            {...props}
          />
          <button
            type="button"
            aria-label={visible ? t('hidePassword') : t('showPassword')}
            aria-pressed={visible}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setVisible((prev) => !prev)}
            className="absolute inset-y-0 right-1 my-auto flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]"
          >
            {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        </div>

        {capsLockOn ? (
          <p className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--status-risk-medium)]">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
            <span>{t('capsLockOn')}</span>
          </p>
        ) : null}
      </div>
    );
  },
);
PasswordInput.displayName = 'PasswordInput';

export { PasswordInput };

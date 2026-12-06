'use client';

import { Check, Copy, Fingerprint } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { cn } from '@/shared/lib/cn';

export interface HashChipProps {
  hash: string;
  headLength?: number;
  tailLength?: number;
  className?: string;
}

export function HashChip({
  hash,
  headLength = 8,
  tailLength = 6,
  className,
}: HashChipProps) {
  const t = useTranslations();
  const [copied, setCopied] = useState(false);

  const shortHash =
    hash.length > headLength + tailLength + 3
      ? `${hash.slice(0, headLength)}...${hash.slice(-tailLength)}`
      : hash;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(hash);
      setCopied(true);
      toast.success(t('actions.copied'));
      setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error(t('errors.common.unknown'));
    }
  };

  return (
    <div
      className={cn(
        'inline-flex min-w-0 max-w-full items-center gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-2 py-1 text-xs text-[var(--text-primary)]',
        className,
      )}
    >
      <Dialog>
        <DialogTrigger asChild>
          <button
            type="button"
            className="inline-flex min-w-0 items-center gap-1.5 font-mono tabular-nums transition-colors hover:text-[var(--accent-primary)] cursor-pointer"
            title={t('fintech.hashFullTitle')}
          >
            <Fingerprint className="h-3.5 w-3.5 shrink-0 text-[var(--text-secondary)]" />
            <span className="truncate">{shortHash}</span>
          </button>
        </DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('fintech.hashFullTitle')}</DialogTitle>
          </DialogHeader>
          <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-card)] p-3 font-mono text-xs break-all tabular-nums text-[var(--text-primary)]">
            {hash}
          </div>
        </DialogContent>
      </Dialog>

      <Button
        type="button"
        variant="ghost"
        size="icon"
        onClick={() => void handleCopy()}
        aria-label={t('actions.copy')}
        className="h-6 w-6 shrink-0"
      >
        {copied ? (
          <Check className="h-3 w-3 text-[var(--status-verified)]" />
        ) : (
          <Copy className="h-3 w-3" />
        )}
      </Button>
    </div>
  );
}

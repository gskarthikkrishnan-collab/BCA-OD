import { getStatusMeta } from '@/lib/stateMachine';
import { cn } from '@/lib/utils';
import type { OdStatus } from '@/types/domain';

interface StatusBadgeProps {
  status: OdStatus;
  compact?: boolean;
  className?: string;
}

export function StatusBadge({ status, compact = false, className }: StatusBadgeProps) {
  const meta = getStatusMeta(status);

  const toneClasses = {
    approved:
      'bg-[var(--status-approved-bg)] text-[var(--status-approved)] border-[var(--status-approved-border)]',
    pending:
      'bg-[var(--status-pending-bg)] text-[var(--status-pending)] border-[var(--status-pending-border)]',
    rejected:
      'bg-[var(--status-rejected-bg)] text-[var(--status-rejected)] border-[var(--status-rejected-border)]',
    neutral:
      'bg-[var(--bg-elevated)] text-[var(--text-secondary)] border-[var(--border-hairline)]',
  }[meta.tone];

  const dotClasses = {
    approved: 'bg-[var(--status-approved)]',
    pending: 'bg-[var(--status-pending)]',
    rejected: 'bg-[var(--status-rejected)]',
    neutral: 'bg-[var(--text-secondary)]',
  }[meta.tone];

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium tracking-tight whitespace-nowrap',
        toneClasses,
        className,
      )}
    >
      <span className={cn('h-1.5 w-1.5 rounded-full', dotClasses)} aria-hidden="true" />
      {compact ? meta.shortLabel : meta.label}
    </span>
  );
}

import { motion } from 'motion/react';
import { Check, ShieldCheck, User } from 'lucide-react';
import { SPRING_SNAPPY } from '@/lib/motion';
import { cn } from '@/lib/utils';
import type { UserProfile } from '@/types/domain';

interface StaffSelectorCardsProps {
  label: string;
  hint?: string;
  value: string;
  onChange: (uid: string) => void;
  options: UserProfile[];
  loading?: boolean;
  error?: string;
  emptyMessage?: string;
}

export function StaffSelectorCards({
  label,
  hint,
  value,
  onChange,
  options,
  loading = false,
  error,
  emptyMessage = 'No active department faculty or HOD accounts found yet. Ask a Faculty member or HOD to sign in once.',
}: StaffSelectorCardsProps) {
  // Display HOD first alongside Faculty members so both are clearly discoverable
  const sortedOptions = [...options].sort((a, b) => {
    if (a.role === b.role) return a.name.localeCompare(b.name);
    return a.role === 'hod' ? -1 : 1;
  });

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-[var(--text-secondary)]">{label}</span>
        {hint && <span className="text-[11px] text-[var(--text-tertiary)]">{hint}</span>}
      </div>

      {loading ? (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {[0, 1].map((idx) => (
            <div
              key={idx}
              className="h-16 animate-pulse rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-inset)]"
            />
          ))}
        </div>
      ) : sortedOptions.length === 0 ? (
        <div className="rounded-2xl border border-[var(--status-pending-border)] bg-[var(--status-pending-bg)] p-3 text-xs text-[var(--status-pending)]">
          {emptyMessage}
        </div>
      ) : (
        <div
          role="radiogroup"
          aria-label={label}
          className="grid grid-cols-1 gap-2 sm:grid-cols-2"
        >
          {sortedOptions.map((staff) => {
            const selected = value === staff.uid;
            const isHod = staff.role === 'hod';
            const initials = staff.name
              .split(' ')
              .map((p) => p[0])
              .slice(0, 2)
              .join('')
              .toUpperCase();

            return (
              <motion.button
                key={staff.uid}
                type="button"
                role="radio"
                aria-checked={selected}
                whileTap={{ scale: 0.985 }}
                transition={SPRING_SNAPPY}
                onClick={() => onChange(staff.uid)}
                className={cn(
                  'flex items-center gap-3 rounded-2xl border p-3 text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--text-primary)]/30',
                  selected
                    ? 'border-[var(--accent-primary)] bg-[var(--bg-card)] shadow-xs'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-inset)] hover:border-[var(--border-strong)]',
                )}
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full border border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-xs font-semibold text-[var(--text-primary)]">
                  {staff.photoURL ? (
                    <img
                      src={staff.photoURL}
                      alt={staff.name}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    initials
                  )}
                </span>

                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5">
                    <span className="truncate text-xs font-semibold text-[var(--text-primary)]">
                      {staff.name}
                    </span>
                    <span
                      className={cn(
                        'inline-flex shrink-0 items-center gap-0.5 rounded-full border px-1.5 py-0.5 text-[9.5px] font-semibold uppercase tracking-wide',
                        isHod
                          ? 'border-[var(--status-approved-border)] bg-[var(--status-approved-bg)] text-[var(--status-approved)]'
                          : 'border-[var(--status-pending-border)] bg-[var(--status-pending-bg)] text-[var(--status-pending)]',
                      )}
                    >
                      {isHod ? (
                        <ShieldCheck className="h-2.5 w-2.5" />
                      ) : (
                        <User className="h-2.5 w-2.5" />
                      )}
                      <span>{isHod ? 'HOD' : 'Faculty'}</span>
                    </span>
                  </span>
                  <span className="mt-0.5 block truncate text-[10.5px] text-[var(--text-secondary)]">
                    {staff.registerNumber ?? staff.email}
                  </span>
                </span>

                <span
                  aria-hidden="true"
                  className={cn(
                    'flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors',
                    selected
                      ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[var(--accent-ink)]'
                      : 'border-[var(--border-strong)] bg-transparent',
                  )}
                >
                  {selected && <Check className="h-3 w-3 stroke-[2.8]" />}
                </span>
              </motion.button>
            );
          })}
        </div>
      )}

      {error && <p className="text-[11px] font-medium text-[var(--status-rejected)]">{error}</p>}
    </div>
  );
}

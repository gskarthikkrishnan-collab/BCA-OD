import { AnimatePresence, motion } from 'motion/react';
import { Check, Loader2, X } from 'lucide-react';
import { SPRING_MORPH, SPRING_SNAPPY } from '@/lib/motion';
import { cn } from '@/lib/utils';

export type MorphButtonStatus = 'idle' | 'loading' | 'success' | 'error';

interface MorphingButtonProps {
  status: MorphButtonStatus;
  idleLabel: string;
  loadingLabel?: string;
  successLabel?: string;
  errorLabel?: string;
  successVariant?: 'emerald' | 'surface';
  onClick?: () => void;
  type?: 'button' | 'submit';
  disabled?: boolean;
  fullWidth?: boolean;
  className?: string;
}

export function MorphingButton({
  status,
  idleLabel,
  loadingLabel = 'Processing...',
  successLabel = 'Confirmed',
  errorLabel = 'Try Again',
  successVariant = 'emerald',
  onClick,
  type = 'button',
  disabled = false,
  fullWidth = true,
  className,
}: MorphingButtonProps) {
  const isBusy = status === 'loading';
  const isSuccess = status === 'success';
  const isError = status === 'error';

  const successClass =
    successVariant === 'surface'
      ? 'bg-[var(--accent-primary)] text-[var(--accent-ink)] shadow-sm hover:opacity-95'
      : 'bg-emerald-500 text-white shadow-[0_6px_24px_-6px_rgba(34,197,94,0.65)]';

  return (
    <motion.button
      type={type}
      disabled={disabled || isBusy}
      onClick={onClick}
      layout
      whileHover={disabled || isBusy ? undefined : { scale: 1.01 }}
      whileTap={disabled || isBusy ? undefined : { scale: 0.98 }}
      transition={SPRING_MORPH}
      className={cn(
        'relative overflow-hidden h-12 rounded-full px-6 text-sm font-semibold inline-flex items-center justify-center gap-2 select-none cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--text-primary)]/30 disabled:opacity-55 disabled:pointer-events-none transition-colors duration-250',
        fullWidth && 'w-full',
        isSuccess
          ? successClass
          : isError
            ? 'bg-[var(--status-rejected-bg)] text-[var(--status-rejected)] border border-[var(--status-rejected-border)]'
            : isBusy
              ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] border border-[var(--border-hairline)]'
              : 'bg-[var(--accent-primary)] text-[var(--accent-ink)] shadow-sm hover:opacity-95',
        className,
      )}
    >
      {/* Frosted horizontal shimmer sweep while Processing... (Reference 2 00:01) */}
      {isBusy && (
        <span aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden rounded-full">
          <span className="animate-shimmer-sweep block h-full w-1/2 bg-gradient-to-r from-transparent via-black/10 to-transparent dark:via-white/15" />
        </span>
      )}

      <AnimatePresence mode="popLayout" initial={false}>
        {status === 'idle' && (
          <motion.span
            key="idle"
            initial={{ opacity: 0, y: 5 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -5 }}
            transition={{ duration: 0.16 }}
            className="inline-flex items-center gap-2"
          >
            {idleLabel}
          </motion.span>
        )}

        {status === 'loading' && (
          <motion.span
            key="loading"
            initial={{ opacity: 0, y: 5 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -5 }}
            transition={{ duration: 0.16 }}
            className="relative z-10 inline-flex items-center gap-2"
          >
            <Loader2 className="h-4 w-4 animate-spin text-[var(--text-secondary)]" />
            <span>{loadingLabel}</span>
          </motion.span>
        )}

        {status === 'success' && (
          <motion.span
            key="success"
            initial={
              successVariant === 'surface'
                ? { opacity: 0, y: 6, filter: 'blur(3px)' }
                : { opacity: 0, scale: 0.78 }
            }
            animate={
              successVariant === 'surface'
                ? { opacity: 1, y: 0, filter: 'blur(0px)' }
                : { opacity: 1, scale: 1 }
            }
            exit={{ opacity: 0, scale: 0.85 }}
            transition={SPRING_SNAPPY}
            className="inline-flex items-center gap-2"
          >
            {successVariant === 'emerald' && (
              <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-white/25">
                <Check className="h-3.5 w-3.5 stroke-[2.6]" />
              </span>
            )}
            <span>{successLabel}</span>
          </motion.span>
        )}

        {status === 'error' && (
          <motion.span
            key="error"
            initial={{ opacity: 0, scale: 0.85 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="inline-flex items-center gap-2"
          >
            <X className="h-4 w-4" />
            <span>{errorLabel}</span>
          </motion.span>
        )}
      </AnimatePresence>
    </motion.button>
  );
}

import { AnimatePresence, motion } from 'motion/react';
import { Check, Info, Loader2, X, AlertTriangle } from 'lucide-react';
import { useToast } from '@/contexts/ToastContext';
import { SPRING_SNAPPY } from '@/lib/motion';

export function ToastNotification() {
  const { toasts, dismissToast } = useToast();

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 top-4 z-[60] flex flex-col items-center gap-2 px-4 md:items-end md:right-6 md:left-auto"
    >
      <AnimatePresence initial={false}>
        {toasts.map((toast) => (
          <motion.div
            key={toast.id}
            layout
            initial={{ opacity: 0, y: -14, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.94 }}
            transition={SPRING_SNAPPY}
            className="pointer-events-auto relative flex w-full max-w-sm items-center gap-3 overflow-hidden rounded-full border border-[var(--border-hairline)] bg-[var(--bg-card)]/95 px-3.5 py-2.5 shadow-[var(--shadow-float)] backdrop-blur-md"
          >
            {/* Reference 2 inspired luminous sweep across the pill when pending/success */}
            {(toast.variant === 'pending' || toast.variant === 'success') && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 overflow-hidden rounded-full"
              >
                <div
                  className={
                    toast.variant === 'pending'
                      ? 'animate-shimmer-sweep h-full w-1/2 bg-gradient-to-r from-transparent via-blue-400/15 to-transparent'
                      : 'animate-aura-sweep h-full w-full bg-gradient-to-r from-transparent via-emerald-400/12 to-transparent'
                  }
                />
              </div>
            )}

            <div className="relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--bg-elevated)]">
              {toast.variant === 'pending' && (
                <Loader2 className="h-4 w-4 animate-spin text-blue-500" />
              )}
              {toast.variant === 'success' && (
                <motion.span
                  initial={{ scale: 0.5 }}
                  animate={{ scale: 1 }}
                  transition={SPRING_SNAPPY}
                  className="flex h-6 w-6 items-center justify-center rounded-full bg-emerald-500 text-white"
                >
                  <Check className="h-3.5 w-3.5 stroke-[2.5]" />
                </motion.span>
              )}
              {toast.variant === 'error' && (
                <AlertTriangle className="h-4 w-4 text-[var(--status-rejected)]" />
              )}
              {toast.variant === 'info' && (
                <Info className="h-4 w-4 text-[var(--text-secondary)]" />
              )}
            </div>

            <div className="relative z-10 min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-[var(--text-primary)]">
                {toast.title}
              </p>
              {toast.description && (
                <p className="truncate text-[11px] text-[var(--text-secondary)]">
                  {toast.description}
                </p>
              )}
            </div>

            {toast.actionLabel && toast.onAction ? (
              <button
                type="button"
                onClick={() => {
                  toast.onAction?.();
                  dismissToast(toast.id);
                }}
                className="relative z-10 shrink-0 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3 py-1 text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--border-strong)] cursor-pointer"
              >
                {toast.actionLabel}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                aria-label="Dismiss notification"
                className="relative z-10 shrink-0 rounded-full p-1 text-[var(--text-tertiary)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

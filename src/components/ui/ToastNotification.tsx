import type { CSSProperties } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, Info, Loader2, X, AlertTriangle } from 'lucide-react';
import { useToast } from '@/contexts/ToastContext';
import { useReducedMotionPreference } from '@/hooks/useReducedMotionPreference';
import { SPRING_LIQUID, SPRING_SNAPPY } from '@/lib/motion';

const PILL_WAVE_MASK: CSSProperties = {
  maskImage: 'linear-gradient(to right, transparent 0%, black 24%, black 76%, transparent 100%)',
  WebkitMaskImage:
    'linear-gradient(to right, transparent 0%, black 24%, black 76%, transparent 100%)',
};

const PILL_RIM_BLUE_MASK: CSSProperties = {
  padding: '1px',
  maskImage: 'linear-gradient(#fff 0 0), linear-gradient(#fff 0 0)',
  maskOrigin: 'content-box, border-box',
  maskClip: 'content-box, border-box',
  maskComposite: 'exclude',
  WebkitMaskImage: 'linear-gradient(#fff 0 0), linear-gradient(#fff 0 0)',
  WebkitMaskOrigin: 'content-box, border-box',
  WebkitMaskClip: 'content-box, border-box',
  WebkitMaskComposite: 'xor',
  background:
    'linear-gradient(90deg, transparent 5%, rgba(96, 165, 250, 0.85) 35%, rgba(186, 230, 253, 0.92) 55%, rgba(56, 189, 248, 0.6) 80%, transparent 98%)',
};

const PILL_SPARKLES = [
  { left: '24%', top: '28%', delay: 0.05 },
  { left: '42%', top: '64%', delay: 0.18 },
  { left: '56%', top: '24%', delay: 0.1 },
  { left: '68%', top: '56%', delay: 0.28 },
  { left: '80%', top: '34%', delay: 0.14 },
];

export function ToastNotification() {
  const { toasts, dismissToast } = useToast();
  const reducedMotion = useReducedMotionPreference();

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 top-[calc(env(safe-area-inset-top,0px)+0.75rem)] z-[60] flex flex-col items-center gap-2 px-3 md:top-auto md:bottom-6 md:left-6 md:right-auto md:items-start md:px-0"
    >
      <AnimatePresence initial={false}>
        {toasts.map((toast) => (
          <motion.div
            key={toast.id}
            layout
            initial={{ opacity: 0, y: 16, scale: 0.92, filter: 'blur(6px)' }}
            animate={{ opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' }}
            exit={{ opacity: 0, y: 10, scale: 0.94, filter: 'blur(4px)' }}
            transition={SPRING_LIQUID}
            className="liquid-glass-menu pointer-events-auto relative flex w-full max-w-[calc(100vw-1.5rem)] sm:max-w-[356px] items-center gap-3 overflow-hidden rounded-full p-2 pr-2.5"
          >
            {/* Pending ambient shimmer (00:08) */}
            {toast.variant === 'pending' && !reducedMotion && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 z-0 overflow-hidden rounded-full"
              >
                <div className="animate-shimmer-sweep h-full w-2/3 bg-gradient-to-r from-transparent via-sky-400/20 to-transparent" />
              </div>
            )}

            {/* Foreground left-to-right refractive blue blur + sparkle sweep when submitted (Reference 2 00:09) */}
            {toast.variant === 'success' && !reducedMotion && (
              <>
                <motion.div
                  aria-hidden="true"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: [0, 0.95, 0.25, 0] }}
                  transition={{ duration: 1.3, times: [0, 0.35, 0.72, 1] }}
                  className="pointer-events-none absolute inset-0 z-0 rounded-full"
                  style={PILL_RIM_BLUE_MASK}
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 z-20 overflow-hidden rounded-full"
                >
                  <div className="animate-pill-sweep relative h-full w-full will-change-transform">
                    <div
                      className="absolute inset-y-0 left-[12%] w-[74%] backdrop-blur-[5.5px]"
                      style={PILL_WAVE_MASK}
                    >
                      <div className="pill-cerulean-wave h-full w-full" />
                      {PILL_SPARKLES.map((sp, i) => (
                        <span
                          key={i}
                          style={{
                            left: sp.left,
                            top: sp.top,
                            animationDelay: `${sp.delay}s`,
                          }}
                          className="pill-sparkle-dot animate-glitter absolute h-1 w-1 rounded-full"
                        />
                      ))}
                    </div>
                  </div>
                </div>
              </>
            )}

            {/* Left status orb: royal blue while sending (00:08) -> frosted crisp check orb (00:10) */}
            <div className="relative z-10 flex h-9 w-9 shrink-0 items-center justify-center">
              <AnimatePresence mode="wait" initial={false}>
                {toast.variant === 'pending' && (
                  <motion.span
                    key="pending-icon"
                    initial={{ scale: 0.75, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 0.7, opacity: 0 }}
                    transition={SPRING_SNAPPY}
                    className="flex h-9 w-9 items-center justify-center rounded-full bg-[#1D63ED] text-white shadow-[0_0_16px_rgba(29,99,237,0.45)]"
                  >
                    <Loader2 className="h-4 w-4 animate-spin" />
                  </motion.span>
                )}

                {toast.variant === 'success' && (
                  <motion.span
                    key="success-icon"
                    initial={{ scale: 0.55, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={SPRING_SNAPPY}
                    className="flex h-9 w-9 items-center justify-center rounded-full border border-emerald-500/30 bg-emerald-500/15 text-emerald-600 dark:border-white/20 dark:bg-white/[0.14] dark:text-white"
                  >
                    <Check className="h-4 w-4 stroke-[2.5]" />
                  </motion.span>
                )}

                {toast.variant === 'error' && (
                  <motion.span
                    key="error-icon"
                    initial={{ scale: 0.8, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--status-rejected-bg)] text-[var(--status-rejected)]"
                  >
                    <AlertTriangle className="h-4 w-4" />
                  </motion.span>
                )}

                {toast.variant === 'info' && (
                  <motion.span
                    key="info-icon"
                    initial={{ scale: 0.8, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--bg-elevated)] text-[var(--text-secondary)]"
                  >
                    <Info className="h-4 w-4" />
                  </motion.span>
                )}
              </AnimatePresence>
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

            <AnimatePresence mode="popLayout">
              {toast.actionLabel && toast.onAction ? (
                <motion.button
                  key="action"
                  type="button"
                  initial={{ opacity: 0, scale: 0.78, filter: 'blur(4px)' }}
                  animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }}
                  exit={{ opacity: 0, scale: 0.8 }}
                  transition={SPRING_SNAPPY}
                  onClick={() => {
                    toast.onAction?.();
                    dismissToast(toast.id);
                  }}
                  className="relative z-10 shrink-0 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3.5 py-1.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--border-strong)] dark:border-white/12 dark:bg-white/[0.11] dark:hover:bg-white/[0.18] cursor-pointer"
                >
                  {toast.actionLabel}
                </motion.button>
              ) : (
                <button
                  key="close"
                  type="button"
                  onClick={() => dismissToast(toast.id)}
                  aria-label="Dismiss notification"
                  className="relative z-10 shrink-0 rounded-full p-1.5 text-[var(--text-tertiary)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </AnimatePresence>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

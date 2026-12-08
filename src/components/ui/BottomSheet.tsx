import { useEffect, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { X } from 'lucide-react';
import { EASE_REFINED, SPRING_LIQUID } from '@/lib/motion';
import { useReducedMotionPreference } from '@/hooks/useReducedMotionPreference';

interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  children: ReactNode;
  layoutId?: string;
}

export function BottomSheet({
  open,
  onClose,
  title,
  subtitle,
  children,
  layoutId,
}: BottomSheetProps) {
  const reducedMotion = useReducedMotionPreference();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center md:items-center md:p-6"
          role="dialog"
          aria-modal="true"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22, ease: EASE_REFINED }}
            onClick={onClose}
            className="fixed inset-0 bg-black/55 backdrop-blur-[2px]"
          />

          <motion.div
            layoutId={layoutId}
            initial={{
              opacity: 0,
              y: 36,
              scale: 0.95,
              filter: reducedMotion ? 'none' : 'blur(8px)',
            }}
            animate={{
              opacity: 1,
              y: 0,
              scale: 1,
              filter: 'blur(0px)',
            }}
            exit={{
              opacity: 0,
              y: 28,
              scale: 0.96,
              filter: reducedMotion ? 'none' : 'blur(8px)',
            }}
            transition={SPRING_LIQUID}
            className="relative z-10 flex w-full max-w-2xl max-h-[92dvh] sm:max-h-[88dvh] flex-col overflow-hidden rounded-t-[28px] border border-[var(--border-hairline)] bg-[var(--bg-card)] shadow-[var(--shadow-float)] md:rounded-[26px]"
          >
            {/* Unified non-scrolling top bar (prevents scrollbar corner notch & sticky seams) */}
            <div className="shrink-0 border-b border-[var(--border-hairline)] bg-[var(--bg-card)]">
              <div className="flex justify-center pt-2.5 pb-1 md:hidden" aria-hidden="true">
                <div className="h-1 w-10 rounded-full bg-[var(--border-strong)]" />
              </div>

              <div className="flex items-start justify-between gap-4 px-4 pt-2 pb-3.5 sm:px-6 sm:py-4">
                <div className="min-w-0">
                  {title && (
                    <h2 className="text-base font-semibold tracking-tight text-[var(--text-primary)]">
                      {title}
                    </h2>
                  )}
                  {subtitle && (
                    <p className="mt-0.5 text-xs text-[var(--text-secondary)]">{subtitle}</p>
                  )}
                </div>
                <motion.button
                  type="button"
                  onClick={onClose}
                  whileTap={{ scale: 0.9 }}
                  aria-label="Close sheet"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--text-primary)] transition-colors hover:border-[var(--border-strong)] cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </motion.button>
              </div>
            </div>

            {/* Dedicated scrollable body below header */}
            <div
              data-sheet-scroll
              className="flex-1 overflow-y-auto overflow-x-hidden overscroll-contain p-4 pb-[calc(env(safe-area-inset-bottom,0px)+1rem)] sm:p-6"
            >
              {children}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

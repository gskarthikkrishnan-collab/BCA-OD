import { AnimatePresence, motion } from 'motion/react';
import { Plus } from 'lucide-react';
import { SPRING_LIQUID } from '@/lib/motion';
import { useReducedMotionPreference } from '@/hooks/useReducedMotionPreference';
import { cn } from '@/lib/utils';

interface ExpandableActionButtonProps {
  isOpen: boolean;
  onClick: () => void;
  label?: string;
  showLabelOnDesktop?: boolean;
  className?: string;
}

export function ExpandableActionButton({
  isOpen,
  onClick,
  label = 'New OD',
  showLabelOnDesktop = false,
  className,
}: ExpandableActionButtonProps) {
  const reducedMotion = useReducedMotionPreference();

  return (
    <motion.button
      type="button"
      onClick={onClick}
      whileHover={reducedMotion ? undefined : { scale: 1.06 }}
      whileTap={reducedMotion ? undefined : { scale: 0.9 }}
      animate={{ scale: isOpen ? 1.04 : 1 }}
      transition={SPRING_LIQUID}
      aria-label={isOpen ? 'Close New OD menu' : 'Create New OD Request'}
      aria-expanded={isOpen}
      className={cn(
        'relative inline-flex shrink-0 items-center justify-center rounded-full cursor-pointer select-none transition-colors duration-250 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--text-primary)]/40',
        isOpen ? 'liquid-glass-fab-open' : 'liquid-glass-fab',
        showLabelOnDesktop ? 'h-11 px-4 gap-2 text-xs font-semibold' : 'h-[56px] w-[56px]',
        className,
      )}
    >
      <AnimatePresence>
        {isOpen && !reducedMotion && (
          <motion.span
            key="liquid-pulse"
            initial={{ scale: 0.72, opacity: 0.55 }}
            animate={{ scale: 1.5, opacity: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-full border border-white/40"
          />
        )}
      </AnimatePresence>

      <motion.span
        animate={{ rotate: isOpen ? 135 : 0 }}
        transition={SPRING_LIQUID}
        className="relative z-10 inline-flex items-center justify-center"
      >
        <Plus className="h-5 w-5 stroke-[2.2]" />
      </motion.span>
      {showLabelOnDesktop && <span className="relative z-10">{isOpen ? 'Close' : label}</span>}
    </motion.button>
  );
}

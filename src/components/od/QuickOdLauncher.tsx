import { useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Award,
  Briefcase,
  Cpu,
  FilePlus2,
  FlaskConical,
  GraduationCap,
  Mic2,
  Trophy,
} from 'lucide-react';
import { SPRING_LIQUID } from '@/lib/motion';
import { useReducedMotionPreference } from '@/hooks/useReducedMotionPreference';
import type { EventCategory } from '@/types/domain';

interface QuickOdLauncherProps {
  open: boolean;
  onClose: () => void;
  onSelectCategory: (category?: EventCategory) => void;
}

const LAUNCH_ITEMS: {
  id: string;
  label: string;
  category?: EventCategory;
  icon: typeof Cpu;
}[] = [
  { id: 'hackathon', label: 'Hackathon', category: 'Hackathon', icon: Cpu },
  { id: 'workshop', label: 'Workshop', category: 'Workshop', icon: FlaskConical },
  { id: 'conference', label: 'Conference', category: 'Conference', icon: Mic2 },
  { id: 'symposium', label: 'Symposium', category: 'Symposium', icon: GraduationCap },
  { id: 'competition', label: 'Contest', category: 'Competition', icon: Trophy },
  { id: 'industrial', label: 'Ind. Visit', category: 'Industrial Visit', icon: Briefcase },
  { id: 'seminar', label: 'Seminar', category: 'Research Seminar', icon: Award },
  { id: 'blank', label: 'Custom OD', icon: FilePlus2 },
];

export function QuickOdLauncher({
  open,
  onClose,
  onSelectCategory,
}: QuickOdLauncherProps) {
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
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
            className="fixed inset-0 z-30 bg-black/20 backdrop-blur-[1px]"
          />

          {/* Liquid glass blooming grid anchored toward bottom-right '+' on mobile and top-right on desktop */}
          <div className="pointer-events-none fixed inset-x-0 bottom-[5.35rem] z-40 flex justify-center px-3 md:inset-x-auto md:bottom-auto md:top-[4.65rem] md:left-1/2 md:-translate-x-1/2">
            <motion.div
              role="menu"
              aria-label="Quick OD request categories"
              initial={{
                opacity: 0,
                scale: reducedMotion ? 0.96 : 0.52,
                y: reducedMotion ? 8 : 22,
                filter: reducedMotion ? 'none' : 'blur(12px)',
              }}
              animate={{
                opacity: 1,
                scale: 1,
                y: 0,
                filter: 'blur(0px)',
              }}
              exit={{
                opacity: 0,
                scale: reducedMotion ? 0.96 : 0.52,
                y: reducedMotion ? 8 : 22,
                filter: reducedMotion ? 'none' : 'blur(12px)',
              }}
              transition={SPRING_LIQUID}
              style={{ transformOrigin: 'bottom right' }}
              className="liquid-glass-menu pointer-events-auto w-full max-w-[332px] rounded-[28px] p-3.5 md:[transform-origin:top_center]"
            >
              <div className="mb-2.5 flex items-center justify-between px-1.5">
                <span className="text-[11px] font-semibold tracking-tight text-[var(--text-secondary)]">
                  New On-Duty Request
                </span>
                <span className="text-[10px] text-[var(--text-tertiary)]">Choose type</span>
              </div>

              <div className="grid grid-cols-4 gap-1.5">
                {LAUNCH_ITEMS.map((item, idx) => {
                  const Icon = item.icon;
                  return (
                    <motion.button
                      key={item.id}
                      type="button"
                      role="menuitem"
                      initial={
                        reducedMotion
                          ? { opacity: 0 }
                          : { opacity: 0, scale: 0.8, y: 8 }
                      }
                      animate={{ opacity: 1, scale: 1, y: 0 }}
                      transition={{
                        ...SPRING_LIQUID,
                        delay: reducedMotion ? 0 : idx * 0.022,
                      }}
                      whileHover={reducedMotion ? undefined : { scale: 1.05, y: -1 }}
                      whileTap={reducedMotion ? undefined : { scale: 0.92 }}
                      onClick={() => onSelectCategory(item.category)}
                      className="group flex flex-col items-center justify-center gap-1.5 rounded-2xl px-1.5 py-2.5 text-center transition-colors hover:bg-black/[0.05] dark:hover:bg-white/[0.08] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--text-primary)]/30"
                    >
                      <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-black/[0.06] bg-white/60 text-[var(--text-primary)] shadow-2xs transition-transform group-hover:scale-105 dark:border-white/[0.1] dark:bg-white/[0.07]">
                        <Icon className="h-[18px] w-[18px] stroke-[1.8]" />
                      </span>
                      <span className="w-full truncate text-[10.5px] font-medium text-[var(--text-primary)]">
                        {item.label}
                      </span>
                    </motion.button>
                  );
                })}
              </div>
            </motion.div>
          </div>
        </>
      )}
    </AnimatePresence>
  );
}

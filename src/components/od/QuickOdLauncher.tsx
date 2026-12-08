import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  Briefcase,
  Building2,
  ChevronRight,
  Cpu,
  FilePlus2,
  FlaskConical,
  GraduationCap,
  Mic2,
  Trophy,
} from 'lucide-react';
import { SPRING_LIQUID } from '@/lib/motion';
import { INTERNAL_WORK_OPTIONS } from '@/lib/internalWorkOptions';
import { SPORTS_ACTIVITY_OPTIONS } from '@/lib/sportsOptions';
import { useReducedMotionPreference } from '@/hooks/useReducedMotionPreference';
import type { EventCategory, InternalWorkType, SportsActivityType } from '@/types/domain';

interface QuickOdLauncherProps {
  open: boolean;
  onClose: () => void;
  onSelectCategory?: (category?: EventCategory) => void;
  onSelectInternalWork?: (workType: InternalWorkType) => void;
  onSelectSportsActivity?: (activityType: SportsActivityType) => void;
}

type LauncherView = 'root' | 'event' | 'internal' | 'sports';

const EVENT_ITEMS: {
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
  onSelectInternalWork,
  onSelectSportsActivity,
}: QuickOdLauncherProps) {
  const reducedMotion = useReducedMotionPreference();
  const [view, setView] = useState<LauncherView>('root');

  useEffect(() => {
    if (open) setView('root');
  }, [open]);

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
            className="fixed inset-0 z-30 bg-black/30 backdrop-blur-[3px]"
          />

          {/* Centered cleanly above floating dock on mobile, top-center on desktop */}
          <div className="pointer-events-none fixed bottom-[calc(env(safe-area-inset-bottom,0px)+5.25rem)] inset-x-3 z-40 flex justify-center md:inset-x-auto md:bottom-auto md:top-[4.65rem] md:left-1/2 md:-translate-x-1/2">
            <motion.div
              role="menu"
              aria-label="New OD category selector"
              layout
              initial={{
                opacity: 0,
                scale: reducedMotion ? 0.96 : 0.86,
                y: reducedMotion ? 8 : 18,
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
                scale: reducedMotion ? 0.96 : 0.88,
                y: reducedMotion ? 8 : 16,
                filter: reducedMotion ? 'none' : 'blur(10px)',
              }}
              transition={SPRING_LIQUID}
              className="liquid-glass-menu pointer-events-auto w-full max-w-[390px] sm:max-w-[430px] max-h-[calc(100dvh-7.5rem)] overflow-y-auto overscroll-contain rounded-[26px] p-3.5 shadow-[var(--shadow-float)]"
            >
              <AnimatePresence mode="wait" initial={false}>
                {view === 'root' && (
                  <motion.div
                    key="view-root"
                    initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 6, filter: 'blur(4px)' }}
                    animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                    exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -6, filter: 'blur(4px)' }}
                    transition={{ duration: 0.16 }}
                    className="space-y-2.5"
                  >
                    <div className="flex items-center justify-between px-1">
                      <div>
                        <p className="text-xs font-semibold text-[var(--text-primary)]">
                          What is this OD for?
                        </p>
                        <p className="text-[11px] text-[var(--text-secondary)]">
                          Choose a category to get started
                        </p>
                      </div>
                    </div>

                    <div className="grid gap-2">
                      {/* 1. Event Participation OD */}
                      <motion.button
                        type="button"
                        role="menuitem"
                        whileHover={reducedMotion ? undefined : { scale: 1.01 }}
                        whileTap={reducedMotion ? undefined : { scale: 0.985 }}
                        onClick={() => setView('event')}
                        className="group flex w-full items-center gap-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-card)]/95 px-3 py-2.5 text-left transition-colors hover:border-[var(--border-strong)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--text-primary)]/30"
                      >
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--bg-elevated)] text-[var(--text-primary)] transition-transform group-hover:scale-105">
                          <Award className="h-[19px] w-[19px] stroke-[1.8]" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-[13px] font-semibold text-[var(--text-primary)]">
                            Event Participation OD
                          </span>
                          <span className="block truncate text-[11px] text-[var(--text-secondary)]">
                            Hackathons, workshops, conferences &amp; contests
                          </span>
                        </span>
                        <ChevronRight className="h-4 w-4 shrink-0 text-[var(--text-tertiary)] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--text-primary)]" />
                      </motion.button>

                      {/* 2. Internal Department Work OD */}
                      <motion.button
                        type="button"
                        role="menuitem"
                        whileHover={reducedMotion ? undefined : { scale: 1.01 }}
                        whileTap={reducedMotion ? undefined : { scale: 0.985 }}
                        onClick={() => setView('internal')}
                        className="group flex w-full items-center gap-3 rounded-2xl border border-[var(--status-pending-border)]/75 bg-[var(--bg-card)]/95 px-3 py-2.5 text-left transition-colors hover:border-[var(--status-pending)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--status-pending)]/40"
                      >
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--status-pending-bg)] text-[var(--status-pending)] transition-transform group-hover:scale-105">
                          <Building2 className="h-[19px] w-[19px] stroke-[1.8]" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center gap-1.5">
                            <span className="truncate text-[13px] font-semibold text-[var(--text-primary)]">
                              Internal Department Work OD
                            </span>
                            <span className="shrink-0 rounded-full bg-[var(--status-pending-bg)] px-1.5 py-0.5 text-[9.5px] font-semibold text-[var(--status-pending)]">
                              No proof
                            </span>
                          </span>
                          <span className="block truncate text-[11px] text-[var(--text-secondary)]">
                            Lab setup, dept events, tech &amp; faculty tasks
                          </span>
                        </span>
                        <ChevronRight className="h-4 w-4 shrink-0 text-[var(--status-pending)] transition-transform group-hover:translate-x-0.5" />
                      </motion.button>

                      {/* 3. Sports OD */}
                      <motion.button
                        type="button"
                        role="menuitem"
                        whileHover={reducedMotion ? undefined : { scale: 1.01 }}
                        whileTap={reducedMotion ? undefined : { scale: 0.985 }}
                        onClick={() => setView('sports')}
                        className="group flex w-full items-center gap-3 rounded-2xl border border-[var(--status-approved-border)]/75 bg-[var(--bg-card)]/95 px-3 py-2.5 text-left transition-colors hover:border-[var(--status-approved)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--status-approved)]/40"
                      >
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--status-approved-bg)] text-[var(--status-approved)] transition-transform group-hover:scale-105">
                          <Trophy className="h-[19px] w-[19px] stroke-[1.8]" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center gap-1.5">
                            <span className="truncate text-[13px] font-semibold text-[var(--text-primary)]">
                              Sports OD
                            </span>
                            <span className="shrink-0 rounded-full bg-[var(--status-approved-bg)] px-1.5 py-0.5 text-[9.5px] font-semibold text-[var(--status-approved)]">
                              Practice &amp; Meets
                            </span>
                          </span>
                          <span className="block truncate text-[11px] text-[var(--text-secondary)]">
                            Practice sessions, trials &amp; tournaments
                          </span>
                        </span>
                        <ChevronRight className="h-4 w-4 shrink-0 text-[var(--status-approved)] transition-transform group-hover:translate-x-0.5" />
                      </motion.button>
                    </div>
                  </motion.div>
                )}

                {view === 'event' && (
                  <motion.div
                    key="view-event"
                    initial={reducedMotion ? { opacity: 0 } : { opacity: 0, x: 12, filter: 'blur(4px)' }}
                    animate={{ opacity: 1, x: 0, filter: 'blur(0px)' }}
                    exit={reducedMotion ? { opacity: 0 } : { opacity: 0, x: -12, filter: 'blur(4px)' }}
                    transition={{ duration: 0.16 }}
                    className="space-y-2.5"
                  >
                    <div className="flex items-center justify-between px-0.5">
                      <button
                        type="button"
                        onClick={() => setView('root')}
                        className="inline-flex min-h-[34px] items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)] hover:bg-black/[0.05] hover:text-[var(--text-primary)] dark:hover:bg-white/[0.08] cursor-pointer"
                      >
                        <ArrowLeft className="h-3.5 w-3.5" />
                        <span>Back</span>
                      </button>
                      <span className="text-xs font-semibold text-[var(--text-primary)]">
                        Select Event Type
                      </span>
                    </div>

                    <div className="grid grid-cols-2 min-[360px]:grid-cols-4 gap-1.5">
                      {EVENT_ITEMS.map((item, idx) => {
                        const Icon = item.icon;
                        return (
                          <motion.button
                            key={item.id}
                            type="button"
                            role="menuitem"
                            initial={
                              reducedMotion
                                ? { opacity: 0 }
                                : { opacity: 0, scale: 0.85, y: 5 }
                            }
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            transition={{
                              ...SPRING_LIQUID,
                              delay: reducedMotion ? 0 : idx * 0.014,
                            }}
                            whileHover={reducedMotion ? undefined : { scale: 1.05, y: -1 }}
                            whileTap={reducedMotion ? undefined : { scale: 0.92 }}
                            onClick={() => onSelectCategory?.(item.category)}
                            className="group flex flex-col items-center justify-center gap-1.5 rounded-2xl border border-transparent bg-[var(--bg-card)]/70 px-1 py-2.5 text-center transition-colors hover:border-[var(--border-hairline)] hover:bg-[var(--bg-card)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--text-primary)]/30"
                          >
                            <span className="flex h-9 w-9 items-center justify-center rounded-xl text-[var(--text-primary)] transition-transform group-hover:scale-110">
                              <Icon className="h-[19px] w-[19px] stroke-[1.8]" />
                            </span>
                            <span className="w-full truncate text-[10.5px] font-medium text-[var(--text-primary)]">
                              {item.label}
                            </span>
                          </motion.button>
                        );
                      })}
                    </div>
                  </motion.div>
                )}

                {view === 'internal' && (
                  <motion.div
                    key="view-internal"
                    initial={reducedMotion ? { opacity: 0 } : { opacity: 0, x: 12, filter: 'blur(4px)' }}
                    animate={{ opacity: 1, x: 0, filter: 'blur(0px)' }}
                    exit={reducedMotion ? { opacity: 0 } : { opacity: 0, x: -12, filter: 'blur(4px)' }}
                    transition={{ duration: 0.16 }}
                    className="space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2 px-0.5">
                      <button
                        type="button"
                        onClick={() => setView('root')}
                        className="inline-flex min-h-[34px] items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)] hover:bg-black/[0.05] hover:text-[var(--text-primary)] dark:hover:bg-white/[0.08] cursor-pointer"
                      >
                        <ArrowLeft className="h-3.5 w-3.5" />
                        <span>Back</span>
                      </button>
                      <span className="inline-flex items-center rounded-full bg-[var(--status-pending-bg)] px-2 py-0.5 text-[10px] font-semibold text-[var(--status-pending)]">
                        No proof required
                      </span>
                    </div>

                    <div className="grid grid-cols-1 min-[350px]:grid-cols-2 gap-1.5">
                      {INTERNAL_WORK_OPTIONS.map((item, idx) => {
                        const Icon = item.icon;
                        return (
                          <motion.button
                            key={item.type}
                            type="button"
                            role="menuitem"
                            initial={
                              reducedMotion
                                ? { opacity: 0 }
                                : { opacity: 0, scale: 0.92, y: 4 }
                            }
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            transition={{
                              ...SPRING_LIQUID,
                              delay: reducedMotion ? 0 : idx * 0.012,
                            }}
                            whileHover={reducedMotion ? undefined : { scale: 1.02 }}
                            whileTap={reducedMotion ? undefined : { scale: 0.97 }}
                            onClick={() => onSelectInternalWork?.(item.type)}
                            className="group flex items-center gap-2 rounded-2xl border border-[var(--border-hairline)]/80 bg-[var(--bg-card)]/90 px-2.5 py-2 text-left transition-colors hover:border-[var(--status-pending)] hover:bg-[var(--bg-card)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--status-pending)]/40"
                          >
                            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--status-pending-bg)] text-[var(--status-pending)]">
                              <Icon className="h-3.5 w-3.5 stroke-[1.9]" />
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-[11px] font-semibold text-[var(--text-primary)]">
                                {item.type}
                              </span>
                            </span>
                          </motion.button>
                        );
                      })}
                    </div>

                    <button
                      type="button"
                      onClick={() => onSelectInternalWork?.('Other Department Work')}
                      className="flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-card)]/85 py-2 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      <span>Skip &amp; open form directly</span>
                      <ArrowRight className="h-3 w-3" />
                    </button>
                  </motion.div>
                )}

                {view === 'sports' && (
                  <motion.div
                    key="view-sports"
                    initial={reducedMotion ? { opacity: 0 } : { opacity: 0, x: 12, filter: 'blur(4px)' }}
                    animate={{ opacity: 1, x: 0, filter: 'blur(0px)' }}
                    exit={reducedMotion ? { opacity: 0 } : { opacity: 0, x: -12, filter: 'blur(4px)' }}
                    transition={{ duration: 0.16 }}
                    className="space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2 px-0.5">
                      <button
                        type="button"
                        onClick={() => setView('root')}
                        className="inline-flex min-h-[34px] items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)] hover:bg-black/[0.05] hover:text-[var(--text-primary)] dark:hover:bg-white/[0.08] cursor-pointer"
                      >
                        <ArrowLeft className="h-3.5 w-3.5" />
                        <span>Back</span>
                      </button>
                      <span className="inline-flex items-center gap-1 rounded-full bg-[var(--status-approved-bg)] px-2 py-0.5 text-[10px] font-semibold text-[var(--status-approved)]">
                        <Trophy className="h-3 w-3" />
                        <span>Select Sports Activity</span>
                      </span>
                    </div>

                    <div className="grid grid-cols-1 min-[350px]:grid-cols-2 gap-1.5">
                      {SPORTS_ACTIVITY_OPTIONS.map((item, idx) => {
                        const Icon = item.icon;
                        return (
                          <motion.button
                            key={item.type}
                            type="button"
                            role="menuitem"
                            initial={
                              reducedMotion
                                ? { opacity: 0 }
                                : { opacity: 0, scale: 0.92, y: 4 }
                            }
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            transition={{
                              ...SPRING_LIQUID,
                              delay: reducedMotion ? 0 : idx * 0.012,
                            }}
                            whileHover={reducedMotion ? undefined : { scale: 1.02 }}
                            whileTap={reducedMotion ? undefined : { scale: 0.97 }}
                            onClick={() => onSelectSportsActivity?.(item.type)}
                            className="group flex items-center gap-2 rounded-2xl border border-[var(--border-hairline)]/80 bg-[var(--bg-card)]/90 px-2.5 py-2 text-left transition-colors hover:border-[var(--status-approved)] hover:bg-[var(--bg-card)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--status-approved)]/40"
                          >
                            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--status-approved-bg)] text-[var(--status-approved)]">
                              <Icon className="h-3.5 w-3.5 stroke-[1.9]" />
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-[11px] font-semibold text-[var(--text-primary)]">
                                {item.type}
                              </span>
                            </span>
                          </motion.button>
                        );
                      })}
                    </div>

                    <button
                      type="button"
                      onClick={() => onSelectSportsActivity?.('Sports Practice')}
                      className="flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-card)]/85 py-2 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      <span>Quick start Sports OD</span>
                      <ArrowRight className="h-3 w-3" />
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          </div>
        </>
      )}
    </AnimatePresence>
  );
}

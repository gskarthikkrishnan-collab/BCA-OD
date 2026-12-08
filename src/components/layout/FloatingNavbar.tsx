import { useEffect, useRef, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';
import type { LucideIcon } from 'lucide-react';
import { SPRING_LIQUID, SPRING_SNAPPY } from '@/lib/motion';
import { useReducedMotionPreference } from '@/hooks/useReducedMotionPreference';
import { cn } from '@/lib/utils';

export interface FloatingNavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  badgeCount?: number;
  end?: boolean;
}

interface FloatingNavbarProps {
  items: FloatingNavItem[];
  dimmed?: boolean;
  className?: string;
}

export function FloatingNavbar({ items, dimmed = false, className }: FloatingNavbarProps) {
  const location = useLocation();
  const reducedMotion = useReducedMotionPreference();
  const prevPathRef = useRef(location.pathname);
  const [pulseKey, setPulseKey] = useState(0);

  useEffect(() => {
    if (prevPathRef.current !== location.pathname) {
      prevPathRef.current = location.pathname;
      setPulseKey((k) => k + 1);
    }
  }, [location.pathname]);

  return (
    <motion.nav
      aria-label="Primary navigation"
      animate={
        dimmed
          ? {
              scale: 0.96,
              opacity: 0.62,
              filter: reducedMotion ? 'none' : 'blur(2.5px)',
            }
          : {
              scale: 1,
              opacity: 1,
              filter: 'blur(0px)',
            }
      }
      transition={SPRING_LIQUID}
      className={cn(
        'liquid-glass-bar inline-flex max-w-full items-center gap-0.5 sm:gap-1 rounded-full p-1.5',
        className,
      )}
    >
      {items.map((item) => {
        const Icon = item.icon;
        const isActive = item.end
          ? location.pathname === item.to
          : location.pathname === item.to || location.pathname.startsWith(`${item.to}/`);

        return (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            aria-label={item.label}
            className="relative flex h-10 items-center justify-center rounded-full px-2.5 sm:px-3.5 text-xs font-medium outline-none focus-visible:ring-2 focus-visible:ring-[var(--text-primary)]/30"
          >
            {isActive && (
              <motion.span
                layoutId="floating-nav-active-pill"
                transition={SPRING_LIQUID}
                className="liquid-glass-lens absolute inset-0 overflow-hidden rounded-full"
              >
                {/* Specular liquid glint sweep across lens on route switch */}
                {!reducedMotion && (
                  <motion.span
                    key={pulseKey}
                    initial={{ x: '-110%', opacity: 0.75 }}
                    animate={{ x: '130%', opacity: 0 }}
                    transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-0 w-2/3 bg-gradient-to-r from-transparent via-white/35 to-transparent"
                  />
                )}
              </motion.span>
            )}

            <motion.span
              whileHover={reducedMotion ? undefined : { scale: 1.07 }}
              whileTap={reducedMotion ? undefined : { scale: 0.91 }}
              animate={isActive && !reducedMotion ? { scale: [1, 1.08, 1] } : { scale: 1 }}
              transition={SPRING_LIQUID}
              className={cn(
                'relative z-10 flex items-center gap-1.5 sm:gap-2 transition-colors duration-200',
                isActive ? 'text-[var(--text-primary)]' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
              )}
            >
              <span className="relative inline-flex shrink-0">
                <Icon className="h-[18px] w-[18px] stroke-[1.9]" />
                {typeof item.badgeCount === 'number' && item.badgeCount > 0 && (
                  <span
                    aria-label={`${item.badgeCount} unread`}
                    className="absolute -right-1 -top-1 flex h-2.5 w-2.5 items-center justify-center rounded-full bg-amber-500 ring-2 ring-[var(--bg-card)]"
                  />
                )}
              </span>

              <AnimatePresence initial={false}>
                {isActive && (
                  <motion.span
                    initial={{ opacity: 0, width: 0, filter: reducedMotion ? 'none' : 'blur(4px)' }}
                    animate={{ opacity: 1, width: 'auto', filter: 'blur(0px)' }}
                    exit={{ opacity: 0, width: 0, filter: reducedMotion ? 'none' : 'blur(4px)' }}
                    transition={SPRING_SNAPPY}
                    className="max-w-[78px] truncate overflow-hidden whitespace-nowrap font-medium sm:max-w-none"
                  >
                    {item.label}
                  </motion.span>
                )}
              </AnimatePresence>
            </motion.span>
          </NavLink>
        );
      })}
    </motion.nav>
  );
}

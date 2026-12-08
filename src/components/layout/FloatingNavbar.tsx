import { useEffect, useRef, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { motion } from 'motion/react';
import type { LucideIcon } from 'lucide-react';
import { SPRING_LIQUID } from '@/lib/motion';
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
  compactMobile?: boolean;
  className?: string;
}

export function FloatingNavbar({
  items,
  dimmed = false,
  compactMobile = true,
  className,
}: FloatingNavbarProps) {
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
              scale: 0.9,
              opacity: 0,
              filter: reducedMotion ? 'none' : 'blur(10px)',
            }
          : {
              scale: 1,
              opacity: 1,
              filter: 'blur(0px)',
            }
      }
      transition={SPRING_LIQUID}
      className={cn(
        'liquid-glass-bar inline-flex w-full md:w-auto max-w-full items-center gap-0.5 sm:gap-1 rounded-full p-1.5',
        dimmed && 'pointer-events-none',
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
            title={item.label}
            className={cn(
              'relative flex items-center justify-center rounded-full font-medium outline-none focus-visible:ring-2 focus-visible:ring-[var(--text-primary)]/30',
              compactMobile
                ? 'h-11 min-w-[46px] flex-1 px-1.5 text-[10px] sm:min-w-[52px] md:h-10 md:flex-none md:min-w-0 md:px-3.5 md:text-xs'
                : 'h-10 px-3.5 text-xs',
            )}
          >
            {isActive && (
              <motion.span
                layoutId="floating-nav-active-pill"
                transition={SPRING_LIQUID}
                className="liquid-glass-lens absolute inset-0 overflow-hidden rounded-full"
              >
                {!reducedMotion && (
                  <motion.span
                    key={pulseKey}
                    initial={{ x: '-110%', opacity: 0.8 }}
                    animate={{ x: '130%', opacity: 0 }}
                    transition={{ duration: 0.52, ease: [0.22, 1, 0.36, 1] }}
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-0 w-2/3 bg-gradient-to-r from-transparent via-white/40 to-transparent"
                  />
                )}
              </motion.span>
            )}

            <motion.span
              whileHover={reducedMotion ? undefined : { scale: 1.07 }}
              whileTap={reducedMotion ? undefined : { scale: 0.9 }}
              animate={isActive && !reducedMotion ? { scale: [1, 1.1, 1] } : { scale: 1 }}
              transition={SPRING_LIQUID}
              className={cn(
                'relative z-10 flex items-center transition-colors duration-200',
                compactMobile ? 'flex-col gap-0.5 md:flex-row md:gap-2' : 'gap-2',
                isActive
                  ? 'text-[var(--text-primary)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
              )}
            >
              <span className="relative inline-flex shrink-0">
                <Icon
                  className={cn(
                    'transition-all',
                    compactMobile ? 'h-[17px] w-[17px] md:h-[19px] md:w-[19px]' : 'h-[19px] w-[19px]',
                    isActive ? 'stroke-[2.2]' : 'stroke-[1.75]',
                  )}
                />
                {typeof item.badgeCount === 'number' && item.badgeCount > 0 && (
                  <span
                    aria-label={`${item.badgeCount} unread`}
                    className="absolute -right-0.5 -top-0.5 flex h-2.5 w-2.5 items-center justify-center rounded-full bg-[var(--status-pending)] ring-2 ring-[var(--bg-card)]"
                  />
                )}
              </span>

              <span
                className={cn(
                  'whitespace-nowrap leading-none font-medium',
                  compactMobile ? 'text-[10px] md:text-xs md:leading-normal' : 'inline',
                )}
              >
                {item.label}
              </span>
            </motion.span>
          </NavLink>
        );
      })}
    </motion.nav>
  );
}

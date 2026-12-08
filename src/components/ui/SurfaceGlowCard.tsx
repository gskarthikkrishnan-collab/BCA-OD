import type { ReactNode } from 'react';
import { motion } from 'motion/react';
import { SPRING_GENTLE } from '@/lib/motion';
import { cn } from '@/lib/utils';

export type GlowTone = 'neutral' | 'processing' | 'approved' | 'pending' | 'rejected';

interface SurfaceGlowCardProps {
  children: ReactNode;
  tone?: GlowTone;
  className?: string;
  interactive?: boolean;
  onClick?: () => void;
  layoutId?: string;
}

const TONE_BORDERS: Record<GlowTone, string> = {
  neutral: 'border-[var(--border-hairline)]',
  processing: 'border-[var(--border-strong)]',
  approved: 'border-[var(--status-approved-border)]',
  pending: 'border-[var(--status-pending-border)]',
  rejected: 'border-[var(--status-rejected-border)]',
};

const TONE_AURA: Record<GlowTone, string | null> = {
  neutral: null,
  processing: null,
  approved: 'radial-gradient(ellipse 85% 55% at 50% 0%, rgba(34, 197, 94, 0.16), transparent 72%)',
  pending: 'radial-gradient(ellipse 85% 55% at 50% 0%, rgba(245, 158, 11, 0.13), transparent 72%)',
  rejected: 'radial-gradient(ellipse 85% 55% at 50% 0%, rgba(239, 68, 68, 0.13), transparent 72%)',
};

export function SurfaceGlowCard({
  children,
  tone = 'neutral',
  className,
  interactive = false,
  onClick,
  layoutId,
}: SurfaceGlowCardProps) {
  const aura = TONE_AURA[tone];

  return (
    <motion.div
      layoutId={layoutId}
      onClick={onClick}
      whileHover={interactive ? { y: -2 } : undefined}
      whileTap={interactive ? { scale: 0.992 } : undefined}
      transition={SPRING_GENTLE}
      className={cn(
        'relative overflow-hidden rounded-[22px] border bg-[var(--bg-card)] shadow-[var(--shadow-card)] transition-colors duration-300 [&>*:not([data-glow-layer])]:relative [&>*:not([data-glow-layer])]:z-10',
        TONE_BORDERS[tone],
        interactive && 'cursor-pointer hover:border-[var(--border-strong)]',
        className,
      )}
    >
      {/* Absolute background glow & shimmer container placed out-of-flow so space-y/flex/grid on className work cleanly */}
      <div
        data-glow-layer
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-0 !m-0 overflow-hidden"
      >
        {aura && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.45 }}
            className="absolute inset-x-0 top-0 h-32"
            style={{ background: aura }}
          />
        )}

        {tone === 'processing' && (
          <div className="animate-shimmer-sweep h-full w-1/2 bg-gradient-to-r from-transparent via-white/[0.06] to-transparent dark:via-white/[0.07]" />
        )}

        {tone === 'approved' && (
          <div className="animate-aura-sweep h-full w-full bg-gradient-to-t from-transparent via-emerald-400/10 to-transparent" />
        )}
      </div>

      {children}
    </motion.div>
  );
}

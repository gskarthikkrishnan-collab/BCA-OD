import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { motion } from 'motion/react';
import { SPRING_GENTLE } from '@/lib/motion';
import { useReducedMotionPreference } from '@/hooks/useReducedMotionPreference';
import { cn } from '@/lib/utils';

export type GlowTone = 'neutral' | 'processing' | 'approved' | 'pending' | 'rejected';

interface SurfaceGlowCardProps {
  children: ReactNode;
  tone?: GlowTone;
  animateSweep?: boolean;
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
  processing:
    'radial-gradient(ellipse 92% 55% at 50% -4%, rgba(96, 165, 250, 0.18), transparent 74%)',
  approved:
    'radial-gradient(ellipse 95% 66% at 50% -6%, rgba(34, 197, 94, 0.34), rgba(16, 185, 129, 0.12) 48%, transparent 78%)',
  pending:
    'radial-gradient(ellipse 95% 66% at 50% -6%, rgba(59, 130, 246, 0.30), rgba(37, 99, 235, 0.11) 48%, transparent 78%)',
  rejected:
    'radial-gradient(ellipse 95% 66% at 50% -6%, rgba(239, 68, 68, 0.30), rgba(220, 38, 38, 0.11) 48%, transparent 78%)',
};

const TONE_TOP_EDGE: Record<GlowTone, string | null> = {
  neutral: null,
  processing: 'linear-gradient(90deg, transparent, rgba(147, 197, 253, 0.55), transparent)',
  approved:
    'linear-gradient(90deg, rgba(134, 239, 172, 0.72), rgba(74, 222, 128, 0.98) 50%, rgba(16, 185, 129, 0.78))',
  pending:
    'linear-gradient(90deg, rgba(147, 197, 253, 0.70), rgba(59, 130, 246, 0.98) 50%, rgba(14, 165, 233, 0.74))',
  rejected:
    'linear-gradient(90deg, rgba(252, 165, 165, 0.70), rgba(248, 113, 113, 0.98) 50%, rgba(220, 38, 38, 0.78))',
};

const PROCESSING_SPARKLES = [
  { left: '16%', top: '28%', delay: 0, size: 3 },
  { left: '38%', top: '18%', delay: 0.18, size: 2.5 },
  { left: '64%', top: '26%', delay: 0.08, size: 3 },
  { left: '82%', top: '20%', delay: 0.26, size: 2.5 },
  { left: '28%', top: '44%', delay: 0.32, size: 2 },
  { left: '72%', top: '42%', delay: 0.14, size: 2.5 },
];

// Deterministic multi-sized stardust flecks inside the upward sweep wave
const SWEEP_STARDUST = [
  { left: '8%', top: '48%', size: 2, color: '#A7F3D0', delay: 0.05 },
  { left: '14%', top: '62%', size: 1.5, color: '#FFFFFF', delay: 0.2 },
  { left: '19%', top: '38%', size: 2.5, color: '#86EFAC', delay: 0.12 },
  { left: '24%', top: '54%', size: 2, color: '#D1FAE5', delay: 0.35 },
  { left: '30%', top: '34%', size: 1.5, color: '#FFFFFF', delay: 0.18 },
  { left: '35%', top: '66%', size: 2.5, color: '#6EE7B7', delay: 0.4 },
  { left: '41%', top: '44%', size: 2, color: '#FFFFFF', delay: 0.08 },
  { left: '46%', top: '58%', size: 3, color: '#A7F3D0', delay: 0.26 },
  { left: '52%', top: '36%', size: 2, color: '#86EFAC', delay: 0.15 },
  { left: '57%', top: '50%', size: 1.5, color: '#FFFFFF', delay: 0.44 },
  { left: '62%', top: '64%', size: 2.5, color: '#6EE7B7', delay: 0.22 },
  { left: '68%', top: '40%', size: 2, color: '#FFFFFF', delay: 0.1 },
  { left: '73%', top: '55%', size: 2.5, color: '#86EFAC', delay: 0.32 },
  { left: '79%', top: '35%', size: 2, color: '#A7F3D0', delay: 0.28 },
  { left: '84%', top: '60%', size: 1.5, color: '#FFFFFF', delay: 0.14 },
  { left: '89%', top: '45%', size: 2.5, color: '#D1FAE5', delay: 0.38 },
  { left: '93%', top: '52%', size: 2, color: '#A7F3D0', delay: 0.2 },
  { left: '21%', top: '70%', size: 2, color: '#FFFFFF', delay: 0.3 },
  { left: '49%', top: '29%', size: 2, color: '#FFFFFF', delay: 0.24 },
  { left: '76%', top: '68%', size: 2, color: '#86EFAC', delay: 0.16 },
];

// Lingering top-crown glitter sparkles seen right after the wave hits top border
const CROWN_STARDUST = [
  { left: '12%', top: '12%', size: 2.5, delay: 0.45 },
  { left: '22%', top: '24%', size: 2, delay: 0.58 },
  { left: '34%', top: '15%', size: 1.5, delay: 0.52 },
  { left: '44%', top: '28%', size: 2.5, delay: 0.65 },
  { left: '58%', top: '14%', size: 2, delay: 0.48 },
  { left: '69%', top: '22%', size: 2.5, delay: 0.6 },
  { left: '80%', top: '13%', size: 2, delay: 0.55 },
  { left: '88%', top: '26%', size: 1.5, delay: 0.7 },
  { left: '28%', top: '34%', size: 2, delay: 0.72 },
  { left: '63%', top: '32%', size: 2, delay: 0.68 },
];

const RIM_GRADIENT_BY_TONE: Partial<Record<GlowTone, string>> = {
  pending:
    'linear-gradient(120deg, rgba(191, 219, 254, 0.88) 0%, rgba(96, 165, 250, 0.98) 42%, rgba(37, 99, 235, 0.86) 72%, rgba(56, 189, 248, 0.24) 100%)',
  approved:
    'linear-gradient(120deg, rgba(167, 243, 208, 0.90) 0%, rgba(74, 222, 128, 0.98) 42%, rgba(16, 185, 129, 0.88) 72%, rgba(74, 222, 128, 0.25) 100%)',
  rejected:
    'linear-gradient(120deg, rgba(254, 202, 202, 0.88) 0%, rgba(248, 113, 113, 0.98) 42%, rgba(239, 68, 68, 0.86) 72%, rgba(220, 38, 38, 0.24) 100%)',
};

function rimBorderMaskStyle(gradient: string): CSSProperties {
  return {
    padding: '1.5px',
    maskImage: 'linear-gradient(#fff 0 0), linear-gradient(#fff 0 0)',
    maskOrigin: 'content-box, border-box',
    maskClip: 'content-box, border-box',
    maskComposite: 'exclude',
    WebkitMaskImage: 'linear-gradient(#fff 0 0), linear-gradient(#fff 0 0)',
    WebkitMaskOrigin: 'content-box, border-box',
    WebkitMaskClip: 'content-box, border-box',
    WebkitMaskComposite: 'xor',
    background: gradient,
  };
}

const VERTICALLY_FADED_MASK: CSSProperties = {
  maskImage: 'linear-gradient(to bottom, black 0%, black 38%, transparent 80%)',
  WebkitMaskImage: 'linear-gradient(to bottom, black 0%, black 38%, transparent 80%)',
};

const FEATHERED_WAVE_MASK: CSSProperties = {
  maskImage: 'linear-gradient(to bottom, transparent 0%, black 26%, black 74%, transparent 100%)',
  WebkitMaskImage:
    'linear-gradient(to bottom, transparent 0%, black 26%, black 74%, transparent 100%)',
};

export function SurfaceGlowCard({
  children,
  tone = 'neutral',
  animateSweep = false,
  className,
  interactive = false,
  onClick,
  layoutId,
}: SurfaceGlowCardProps) {
  const reducedMotion = useReducedMotionPreference();
  const aura = TONE_AURA[tone];
  const topEdge = TONE_TOP_EDGE[tone];
  const rimGradient = RIM_GRADIENT_BY_TONE[tone];

  const prevToneRef = useRef<GlowTone>(tone);
  const [sweepRunId, setSweepRunId] = useState(() =>
    animateSweep && tone === 'approved' ? 1 : 0,
  );

  useEffect(() => {
    if (tone === 'approved' && prevToneRef.current !== 'approved') {
      setSweepRunId((id) => id + 1);
    }
    prevToneRef.current = tone;
  }, [tone]);

  return (
    <motion.div
      layoutId={layoutId}
      onClick={onClick}
      whileHover={interactive && !reducedMotion ? { y: -2 } : undefined}
      whileTap={interactive && !reducedMotion ? { scale: 0.99 } : undefined}
      transition={SPRING_GENTLE}
      className={cn(
        'relative overflow-hidden rounded-[26px] border bg-[var(--bg-card)] shadow-[var(--shadow-card)] transition-colors duration-300 [&>*:not([data-glow-layer]):not([data-sweep-layer])]:relative [&>*:not([data-glow-layer]):not([data-sweep-layer])]:z-10',
        TONE_BORDERS[tone],
        interactive && 'cursor-pointer hover:border-[var(--border-strong)]',
        className,
      )}
    >
      {/* Background ambient glow & luminous golden-emerald top-border halo (z-0) */}
      <div
        data-glow-layer
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-0 !m-0 overflow-hidden rounded-[inherit]"
      >
        {aura && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.5 }}
            className="absolute inset-x-0 top-0 h-44"
            style={{ background: aura }}
          />
        )}

        {rimGradient && (
          <>
            {/* Masked colored rounded top perimeter rim glow (blue=pending, green=approved, red=rejected) */}
            <div
              className={cn(
                'pointer-events-none absolute inset-0 rounded-[inherit]',
                tone === 'approved' && sweepRunId > 0 && !reducedMotion
                  ? 'animate-rim-halo'
                  : 'opacity-70',
              )}
              style={VERTICALLY_FADED_MASK}
            >
              <div
                className="absolute inset-0 rounded-[inherit]"
                style={rimBorderMaskStyle(rimGradient)}
              />
              <div
                className="absolute -inset-0.5 rounded-[inherit] opacity-55 blur-[7px]"
                style={rimBorderMaskStyle(rimGradient)}
              />
            </div>

            {/* Emerald shoulder highlight seen as wave completes */}
            {tone === 'approved' && sweepRunId > 0 && !reducedMotion && (
              <motion.div
                key={`emerald-flare-${sweepRunId}`}
                initial={{ opacity: 0 }}
                animate={{ opacity: [0, 0.85, 0.22, 0] }}
                transition={{ duration: 1.6, times: [0, 0.42, 0.72, 1], ease: 'easeOut' }}
                className="absolute -top-6 -left-6 h-40 w-44 rounded-full"
                style={{
                  background:
                    'radial-gradient(circle, rgba(134, 239, 172, 0.28) 0%, rgba(74, 222, 128, 0.16) 45%, transparent 72%)',
                }}
              />
            )}
          </>
        )}

        {topEdge && !rimGradient && (
          <motion.div
            initial={{ opacity: 0, scaleX: 0.5 }}
            animate={{ opacity: 1, scaleX: 1 }}
            transition={{ duration: 0.4 }}
            className="absolute inset-x-4 top-0 h-[1.5px]"
            style={{ background: topEdge }}
          />
        )}

        {tone === 'processing' && !reducedMotion && (
          <>
            <div className="animate-shimmer-sweep h-full w-2/3 bg-gradient-to-r from-transparent via-white/[0.08] to-transparent dark:via-white/[0.09]" />
            {PROCESSING_SPARKLES.map((sp, i) => (
              <motion.span
                key={i}
                initial={{ opacity: 0, scale: 0.4 }}
                animate={{ opacity: [0, 0.85, 0], scale: [0.4, 1.15, 0.4] }}
                transition={{
                  duration: 1.3,
                  repeat: Infinity,
                  delay: sp.delay,
                  ease: 'easeInOut',
                }}
                style={{ left: sp.left, top: sp.top, width: sp.size, height: sp.size }}
                className="absolute rounded-full bg-white/80 shadow-[0_0_6px_rgba(255,255,255,0.85)]"
              />
            ))}
          </>
        )}

        {/* Lingering twinkling crown stars after approval sweep reaches top (00:02, 00:07) */}
        {tone === 'approved' && sweepRunId > 0 && !reducedMotion && (
          <div key={`crown-${sweepRunId}`} className="absolute inset-x-0 top-0 h-44">
            {CROWN_STARDUST.map((star, idx) => (
              <motion.span
                key={idx}
                initial={{ opacity: 0, scale: 0.4 }}
                animate={{ opacity: [0, 0.95, 0.55, 0], scale: [0.4, 1.3, 0.95, 0.4] }}
                transition={{ duration: 1.35, delay: star.delay, ease: 'easeInOut' }}
                style={{
                  left: star.left,
                  top: star.top,
                  width: star.size,
                  height: star.size,
                }}
                className="submission-sparkle-dot absolute rounded-full"
              />
            ))}
          </div>
        )}
      </div>

      {children}

      {/* Foreground upward refractive blur + aurora shimmer + stardust curtain (z-20, 00:06) */}
      {tone === 'approved' && sweepRunId > 0 && !reducedMotion && (
        <div
          key={`sweep-${sweepRunId}`}
          data-sweep-layer
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-20 !m-0 overflow-hidden rounded-[inherit]"
        >
          <div className="animate-aura-sweep relative h-full w-full will-change-transform">
            <div
              className="absolute inset-x-0 top-[14%] h-[72%] backdrop-blur-[7.5px]"
              style={FEATHERED_WAVE_MASK}
            >
              {/* Theme-aware emerald / iridescent aurora translucent wave */}
              <div className="submission-aurora-band absolute inset-0" />
              {/* Soft horizontal leading light sheen */}
              <div className="submission-leading-sheen absolute inset-x-0 top-[28%] h-[38%]" />
              {/* Crisp glinting stardust flecks carried upward inside the blurred wave */}
              {SWEEP_STARDUST.map((sp, i) => (
                <span
                  key={i}
                  style={{
                    left: sp.left,
                    top: sp.top,
                    width: sp.size,
                    height: sp.size,
                    animationDelay: `${sp.delay}s`,
                  }}
                  className="submission-sparkle-dot animate-glitter absolute rounded-full"
                />
              ))}
            </div>
          </div>
        </div>
      )}
    </motion.div>
  );
}

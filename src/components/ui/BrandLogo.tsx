import { cn } from '@/lib/utils';

interface BrandLogoProps {
  className?: string;
}

export function BrandLogo({ className }: BrandLogoProps) {
  return (
    <svg
      viewBox="0 0 100 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="Digital OD logo"
      className={cn('shrink-0 text-[var(--text-primary)]', className)}
    >
      {/* Top-right action burst rays */}
      <g stroke="currentColor" strokeWidth="4.6" strokeLinecap="round">
        <path d="M68 18L72 9" />
        <path d="M75 23L85 14" />
        <path d="M79 31L89 28" />
      </g>

      {/* Playfully tilted 3D OD document */}
      <g transform="rotate(-7 50 54)">
        {/* Solid 3D extruded left & bottom depth wall */}
        <path
          d="M36 27L26 35Q23 38 23 42V73Q23 81 31 81H59Q63 81 66 78L72 71Z"
          fill="currentColor"
          stroke="currentColor"
          strokeWidth="3.5"
          strokeLinejoin="round"
        />

        {/* Front document face with dog-ear corner */}
        <path
          d="M41 25H60L73 38V67Q73 74 66 74H41Q34 74 34 67V32Q34 25 41 25Z"
          fill="var(--bg-card)"
          stroke="currentColor"
          strokeWidth="4.5"
          strokeLinejoin="round"
        />

        {/* Folded top-right dog-ear flap */}
        <path
          d="M60 25V34Q60 38 64 38H73"
          fill="none"
          stroke="currentColor"
          strokeWidth="4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Chunky geometric "O" */}
        <rect
          x="41.2"
          y="42.2"
          width="9.8"
          height="12.2"
          rx="4.9"
          stroke="currentColor"
          strokeWidth="4"
        />

        {/* Chunky geometric "D" */}
        <path
          d="M55.8 42.2H59.5C64.2 42.2 66.2 44.8 66.2 48.3C66.2 51.8 64.2 54.4 59.5 54.4H55.8V42.2Z"
          stroke="currentColor"
          strokeWidth="3.9"
          strokeLinejoin="round"
        />

        {/* Two crisp document text lines below "OD" */}
        <g stroke="currentColor" strokeWidth="3.8" strokeLinecap="round">
          <path d="M41.5 61.5H65.5" />
          <path d="M41.5 67.5H57.5" />
        </g>
      </g>
    </svg>
  );
}

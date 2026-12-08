import { cn } from '@/lib/utils';

interface LoadingSkeletonProps {
  className?: string;
}

export function LoadingSkeleton({ className }: LoadingSkeletonProps) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        'animate-skeleton rounded-xl bg-[var(--bg-elevated)]',
        className,
      )}
    />
  );
}

export function RequestListSkeleton({ count = 3 }: { count?: number }) {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Loading OD requests">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="rounded-[22px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-5 space-y-3.5"
        >
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-2 flex-1">
              <LoadingSkeleton className="h-4 w-48" />
              <LoadingSkeleton className="h-3 w-32" />
            </div>
            <LoadingSkeleton className="h-6 w-24 rounded-full" />
          </div>
          <div className="rounded-xl bg-[var(--bg-inset)] p-3 grid grid-cols-2 gap-3">
            <LoadingSkeleton className="h-3.5 w-28" />
            <LoadingSkeleton className="h-3.5 w-24" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function DashboardSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading dashboard">
      <div className="flex items-center justify-between">
        <div className="space-y-2">
          <LoadingSkeleton className="h-7 w-52" />
          <LoadingSkeleton className="h-4 w-36" />
        </div>
        <LoadingSkeleton className="h-10 w-10 rounded-full" />
      </div>
      <div className="grid grid-cols-3 gap-3">
        <LoadingSkeleton className="h-20 rounded-[20px]" />
        <LoadingSkeleton className="h-20 rounded-[20px]" />
        <LoadingSkeleton className="h-20 rounded-[20px]" />
      </div>
      <RequestListSkeleton count={3} />
    </div>
  );
}

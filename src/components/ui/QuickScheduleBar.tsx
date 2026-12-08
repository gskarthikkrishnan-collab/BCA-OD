import { Calendar, Clock } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { DurationType } from '@/types/domain';

interface QuickScheduleBarProps {
  currentDate: string;
  currentDuration: DurationType;
  currentStartTime: string;
  currentEndTime: string;
  onSelectDate: (isoDate: string) => void;
  onSelectSession: (preset: {
    durationType: DurationType;
    startTime: string;
    endTime: string;
  }) => void;
}

function offsetIsoDate(daysFromToday: number): string {
  const date = new Date();
  date.setDate(date.getDate() + daysFromToday);
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function QuickScheduleBar({
  currentDate,
  currentDuration,
  currentStartTime,
  currentEndTime,
  onSelectDate,
  onSelectSession,
}: QuickScheduleBarProps) {
  const today = offsetIsoDate(0);
  const tomorrow = offsetIsoDate(1);

  const sessionPresets: {
    id: string;
    label: string;
    durationType: DurationType;
    startTime: string;
    endTime: string;
  }[] = [
    {
      id: 'full',
      label: 'Full Day · 9–5',
      durationType: 'full_day',
      startTime: '09:00',
      endTime: '17:00',
    },
    {
      id: 'morning',
      label: 'Morning · 9–1',
      durationType: 'half_day_morning',
      startTime: '09:00',
      endTime: '13:00',
    },
    {
      id: 'afternoon',
      label: 'Afternoon · 1–5',
      durationType: 'half_day_afternoon',
      startTime: '13:00',
      endTime: '17:00',
    },
  ];

  return (
    <div className="space-y-2 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-inset)] p-3 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--text-secondary)]">
          <Calendar className="h-3 w-3" />
          <span>Quick Fill Schedule</span>
        </span>
        <div className="flex flex-wrap gap-1.5">
          {[
            { label: 'Today', iso: today },
            { label: 'Tomorrow', iso: tomorrow },
          ].map((opt) => {
            const active = currentDate === opt.iso;
            return (
              <button
                key={opt.label}
                type="button"
                onClick={() => onSelectDate(opt.iso)}
                className={cn(
                  'rounded-full border px-3 py-1 text-[11px] font-medium transition-colors cursor-pointer',
                  active
                    ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[var(--accent-ink)]'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                )}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 min-[360px]:grid-cols-3 gap-1.5 pt-0.5 sm:flex sm:flex-wrap sm:items-center">
        <Clock className="hidden h-3 w-3 text-[var(--text-tertiary)] shrink-0 sm:block" />
        {sessionPresets.map((preset) => {
          const active =
            currentDuration === preset.durationType &&
            currentStartTime === preset.startTime &&
            currentEndTime === preset.endTime;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() =>
                onSelectSession({
                  durationType: preset.durationType,
                  startTime: preset.startTime,
                  endTime: preset.endTime,
                })
              }
              className={cn(
                'truncate rounded-full border px-2.5 py-1.5 sm:py-1 text-[11px] font-medium transition-colors cursor-pointer',
                active
                  ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[var(--accent-ink)]'
                  : 'border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
              )}
            >
              {preset.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

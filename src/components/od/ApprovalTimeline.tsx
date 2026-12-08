import { motion } from 'motion/react';
import { Check, Clock, X } from 'lucide-react';
import { formatDateTime } from '@/lib/utils';
import { SPRING_SNAPPY } from '@/lib/motion';
import { cn } from '@/lib/utils';
import type { OdRequest } from '@/types/domain';

interface ApprovalTimelineProps {
  request: OdRequest;
  compact?: boolean;
}

interface TimelineStep {
  key: string;
  label: string;
  state: 'done' | 'current' | 'pending' | 'rejected';
  timestamp?: string;
  actor?: string;
  note?: string;
}

export function ApprovalTimeline({ request, compact = false }: ApprovalTimelineProps) {
  const { status } = request;

  const facultyState: TimelineStep['state'] =
    status === 'draft'
      ? 'pending'
      : status === 'pending_faculty'
        ? 'current'
        : status === 'rejected_by_faculty'
          ? 'rejected'
          : 'done';

  const hodState: TimelineStep['state'] =
    status === 'rejected_by_faculty' || status === 'draft' || status === 'pending_faculty'
      ? 'pending'
      : status === 'pending_hod'
        ? 'current'
        : status === 'rejected_by_hod'
          ? 'rejected'
          : 'done';

  const finalState: TimelineStep['state'] =
    status === 'approved'
      ? 'done'
      : status === 'rejected_by_faculty' || status === 'rejected_by_hod'
        ? 'rejected'
        : 'pending';

  const steps: TimelineStep[] = [
    {
      key: 'submitted',
      label: 'Submitted',
      state: status === 'draft' ? 'current' : 'done',
      timestamp: request.submittedAt,
      actor: request.studentSnapshot.name,
    },
    {
      key: 'faculty',
      label: 'Faculty Review',
      state: facultyState,
      timestamp: request.facultyReviewedAt,
      actor: request.facultyApproverName ?? request.studentSnapshot.classAdvisorName,
      note: request.facultyComments,
    },
    {
      key: 'hod',
      label: 'HOD Review',
      state: hodState,
      timestamp: request.hodReviewedAt,
      actor: request.hodApproverName,
      note: request.hodComments,
    },
    {
      key: 'approved',
      label: status === 'rejected_by_faculty' || status === 'rejected_by_hod' ? 'Closed' : 'Approved',
      state: finalState,
      timestamp: request.approvedAt,
      actor: request.approvalRef ? `Ref ${request.approvalRef}` : undefined,
    },
  ];

  if (compact) {
    return (
      <div className="flex items-center gap-1.5" aria-label="Approval progress">
        {steps.map((step, idx) => (
          <div key={step.key} className="flex items-center gap-1.5 flex-1 last:flex-none">
            <div
              title={`${step.label}: ${step.state}`}
              className={cn(
                'flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[10px] transition-colors',
                step.state === 'done' &&
                  'border-emerald-500/40 bg-emerald-500 text-white',
                step.state === 'current' &&
                  'border-[var(--status-pending-border)] bg-[var(--status-pending-bg)] text-[var(--status-pending)]',
                step.state === 'rejected' &&
                  'border-[var(--status-rejected-border)] bg-[var(--status-rejected)] text-white',
                step.state === 'pending' &&
                  'border-[var(--border-hairline)] bg-[var(--bg-inset)] text-[var(--text-tertiary)]',
              )}
            >
              {step.state === 'done' ? (
                <Check className="h-3 w-3 stroke-[2.5]" />
              ) : step.state === 'rejected' ? (
                <X className="h-3 w-3 stroke-[2.5]" />
              ) : (
                <span className="h-1.5 w-1.5 rounded-full bg-current" />
              )}
            </div>
            {idx < steps.length - 1 && (
              <div
                className={cn(
                  'h-[1.5px] flex-1 rounded-full',
                  step.state === 'done' ? 'bg-emerald-500/50' : 'bg-[var(--border-hairline)]',
                )}
              />
            )}
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {steps.map((step, idx) => {
        const isLast = idx === steps.length - 1;
        return (
          <div key={step.key} className="relative flex gap-3.5">
            {!isLast && (
              <div
                aria-hidden="true"
                className={cn(
                  'absolute left-[13px] top-8 bottom-[-14px] w-[1.5px]',
                  step.state === 'done' ? 'bg-emerald-500/45' : 'bg-[var(--border-hairline)]',
                )}
              />
            )}

            <motion.div
              key={`${step.key}-${step.state}`}
              initial={{ scale: 0.85 }}
              animate={{ scale: 1 }}
              transition={SPRING_SNAPPY}
              className={cn(
                'relative z-10 mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border',
                step.state === 'done' && 'border-emerald-500 bg-emerald-500 text-white',
                step.state === 'current' &&
                  'border-[var(--status-pending-border)] bg-[var(--status-pending-bg)] text-[var(--status-pending)]',
                step.state === 'rejected' &&
                  'border-[var(--status-rejected)] bg-[var(--status-rejected)] text-white',
                step.state === 'pending' &&
                  'border-[var(--border-hairline)] bg-[var(--bg-inset)] text-[var(--text-tertiary)]',
              )}
            >
              {step.state === 'done' ? (
                <Check className="h-3.5 w-3.5 stroke-[2.5]" />
              ) : step.state === 'rejected' ? (
                <X className="h-3.5 w-3.5 stroke-[2.5]" />
              ) : (
                <Clock className="h-3.5 w-3.5" />
              )}
            </motion.div>

            <div className="flex-1 pb-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-medium text-[var(--text-primary)]">{step.label}</p>
                {step.timestamp && (
                  <span className="text-[11px] text-[var(--text-secondary)]">
                    {formatDateTime(step.timestamp)}
                  </span>
                )}
              </div>
              {step.actor && (
                <p className="text-xs text-[var(--text-secondary)]">{step.actor}</p>
              )}
              {step.note && (
                <p className="mt-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3 py-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                  “{step.note}”
                </p>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

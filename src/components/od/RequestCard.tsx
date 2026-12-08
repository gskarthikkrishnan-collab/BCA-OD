import { useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Calendar, ChevronDown, Download, MapPin, ArrowUpRight, FileText } from 'lucide-react';
import { SurfaceGlowCard, type GlowTone } from '@/components/ui/SurfaceGlowCard';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { ApprovalTimeline } from './ApprovalTimeline';
import { AnimatedButton } from '@/components/ui/AnimatedButton';
import {
  calculateOdDays,
  durationLabel,
  formatDateRange,
  formatDateShort,
} from '@/lib/utils';
import { SPRING_GENTLE } from '@/lib/motion';
import { cn } from '@/lib/utils';
import type { OdRequest } from '@/types/domain';

interface RequestCardProps {
  request: OdRequest;
  showStudent?: boolean;
  onTrack?: (request: OdRequest) => void;
  onDownload?: (request: OdRequest) => void;
  footerActions?: ReactNode;
  defaultExpanded?: boolean;
}

function toneForStatus(status: OdRequest['status']): GlowTone {
  if (status === 'approved') return 'approved';
  if (status === 'rejected_by_faculty' || status === 'rejected_by_hod') return 'rejected';
  if (status === 'pending_faculty' || status === 'pending_hod') return 'pending';
  return 'neutral';
}

export function RequestCard({
  request,
  showStudent = false,
  onTrack,
  onDownload,
  footerActions,
  defaultExpanded = false,
}: RequestCardProps) {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const days = calculateOdDays(request.odStartDate, request.odEndDate, request.durationType);
  const isRejected =
    request.status === 'rejected_by_faculty' || request.status === 'rejected_by_hod';

  return (
    <SurfaceGlowCard tone={toneForStatus(request.status)} className="p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-md bg-[var(--bg-elevated)] px-2 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]">
              {request.eventCategory}
            </span>
            {request.approvalRef && (
              <span className="font-mono text-[10px] text-[var(--text-secondary)]">
                {request.approvalRef}
              </span>
            )}
          </div>
          <h3 className="mt-1.5 truncate text-[15px] font-semibold tracking-tight text-[var(--text-primary)]">
            {request.eventName}
          </h3>
          <p className="mt-0.5 truncate text-xs text-[var(--text-secondary)]">
            {showStudent
              ? `${request.studentSnapshot.name} · ${request.studentSnapshot.registerNumber} · ${request.studentSnapshot.departmentCode} Y${request.studentSnapshot.year}-${request.studentSnapshot.section}`
              : `${request.organizer} · ${request.venue}`}
          </p>
        </div>

        <StatusBadge status={request.status} />
      </div>

      {/* Reference 2 inspired inset key-value details surface */}
      <div className="mt-3.5 rounded-2xl border border-[var(--border-hairline)]/80 bg-[var(--bg-inset)] p-3.5 text-xs">
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 sm:gap-2.5">
          <div className="flex items-center justify-between gap-2 sm:block">
            <span className="text-[var(--text-secondary)] shrink-0">OD Period</span>
            <p className="mt-0 flex items-center gap-1.5 text-right font-medium text-[var(--text-primary)] sm:mt-0.5 sm:text-left">
              <Calendar className="h-3.5 w-3.5 text-[var(--text-secondary)] hidden sm:inline" />
              {formatDateRange(request.odStartDate, request.odEndDate)}
            </p>
          </div>
          <div className="flex items-center justify-between gap-2 sm:block">
            <span className="text-[var(--text-secondary)] shrink-0">Duration</span>
            <p className="mt-0 text-right font-medium text-[var(--text-primary)] sm:mt-0.5 sm:text-left">
              {durationLabel(request.durationType)} ({days} {days === 1 ? 'day' : 'days'})
            </p>
          </div>
          <div className="flex items-center justify-between gap-2 sm:block">
            <span className="text-[var(--text-secondary)] shrink-0">Submitted</span>
            <p className="mt-0 text-right font-medium text-[var(--text-primary)] sm:mt-0.5 sm:text-left">
              {formatDateShort(request.submittedAt ?? request.createdAt)}
            </p>
          </div>
        </div>

        <div className="mt-3 pt-3 border-t border-[var(--border-hairline)]/70">
          <ApprovalTimeline request={request} compact />
        </div>
      </div>

      {isRejected && request.rejectionReason && (
        <div className="mt-3 rounded-xl border border-[var(--status-rejected-border)] bg-[var(--status-rejected-bg)] px-3.5 py-2.5 text-xs text-[var(--status-rejected)]">
          <span className="font-semibold">Reason: </span>
          {request.rejectionReason}
        </div>
      )}

      {/* Expandable extra context */}
      <AnimatePresence initial={false}>
        {expanded && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={SPRING_GENTLE}
            className="overflow-hidden"
          >
            <div className="mt-3 space-y-3 border-t border-[var(--border-hairline)] pt-3.5 text-xs">
              <div className="grid gap-2 sm:grid-cols-2">
                <div>
                  <span className="text-[var(--text-secondary)]">Organizer & Venue</span>
                  <p className="mt-0.5 flex items-center gap-1.5 font-medium text-[var(--text-primary)]">
                    <MapPin className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
                    {request.organizer}, {request.venue}
                  </p>
                </div>
                <div>
                  <span className="text-[var(--text-secondary)]">Event Schedule</span>
                  <p className="mt-0.5 font-medium text-[var(--text-primary)]">
                    {formatDateRange(request.eventStartDate, request.eventEndDate)} · {request.startTime}–{request.endTime}
                  </p>
                </div>
              </div>

              <div>
                <span className="text-[var(--text-secondary)]">Reason for OD</span>
                <p className="mt-0.5 leading-relaxed text-[var(--text-primary)]">{request.reason}</p>
              </div>

              {request.attachments.length > 0 && (
                <div>
                  <span className="text-[var(--text-secondary)]">Supporting Proofs</span>
                  <div className="mt-1.5 flex flex-wrap gap-2">
                    {request.attachments.map((att) =>
                      att.downloadUrl ? (
                        <a
                          key={att.id}
                          href={att.downloadUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors"
                        >
                          <FileText className="h-3 w-3 text-[var(--text-secondary)]" />
                          <span>{att.name}</span>
                        </a>
                      ) : (
                        <span
                          key={att.id}
                          className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)]"
                        >
                          <FileText className="h-3 w-3 text-[var(--text-secondary)]" />
                          {att.name}
                        </span>
                      ),
                    )}
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Card footer controls */}
      <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2.5 pt-1">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="inline-flex min-h-[34px] items-center gap-1 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)] cursor-pointer"
        >
          <span>{expanded ? 'Hide details' : 'View details'}</span>
          <ChevronDown
            className={cn('h-3.5 w-3.5 transition-transform duration-200', expanded && 'rotate-180')}
          />
        </button>

        <div className="flex flex-wrap items-center justify-end gap-2">
          {onTrack && (
            <AnimatedButton variant="secondary" size="sm" onClick={() => onTrack(request)}>
              <span>Track</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </AnimatedButton>
          )}
          {request.status === 'approved' && onDownload && (
            <AnimatedButton variant="primary" size="sm" onClick={() => onDownload(request)}>
              <Download className="h-3.5 w-3.5" />
              <span>Download OD</span>
            </AnimatedButton>
          )}
          {footerActions}
        </div>
      </div>
    </SurfaceGlowCard>
  );
}

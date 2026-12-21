import { useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowUpRight,
  Building2,
  Calendar,
  ChevronDown,
  Download,
  FileText,
  MapPin,
  Trophy,
  UserCheck,
} from 'lucide-react';
import { SurfaceGlowCard, type GlowTone } from '@/components/ui/SurfaceGlowCard';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { ApprovalTimeline } from './ApprovalTimeline';
import { AnimatedButton } from '@/components/ui/AnimatedButton';
import { sportsLocationLabel } from '@/lib/sportsOptions';
import { isInternalDepartmentWork, isSportsOd } from '@/lib/validation';
import {
  calculateOdDays,
  cn,
  downloadAttachmentFile,
  durationLabel,
  formatDateRange,
  formatDateShort,
} from '@/lib/utils';
import { SPRING_GENTLE } from '@/lib/motion';
import type { CompletionStatus, OdRequest } from '@/types/domain';

interface RequestCardProps {
  request: OdRequest;
  showStudent?: boolean;
  onTrack?: (request: OdRequest) => void;
  onDownload?: (request: OdRequest) => void;
  onSubmitCertificate?: (request: OdRequest) => void;
  footerActions?: ReactNode;
  defaultExpanded?: boolean;
}

function toneForStatus(status: OdRequest['status']): GlowTone {
  if (status === 'approved') return 'approved';
  if (status === 'rejected_by_faculty' || status === 'rejected_by_hod') return 'rejected';
  if (
    status === 'pending_coordinator' ||
    status === 'pending_faculty' ||
    status === 'pending_hod' ||
    status === 'partially_approved'
  ) {
    return 'pending';
  }
  return 'neutral';
}

function completionLabel(status?: CompletionStatus, isSports = false): string {
  switch (status) {
    case 'submitted':
      return isSports ? 'Evidence Submitted' : 'Certificate Submitted';
    case 'verified':
      return isSports ? 'Participation Verified' : 'Certificate Verified';
    case 'pending':
      return isSports ? 'Completion Pending' : 'Certificate Pending';
    default:
      return isSports ? 'Completion Pending' : 'Certificate Pending';
  }
}

export function RequestCard({
  request,
  showStudent = false,
  onTrack,
  onDownload,
  onSubmitCertificate,
  footerActions,
  defaultExpanded = false,
}: RequestCardProps) {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const days = calculateOdDays(request.odStartDate, request.odEndDate, request.durationType);
  const isInternal = isInternalDepartmentWork(request);
  const isSports = isSportsOd(request);
  const isRejected =
    request.status === 'rejected_by_faculty' || request.status === 'rejected_by_hod';

  const displayTitle = isSports
    ? (request.activityName ?? request.eventName)
    : isInternal
      ? (request.workTitle ?? request.eventName)
      : request.eventName;

  const displayCategory = isSports
    ? (request.sportsActivityType ?? request.eventCategory)
    : isInternal
      ? (request.internalWorkType ?? request.eventCategory)
      : request.eventCategory;

  const displayFaculty = request.assignedFacultyName ?? 'BCA Faculty';
  const displayCoordinator = request.sportsCoordinatorName ?? 'Sports Coordinator';
  const displayLocation = isInternal ? (request.workLocation ?? request.venue) : request.venue;

  const requiresPostEventCompletion =
    !isInternal &&
    (isSports ? Boolean(request.completionVerificationRequired) : request.completionVerificationRequired !== false);

  const showCompletionPill =
    requiresPostEventCompletion &&
    request.status === 'approved' &&
    request.completionStatus !== 'not_required';

  const isPartiallyApproved = request.status === 'partially_approved';
  void onSubmitCertificate;

  return (
    <SurfaceGlowCard tone={toneForStatus(request.status)} className="p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            {isInternal && (
              <span className="inline-flex items-center gap-1 rounded-md border border-[var(--status-pending-border)] bg-[var(--status-pending-bg)] px-2 py-0.5 text-[10px] font-semibold text-[var(--status-pending)]">
                <Building2 className="h-2.5 w-2.5" />
                <span>Internal OD</span>
              </span>
            )}
            {isSports && (
              <span className="inline-flex items-center gap-1 rounded-md border border-[var(--status-approved-border)] bg-[var(--status-approved-bg)] px-2 py-0.5 text-[10px] font-semibold text-[var(--status-approved)]">
                <Trophy className="h-2.5 w-2.5" />
                <span>Sports OD</span>
              </span>
            )}
            <span className="rounded-md bg-[var(--bg-elevated)] px-2 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]">
              {displayCategory}
            </span>
            {isSports && request.sportName && (
              <span className="rounded-md bg-[var(--bg-elevated)] px-2 py-0.5 text-[10px] font-medium text-[var(--text-primary)]">
                {request.sportName}
              </span>
            )}
            {isSports && request.representationLevel && (
              <span className="rounded-md bg-[var(--bg-inset)] border border-[var(--border-hairline)] px-2 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]">
                {request.representationLevel}
              </span>
            )}
            <span className="font-mono text-[10px] text-[var(--text-secondary)] bg-[var(--bg-inset)] border border-[var(--border-hairline)] px-1.5 py-0.5 rounded">
              {request.approvalRef ?? `ID:${request.id.slice(-6).toUpperCase()}`}
            </span>
          </div>
          <h3 className="mt-1.5 line-clamp-2 sm:truncate text-[15px] font-semibold tracking-tight text-[var(--text-primary)]">
            {displayTitle}
          </h3>
          <p className="mt-0.5 truncate text-xs text-[var(--text-secondary)]">
            {showStudent
              ? `${request.studentSnapshot.name} · ${request.studentSnapshot.registerNumber} · ${request.studentSnapshot.departmentCode} Y${request.studentSnapshot.year}-${request.studentSnapshot.section}`
              : isInternal
                ? `Assigned by ${displayFaculty} · ${displayLocation}`
                : isSports
                  ? `${displayCoordinator} · ${displayLocation}`
                  : `${request.organizer} · ${request.venue}`}
          </p>
        </div>

        <div className="flex shrink-0 flex-col items-end gap-1">
          <StatusBadge status={request.status} />
          {isPartiallyApproved && (
            <span className="rounded-full border border-[var(--status-pending-border)] bg-[var(--status-pending-bg)] px-2 py-0.5 text-[10px] font-medium whitespace-nowrap text-[var(--status-pending)]">
              Awaiting Event Completion Confirmation
            </span>
          )}
          {showCompletionPill && (
            <span
              className={cn(
                'rounded-full border px-2 py-0.5 text-[10px] font-medium whitespace-nowrap',
                request.completionMethod === 'without_documents'
                  ? 'border-[var(--status-pending-border)] bg-[var(--status-pending-bg)] text-[var(--status-pending)]'
                  : request.completionStatus === 'verified'
                    ? 'border-[var(--status-approved-border)] bg-[var(--status-approved-bg)] text-[var(--status-approved)]'
                    : 'border-[var(--status-pending-border)] bg-[var(--status-pending-bg)] text-[var(--status-pending)]',
              )}
            >
              {request.completionMethod === 'without_documents'
                ? 'Approved Without Documents'
                : completionLabel(request.completionStatus, isSports)}
            </span>
          )}
        </div>
      </div>

      {/* Inset key-value details surface */}
      <div className="mt-3.5 rounded-2xl border border-[var(--border-hairline)]/80 bg-[var(--bg-inset)] px-3.5 py-2.5 sm:p-3.5 text-xs">
        <div className="divide-y divide-[var(--border-hairline)]/50 sm:divide-y-0 sm:grid sm:grid-cols-3 sm:gap-2.5">
          <div className="flex items-center justify-between gap-2 py-1.5 sm:py-0 sm:block">
            <span className="text-[var(--text-secondary)] shrink-0">OD Period</span>
            <p className="mt-0 flex items-center gap-1.5 text-right font-medium text-[var(--text-primary)] sm:mt-0.5 sm:text-left">
              <Calendar className="h-3.5 w-3.5 text-[var(--text-secondary)] hidden sm:inline" />
              {formatDateRange(request.odStartDate, request.odEndDate)}
            </p>
          </div>
          <div className="flex items-center justify-between gap-2 py-1.5 sm:py-0 sm:block">
            <span className="text-[var(--text-secondary)] shrink-0">
              {isInternal ? 'Assigned Faculty' : isSports ? 'Venue / Level' : 'Duration'}
            </span>
            <p className="mt-0 flex items-center justify-end gap-1.5 text-right font-medium text-[var(--text-primary)] sm:mt-0.5 sm:justify-start sm:text-left">
              {isInternal ? (
                <>
                  <UserCheck className="h-3.5 w-3.5 text-[var(--text-secondary)] hidden sm:inline" />
                  <span className="truncate">{displayFaculty}</span>
                </>
              ) : isSports ? (
                <span className="truncate">
                  {displayLocation}
                  {request.representationLevel ? ` · ${request.representationLevel}` : ''}
                </span>
              ) : (
                `${durationLabel(request.durationType)} (${days} ${days === 1 ? 'day' : 'days'})`
              )}
            </p>
          </div>
          <div className="flex items-center justify-between gap-2 py-1.5 sm:py-0 sm:block">
            <span className="text-[var(--text-secondary)] shrink-0">
              {request.status === 'draft' ? 'Saved' : 'Submitted'}
            </span>
            <p className="mt-0 text-right font-medium text-[var(--text-primary)] sm:mt-0.5 sm:text-left">
              {formatDateShort(request.submittedAt ?? request.createdAt)}
            </p>
          </div>
        </div>

        <div className="mt-2.5 pt-2.5 border-t border-[var(--border-hairline)]/60">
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
              {isInternal ? (
                <>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <div>
                      <span className="text-[var(--text-secondary)]">Work Location</span>
                      <p className="mt-0.5 flex items-center gap-1.5 font-medium text-[var(--text-primary)]">
                        <MapPin className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
                        {displayLocation}
                      </p>
                    </div>
                    <div>
                      <span className="text-[var(--text-secondary)]">Schedule &amp; Duration</span>
                      <p className="mt-0.5 font-medium text-[var(--text-primary)]">
                        {durationLabel(request.durationType)} ({days} {days === 1 ? 'day' : 'days'}) ·{' '}
                        {request.startTime}–{request.endTime}
                      </p>
                    </div>
                  </div>

                  <div>
                    <span className="text-[var(--text-secondary)]">Work Description</span>
                    <p className="mt-0.5 leading-relaxed text-[var(--text-primary)]">
                      {request.workDescription ?? request.description}
                    </p>
                  </div>

                  <p className="text-[11px] font-medium text-[var(--text-tertiary)]">
                    Proof not required
                  </p>
                </>
              ) : isSports ? (
                <>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <div>
                      <span className="text-[var(--text-secondary)]">Location &amp; Category</span>
                      <p className="mt-0.5 flex items-center gap-1.5 font-medium text-[var(--text-primary)]">
                        <MapPin className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
                        {sportsLocationLabel(request.sportsLocationType)}
                      </p>
                    </div>
                    <div>
                      <span className="text-[var(--text-secondary)]">Participation &amp; Authority</span>
                      <p className="mt-0.5 font-medium text-[var(--text-primary)]">
                        {request.participationType === 'team'
                          ? `Team: ${request.teamName ?? 'College Team'}`
                          : 'Individual'}{' '}
                        · {displayCoordinator}
                      </p>
                    </div>
                  </div>

                  <div>
                    <span className="text-[var(--text-secondary)]">Purpose</span>
                    <p className="mt-0.5 leading-relaxed text-[var(--text-primary)]">
                      {request.reason}
                    </p>
                  </div>

                  {!request.completionVerificationRequired && request.attachments.length === 0 ? (
                    <p className="text-[11px] font-medium text-[var(--text-tertiary)]">
                      Proof not required
                    </p>
                  ) : (
                    request.completionVerificationRequired && (
                      <p className="text-[11px] font-medium text-[var(--text-secondary)]">
                        Completion status:{' '}
                        <strong className="text-[var(--text-primary)]">
                          {completionLabel(request.completionStatus, true)}
                        </strong>
                        {request.sportsResult ? ` · Result: ${request.sportsResult}` : ''}
                      </p>
                    )
                  )}

                  {request.completionAttachments && request.completionAttachments.length > 0 && (
                    <div>
                      <span className="text-[var(--text-secondary)]">
                        Participation Certificates &amp; Completion Proof
                      </span>
                      <div className="mt-1.5 flex flex-wrap gap-2">
                        {request.completionAttachments.map((att) => (
                          <div
                            key={att.id}
                            className="inline-flex items-center gap-1.5 rounded-full border border-[var(--status-approved-border)] bg-[var(--status-approved-bg)]/45 px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)]"
                          >
                            <FileText className="h-3 w-3 shrink-0 text-[var(--status-approved)]" />
                            <span className="max-w-[160px] truncate">{att.name}</span>
                            {att.downloadUrl && (
                              <button
                                type="button"
                                onClick={() => void downloadAttachmentFile(att)}
                                className="inline-flex items-center gap-1 rounded-full bg-[var(--bg-card)] px-2 py-0.5 text-[10px] font-semibold text-[var(--text-primary)] hover:opacity-85 cursor-pointer"
                              >
                                <Download className="h-2.5 w-2.5" />
                                <span>Download</span>
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <div>
                      <span className="text-[var(--text-secondary)]">Organizer &amp; Venue</span>
                      <p className="mt-0.5 flex items-center gap-1.5 font-medium text-[var(--text-primary)]">
                        <MapPin className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
                        {request.organizer}, {request.venue}
                      </p>
                    </div>
                    <div>
                      <span className="text-[var(--text-secondary)]">Event Schedule</span>
                      <p className="mt-0.5 font-medium text-[var(--text-primary)]">
                        {formatDateRange(request.eventStartDate, request.eventEndDate)} ·{' '}
                        {request.startTime}–{request.endTime}
                      </p>
                    </div>
                  </div>

                  <div>
                    <span className="text-[var(--text-secondary)]">Reason for OD</span>
                    <p className="mt-0.5 leading-relaxed text-[var(--text-primary)]">
                      {request.reason}
                    </p>
                  </div>

                  {request.attachments.length > 0 && (
                    <div>
                      <span className="text-[var(--text-secondary)]">Supporting Proofs</span>
                      <div className="mt-1.5 flex flex-wrap gap-2">
                        {request.attachments.map((att) => (
                          <div
                            key={att.id}
                            className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)]"
                          >
                            <FileText className="h-3 w-3 shrink-0 text-[var(--text-secondary)]" />
                            <span className="max-w-[160px] truncate">{att.name}</span>
                            {att.downloadUrl && (
                              <button
                                type="button"
                                onClick={() => void downloadAttachmentFile(att)}
                                className="inline-flex items-center gap-1 rounded-full bg-[var(--bg-card)] px-2 py-0.5 text-[10px] font-semibold text-[var(--text-primary)] hover:opacity-85 cursor-pointer"
                              >
                                <Download className="h-2.5 w-2.5" />
                                <span>Download</span>
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {request.completionAttachments && request.completionAttachments.length > 0 && (
                    <div>
                      <span className="text-[var(--text-secondary)]">
                        Participation Certificates
                      </span>
                      <div className="mt-1.5 flex flex-wrap gap-2">
                        {request.completionAttachments.map((att) => (
                          <div
                            key={att.id}
                            className="inline-flex items-center gap-1.5 rounded-full border border-[var(--status-approved-border)] bg-[var(--status-approved-bg)]/45 px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)]"
                          >
                            <FileText className="h-3 w-3 shrink-0 text-[var(--status-approved)]" />
                            <span className="max-w-[160px] truncate">{att.name}</span>
                            {att.downloadUrl && (
                              <button
                                type="button"
                                onClick={() => void downloadAttachmentFile(att)}
                                className="inline-flex items-center gap-1 rounded-full bg-[var(--bg-card)] px-2 py-0.5 text-[10px] font-semibold text-[var(--text-primary)] hover:opacity-85 cursor-pointer"
                              >
                                <Download className="h-2.5 w-2.5" />
                                <span>Download</span>
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Card footer controls */}
      <div className="mt-3.5 flex flex-col gap-2.5 pt-1 sm:flex-row sm:items-center sm:justify-between">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="inline-flex min-h-[36px] items-center gap-1 self-start text-xs font-medium text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)] cursor-pointer sm:self-auto"
        >
          <span>{expanded ? 'Hide details' : 'View details'}</span>
          <ChevronDown
            className={cn('h-3.5 w-3.5 transition-transform duration-200', expanded && 'rotate-180')}
          />
        </button>

        <div className="flex w-full flex-wrap items-center justify-end gap-2 sm:w-auto">
          {onTrack && (
            <AnimatedButton
              variant="secondary"
              size="sm"
              className="flex-1 h-9 sm:h-8 sm:flex-none"
              onClick={() => onTrack(request)}
            >
              <span>Track</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </AnimatedButton>
          )}
          {request.status === 'approved' && onDownload && (
            <AnimatedButton
              variant="primary"
              size="sm"
              className="flex-1 h-9 sm:h-8 sm:flex-none"
              onClick={() => onDownload(request)}
            >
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

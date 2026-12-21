import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Building2,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  FileText,
  FileX2,
  QrCode,
  RotateCcw,
  Send,
  ShieldCheck,
  Trash2,
  Trophy,
  X,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import {
  useApprovalHistory,
  useDeleteOdMutation,
  useHodOverrideOdMutation,
  useOdRequestDetail,
  useSubmitOdMutation,
} from '@/hooks/useOdRequests';
import { dataRepository } from '@/services/dataRepository';
import { getStatusMeta } from '@/lib/stateMachine';
import { sportsLocationLabel } from '@/lib/sportsOptions';
import {
  isInternalDepartmentWork,
  isSportsOd,
} from '@/lib/validation';
import {
  calculateOdDays,
  cn,
  downloadAttachmentFile,
  durationLabel,
  formatDateRange,
  formatDateTime,
} from '@/lib/utils';
import { PageTransition } from '@/components/layout/PageTransition';
import { SurfaceGlowCard } from '@/components/ui/SurfaceGlowCard';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { ApprovalTimeline } from '@/components/od/ApprovalTimeline';
import { CompletionModal } from '@/components/od/CompletionModal';
import { AnimatedButton } from '@/components/ui/AnimatedButton';
import { ConfirmationDialog } from '@/components/ui/ConfirmationDialog';
import { MorphingButton, type MorphButtonStatus } from '@/components/ui/MorphingButton';
import { DashboardSkeleton } from '@/components/ui/LoadingSkeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import type { HodOverrideTargetStatus } from '@/services/firebase/odService';

export function OdTrackingPage() {
  const { id } = useParams<{ id: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const completionSectionRef = useRef<HTMLDivElement>(null);
  const { user } = useAuth();
  const { showToast, updateToast } = useToast();
  const { data: request, isLoading } = useOdRequestDetail(id);
  const { data: history = [] } = useApprovalHistory(id);
  const submitMutation = useSubmitOdMutation();
  const hodOverrideMutation = useHodOverrideOdMutation();
  const deleteOdMutation = useDeleteOdMutation();

  const [downloadStatus, setDownloadStatus] = useState<MorphButtonStatus>('idle');
  const [completionModalOpen, setCompletionModalOpen] = useState(false);
  const [overrideDialog, setOverrideDialog] = useState<{
    nextStatus: HodOverrideTargetStatus;
    title: string;
    description: string;
    confirmLabel: string;
    tone: 'approve' | 'reject' | 'neutral';
    requireReason?: boolean;
  } | null>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);

  useEffect(() => {
    if (location.hash === '#completion' && completionSectionRef.current && !isLoading) {
      completionSectionRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [location.hash, isLoading, request?.id]);

  if (isLoading) return <DashboardSkeleton />;

  if (!request) {
    return (
      <EmptyState
        icon={FileText}
        title="OD Request Not Found"
        description="The requested application may have been removed or you do not have access."
        action={
          <AnimatedButton variant="secondary" onClick={() => navigate(-1)}>
            Go Back
          </AnimatedButton>
        }
      />
    );
  }

  const meta = getStatusMeta(request.status);
  const isInternal = isInternalDepartmentWork(request);
  const isSports = isSportsOd(request);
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

  const days = calculateOdDays(request.odStartDate, request.odEndDate, request.durationType);
  const isApproved = request.status === 'approved';
  const isPartiallyApproved = request.status === 'partially_approved';
  const isRejected =
    request.status === 'rejected_by_faculty' || request.status === 'rejected_by_hod';

  const handleDownloadPdf = async () => {
    setDownloadStatus('loading');
    const toastId = showToast({
      variant: 'pending',
      title: 'Generating official PDF...',
      description: request.approvalRef,
    });
    try {
      await dataRepository.downloadApprovedOdPdf(request);
      setDownloadStatus('success');
      updateToast(toastId, {
        variant: 'success',
        title: 'OD Document Downloaded',
        description: `${request.approvalRef}.pdf`,
      });
      setTimeout(() => setDownloadStatus('idle'), 1500);
    } catch (err) {
      setDownloadStatus('error');
      updateToast(toastId, {
        variant: 'error',
        title: 'Download error',
        description: err instanceof Error ? err.message : 'Unable to export PDF.',
      });
      setTimeout(() => setDownloadStatus('idle'), 1400);
    }
  };

  const handleSubmitDraft = async () => {
    if (!user) return;
    const toastId = showToast({ variant: 'pending', title: 'Submitting draft...' });
    try {
      await submitMutation.mutateAsync({
        draftId: request.id,
        payload: isInternal
          ? {
              odType: 'internal_department_work',
              internalWorkType:
                request.internalWorkType ?? 'Other Department Work',
              workTitle: request.workTitle ?? request.eventName,
              workDescription: request.workDescription ?? request.description,
              assignedFacultyId: request.assignedFacultyId ?? '',
              assignedFacultyName: request.assignedFacultyName,
              workLocation: request.workLocation ?? request.venue,
              odStartDate: request.odStartDate,
              odEndDate: request.odEndDate,
              startTime: request.startTime,
              endTime: request.endTime,
              durationType: request.durationType,
              remarks: request.remarks,
              saveAsDraft: false,
            }
          : isSports
            ? {
                odType: 'sports',
                sportsActivityType: request.sportsActivityType ?? 'Sports Practice',
                sportName: request.sportName ?? 'Sports',
                activityName: request.activityName ?? request.eventName,
                sportsLocationType: request.sportsLocationType ?? 'inside_practice',
                organizerName: request.organizerName ?? request.organizer,
                venue: request.venue,
                eventStartDate: request.eventStartDate,
                eventEndDate: request.eventEndDate,
                startTime: request.startTime,
                endTime: request.endTime,
                odStartDate: request.odStartDate,
                odEndDate: request.odEndDate,
                durationType: request.durationType,
                reason: request.reason,
                participationType: request.participationType ?? 'individual',
                teamName: request.teamName,
                teamCaptain: request.teamCaptain,
                teamCategory: request.teamCategory,
                teamMemberIds: request.teamMemberIds,
                representationLevel: request.representationLevel ?? 'College',
                sportsCoordinatorId: request.sportsCoordinatorId ?? '',
                sportsCoordinatorName: request.sportsCoordinatorName,
                coachName: request.coachName,
                organizingAuthority: request.organizingAuthority,
                certificateAvailability: request.certificateAvailability,
                remarks: request.remarks,
                attachments: request.attachments,
                saveAsDraft: false,
              }
            : {
                odType: 'event_participation',
                eventName: request.eventName,
                eventCategory:
                  request.eventCategory as import('@/types/domain').EventCategory,
                organizer: request.organizer,
                venue: request.venue,
                eventStartDate: request.eventStartDate,
                eventEndDate: request.eventEndDate,
                startTime: request.startTime,
                endTime: request.endTime,
                description: request.description,
                reason: request.reason,
                odStartDate: request.odStartDate,
                odEndDate: request.odEndDate,
                durationType: request.durationType,
                remarks: request.remarks,
                attachments: request.attachments,
                saveAsDraft: false,
              },
      });
      updateToast(toastId, { variant: 'success', title: 'Draft submitted for review' });
    } catch (err) {
      updateToast(toastId, {
        variant: 'error',
        title: 'Submission failed',
        description: err instanceof Error ? err.message : 'Could not submit draft.',
      });
    }
  };

  const canStaffCompleteOd =
    (user?.role === 'lab_assistant' || user?.role === 'faculty' || user?.role === 'hod') &&
    user?.uid !== request.studentId &&
    (request.status === 'partially_approved' ||
      (request.status === 'approved' &&
        !isInternal &&
        !(request.completionAttachments && request.completionAttachments.length > 0)));

  const isHod = user?.role === 'hod';

  const handleHodOverride = async (comments?: string) => {
    if (!overrideDialog) return;
    const toastId = showToast({
      variant: 'pending',
      title: 'Applying HOD override...',
      description: request.studentSnapshot.name,
    });
    try {
      await hodOverrideMutation.mutateAsync({
        requestId: request.id,
        nextStatus: overrideDialog.nextStatus,
        comments,
      });
      updateToast(toastId, {
        variant: 'success',
        title:
          overrideDialog.nextStatus === 'approved'
            ? 'OD Approved (HOD Override)'
            : overrideDialog.nextStatus === 'partially_approved'
              ? 'Moved to Partially Approved'
              : overrideDialog.nextStatus === 'rejected_by_hod'
                ? 'OD Rejected / Revoked by HOD'
                : 'OD Reopened to Pending',
        description: `${request.studentSnapshot.name} · ${displayTitle}`,
      });
    } catch (err) {
      updateToast(toastId, {
        variant: 'error',
        title: 'Override failed',
        description: err instanceof Error ? err.message : 'Could not update request status.',
      });
      throw err;
    }
  };

  const handleHodDelete = async () => {
    const toastId = showToast({
      variant: 'pending',
      title: 'Deleting OD record...',
      description: request.studentSnapshot.name,
    });
    try {
      await deleteOdMutation.mutateAsync(request.id);
      updateToast(toastId, {
        variant: 'success',
        title: 'OD Record Deleted',
        description: `${request.studentSnapshot.name} · ${displayTitle}`,
      });
      navigate('/hod');
    } catch (err) {
      updateToast(toastId, {
        variant: 'error',
        title: 'Delete failed',
        description: err instanceof Error ? err.message : 'Could not delete OD record.',
      });
      throw err;
    }
  };

  const showCompletionPanel =
    isPartiallyApproved ||
    (isApproved &&
      (Boolean(request.completionMethod) ||
        Boolean(request.completionAttachments?.length) ||
        Boolean(request.completionVerifiedByName) ||
        (!isInternal &&
          (isSports ? Boolean(request.completionVerificationRequired) : request.completionVerificationRequired !== false))));

  return (
    <PageTransition className="space-y-5">
      <button
        type="button"
        onClick={() => navigate(-1)}
        className="inline-flex min-h-[36px] items-center gap-1.5 py-1 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        <span>Back</span>
      </button>

      {/* Main Status Card */}
      <SurfaceGlowCard
        tone={isApproved ? 'approved' : isRejected ? 'rejected' : 'pending'}
        className="p-4 sm:p-6"
      >
        <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              {isInternal && (
                <span className="inline-flex items-center gap-1 rounded-md border border-[var(--status-pending-border)] bg-[var(--status-pending-bg)] px-2 py-0.5 text-[11px] font-semibold text-[var(--status-pending)]">
                  <Building2 className="h-3 w-3" />
                  <span>Internal OD</span>
                </span>
              )}
              {isSports && (
                <span className="inline-flex items-center gap-1 rounded-md border border-[var(--status-approved-border)] bg-[var(--status-approved-bg)] px-2 py-0.5 text-[11px] font-semibold text-[var(--status-approved)]">
                  <Trophy className="h-3 w-3" />
                  <span>Sports OD</span>
                </span>
              )}
              <span className="rounded-md bg-[var(--bg-elevated)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]">
                {displayCategory}
              </span>
              {isSports && request.sportName && (
                <span className="rounded-md bg-[var(--bg-elevated)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-primary)]">
                  {request.sportName}
                </span>
              )}
              {request.approvalRef && (
                <span className="font-mono text-xs font-medium text-[var(--text-primary)]">
                  {request.approvalRef}
                </span>
              )}
            </div>
            <h1 className="mt-2 text-xl font-semibold tracking-tight text-[var(--text-primary)]">
              {displayTitle}
            </h1>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">{meta.description}</p>
          </div>
          <StatusBadge status={request.status} />
        </div>

        {/* Key Metadata Inset */}
        <div className="mt-5 grid gap-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-inset)] p-3.5 sm:p-4 text-xs sm:grid-cols-2 lg:grid-cols-4">
          <div className="min-w-0">
            <span className="text-[var(--text-secondary)]">Student</span>
            <p className="mt-0.5 break-words font-medium text-[var(--text-primary)]">
              {request.studentSnapshot.name} ({request.studentSnapshot.registerNumber})
            </p>
          </div>
          <div className="min-w-0">
            <span className="text-[var(--text-secondary)]">
              {isInternal
                ? 'Assigned Faculty & Location'
                : isSports
                  ? 'Coordinator & Venue'
                  : 'Organizer & Venue'}
            </span>
            <p className="mt-0.5 break-words font-medium text-[var(--text-primary)]">
              {isInternal
                ? `${request.assignedFacultyName ?? 'BCA Faculty'} · ${request.workLocation ?? request.venue}`
                : isSports
                  ? `${request.sportsCoordinatorName ?? 'PED / Coordinator'} · ${request.venue}`
                  : `${request.organizer} · ${request.venue}`}
            </p>
          </div>
          <div className="min-w-0">
            <span className="text-[var(--text-secondary)]">Requested OD Dates</span>
            <p className="mt-0.5 break-words font-medium text-[var(--text-primary)]">
              {formatDateRange(request.odStartDate, request.odEndDate)} ({days}{' '}
              {days === 1 ? 'day' : 'days'})
            </p>
          </div>
          <div className="min-w-0">
            <span className="text-[var(--text-secondary)]">
              {isSports && request.representationLevel ? 'Level & Duration' : 'Duration & Schedule'}
            </span>
            <p className="mt-0.5 break-words font-medium text-[var(--text-primary)]">
              {isSports && request.representationLevel
                ? `${request.representationLevel} · ${durationLabel(request.durationType)}`
                : `${durationLabel(request.durationType)} · ${request.startTime}–${request.endTime}`}
            </p>
          </div>
        </div>

        {isRejected && request.rejectionReason && (
          <div className="mt-4 rounded-2xl border border-[var(--status-rejected-border)] bg-[var(--status-rejected-bg)] p-4 text-xs text-[var(--status-rejected)]">
            <p className="font-semibold">
              Declined during{' '}
              {request.status === 'rejected_by_faculty' ? 'Staff' : 'HOD'} review
            </p>
            <p className="mt-1 leading-relaxed">{request.rejectionReason}</p>
          </div>
        )}

        {isApproved && (
          <div className="mt-5 flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
            <div className="w-full sm:w-56">
              <MorphingButton
                status={downloadStatus}
                idleLabel="Download Official OD"
                loadingLabel="Preparing PDF..."
                successLabel="Downloaded"
                onClick={handleDownloadPdf}
              />
            </div>
            {request.approvalRef && (
              <Link
                to={`/verify/${encodeURIComponent(request.approvalRef)}`}
                className="inline-flex h-12 w-full sm:w-auto items-center justify-center gap-2 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-5 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors"
              >
                <QrCode className="h-4 w-4" />
                <span>QR Verification View</span>
                <ExternalLink className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
              </Link>
            )}
          </div>
        )}

        {request.status === 'draft' && user?.uid === request.studentId && (
          <div className="mt-5">
            <AnimatedButton variant="primary" onClick={handleSubmitDraft} className="w-full sm:w-auto">
              <Send className="h-4 w-4" />
              <span>Submit Draft for Review</span>
            </AnimatedButton>
          </div>
        )}
      </SurfaceGlowCard>

      {/* HOD Full Control Panel */}
      {isHod && (
        <SurfaceGlowCard className="p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4" />
                <span>HOD Full Control</span>
              </h2>
              <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                Override any status, revoke an approved pass, reopen a decision, or delete this record.
              </p>
            </div>
            <StatusBadge status={request.status} />
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            {request.status !== 'approved' && (
              <AnimatedButton
                variant="primary"
                size="sm"
                onClick={() =>
                  setOverrideDialog({
                    nextStatus: 'approved',
                    title: 'Direct Approve / Finalize OD',
                    description: `${request.studentSnapshot.name} (${request.studentSnapshot.registerNumber}) · ${displayTitle}. Immediately sets status to Approved and updates the QR verification record.`,
                    confirmLabel: 'Direct Approve',
                    tone: 'approve',
                    requireReason: false,
                  })
                }
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>Direct Approve / Finalize</span>
              </AnimatedButton>
            )}

            {request.status !== 'partially_approved' && (
              <AnimatedButton
                variant="secondary"
                size="sm"
                onClick={() =>
                  setOverrideDialog({
                    nextStatus: 'partially_approved',
                    title: 'Move to Partially Approved',
                    description: `${request.studentSnapshot.name} (${request.studentSnapshot.registerNumber}) · ${displayTitle}. Moves status to Partially Approved (awaiting event completion confirmation).`,
                    confirmLabel: 'Set Partially Approved',
                    tone: 'neutral',
                    requireReason: false,
                  })
                }
              >
                <Clock className="h-3.5 w-3.5" />
                <span>Move to Partially Approved</span>
              </AnimatedButton>
            )}

            {request.status !== 'rejected_by_hod' && (
              <AnimatedButton
                variant="danger"
                size="sm"
                onClick={() =>
                  setOverrideDialog({
                    nextStatus: 'rejected_by_hod',
                    title: request.status === 'approved' ? 'Revoke Approved OD' : 'Reject / Revoke OD',
                    description: `${request.studentSnapshot.name} (${request.studentSnapshot.registerNumber}) · ${displayTitle}. Marks the OD as Rejected by HOD and invalidates any issued QR pass.`,
                    confirmLabel: 'Confirm Reject / Revoke',
                    tone: 'reject',
                    requireReason: true,
                  })
                }
              >
                <X className="h-3.5 w-3.5" />
                <span>Reject / Revoke</span>
              </AnimatedButton>
            )}

            {request.status !== 'pending_faculty' && (
              <AnimatedButton
                variant="secondary"
                size="sm"
                onClick={() =>
                  setOverrideDialog({
                    nextStatus: 'pending_faculty',
                    title: 'Reopen to Pending',
                    description: `${request.studentSnapshot.name} (${request.studentSnapshot.registerNumber}) · ${displayTitle}. Moves status back to Pending Faculty review.`,
                    confirmLabel: 'Reopen to Pending',
                    tone: 'neutral',
                    requireReason: false,
                  })
                }
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reopen to Pending</span>
              </AnimatedButton>
            )}

            <AnimatedButton
              variant="danger"
              size="sm"
              onClick={() => setDeleteDialogOpen(true)}
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Delete Record</span>
            </AnimatedButton>
          </div>
        </SurfaceGlowCard>
      )}

      {/* Staff-Controlled Event Completion Confirmation Panel */}
      {showCompletionPanel && (
        <div id="completion" ref={completionSectionRef}>
          <SurfaceGlowCard
            tone={isApproved ? 'approved' : 'pending'}
            className="p-4 sm:p-6 space-y-4"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
                  {isApproved ? (
                    <CheckCircle2 className="h-4 w-4 text-[var(--status-approved)]" />
                  ) : (
                    <Clock className="h-4 w-4 text-[var(--status-pending)]" />
                  )}
                  <span>
                    {isPartiallyApproved
                      ? 'Awaiting Event Completion Confirmation'
                      : 'Event Completion & Audit Record'}
                  </span>
                </div>
                <p className="text-xs text-[var(--text-secondary)]">
                  {isPartiallyApproved
                    ? 'Initial approval is complete. Final OD approval is granted by an authorized Lab Assistant or Faculty member after confirming event completion.'
                    : `Confirmed by ${request.completionVerifiedByName ?? request.hodApproverName ?? request.facultyApproverName ?? 'Staff'}${
                        request.completionVerifiedByRole
                          ? ` (${request.completionVerifiedByRole.replace('_', ' ')})`
                          : ''
                      }${request.completionVerifiedAt ? ` · ${formatDateTime(request.completionVerifiedAt)}` : ''}`}
                </p>
              </div>
              <span
                className={cn(
                  'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium',
                  isPartiallyApproved || request.completionMethod === 'without_documents'
                    ? 'border-[var(--status-pending-border)] bg-[var(--status-pending-bg)] text-[var(--status-pending)]'
                    : 'border-[var(--status-approved-border)] bg-[var(--status-approved-bg)] text-[var(--status-approved)]',
                )}
              >
                {isPartiallyApproved ? (
                  'Awaiting Event Completion Confirmation'
                ) : request.completionMethod === 'without_documents' ? (
                  <>
                    <FileX2 className="h-3 w-3" />
                    <span>Approved Without Documents</span>
                  </>
                ) : (
                  request.completionMethodLabel ?? 'Completed & Verified'
                )}
              </span>
            </div>

            {request.completionMethod === 'without_documents' && request.completionWithoutProofReason && (
              <div className="rounded-xl border border-[var(--status-pending-border)] bg-[var(--status-pending-bg)]/60 p-3 text-xs text-[var(--text-secondary)]">
                <strong className="text-[var(--text-primary)]">Reason (Approved Without Documents): </strong>
                {request.completionWithoutProofReason}
              </div>
            )}

            {request.completionAttachments && request.completionAttachments.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-medium text-[var(--text-secondary)]">
                  Event Completion Proof Documents
                </p>
                <div className="space-y-2">
                  {request.completionAttachments.map((att) => (
                    <div
                      key={att.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3 py-2 text-xs"
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-2">
                        <FileText className="h-3.5 w-3.5 shrink-0 text-[var(--status-approved)]" />
                        <span className="truncate font-medium text-[var(--text-primary)]">
                          {att.name}
                        </span>
                      </div>
                      {att.downloadUrl && (
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => void downloadAttachmentFile(att)}
                            className="inline-flex items-center gap-1 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-primary)] hover:border-[var(--border-strong)] cursor-pointer"
                          >
                            <Download className="h-3 w-3" />
                            <span>Download</span>
                          </button>
                          <a
                            href={att.downloadUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 rounded-full border border-[var(--border-hairline)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                          >
                            <ExternalLink className="h-3 w-3" />
                            <span>Open</span>
                          </a>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {request.completionReviewNotes && (
              <p className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-inset)] p-3 text-xs text-[var(--text-secondary)]">
                <strong className="text-[var(--text-primary)]">Staff Verification Note: </strong>
                {request.completionReviewNotes}
              </p>
            )}

            {canStaffCompleteOd && (
              <div className="flex flex-wrap items-center gap-2 border-t border-[var(--border-hairline)] pt-4">
                <AnimatedButton
                  variant="primary"
                  size="sm"
                  onClick={() => setCompletionModalOpen(true)}
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  <span>
                    {isPartiallyApproved
                      ? 'Confirm Event Completion & Grant OD'
                      : 'Scan / Upload Event Proof Documents'}
                  </span>
                </AnimatedButton>
              </div>
            )}

            {user?.role === 'student' && isPartiallyApproved && (
              <p className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-inset)] p-3 text-[11px] text-[var(--text-secondary)]">
                No upload required from your side. Once the event ends, your Lab Assistant or Faculty member will confirm completion and unlock your official OD pass.
              </p>
            )}
          </SurfaceGlowCard>
        </div>
      )}

      <CompletionModal
        open={completionModalOpen}
        onClose={() => setCompletionModalOpen(false)}
        requests={[request]}
        eventTitle={displayTitle}
      />

      {isHod && (
        <>
          <ConfirmationDialog
            open={Boolean(overrideDialog)}
            onClose={() => setOverrideDialog(null)}
            title={overrideDialog?.title ?? 'HOD Override'}
            description={overrideDialog?.description ?? ''}
            confirmLabel={overrideDialog?.confirmLabel ?? 'Confirm'}
            tone={overrideDialog?.tone ?? 'neutral'}
            requireReason={Boolean(overrideDialog?.requireReason)}
            reasonLabel={overrideDialog?.requireReason ? 'Override Reason' : 'HOD Remarks'}
            reasonPlaceholder={
              overrideDialog?.requireReason
                ? 'State reason for rejecting/revoking this OD...'
                : 'Optional remark recorded in the audit trail...'
            }
            onConfirm={handleHodOverride}
          />

          <ConfirmationDialog
            open={deleteDialogOpen}
            onClose={() => setDeleteDialogOpen(false)}
            title="Delete OD Record Permanently"
            description={`Are you sure you want to permanently delete ${request.studentSnapshot.name} (${request.studentSnapshot.registerNumber}) · ${displayTitle}? This will also remove its public QR verification record and cannot be undone.`}
            confirmLabel="Delete Permanently"
            tone="reject"
            requireReason={false}
            reasonLabel="Audit Note"
            reasonPlaceholder="Optional note about why this record is being deleted..."
            onConfirm={handleHodDelete}
          />
        </>
      )}

      {/* Two Column Details + Timeline */}
      <div className="grid gap-4 md:grid-cols-12">
        <SurfaceGlowCard className="p-5 md:col-span-6">
          <h2 className="text-sm font-semibold text-[var(--text-primary)] mb-4">
            Approval Timeline
          </h2>
          <ApprovalTimeline request={request} />
        </SurfaceGlowCard>

        <SurfaceGlowCard className="p-5 md:col-span-6 space-y-4">
          <div>
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              {isSports
                ? 'Sports Participation Details'
                : isInternal
                  ? 'Department Work Details'
                  : 'Application Details'}
            </h2>
            {isInternal ? (
              <>
                <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                  <strong className="text-[var(--text-primary)]">Work Description: </strong>
                  {request.workDescription ?? request.description}
                </p>
                <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                  <strong className="text-[var(--text-primary)]">Work Location: </strong>
                  {request.workLocation ?? request.venue}
                </p>
                <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                  <strong className="text-[var(--text-primary)]">Assigned Faculty: </strong>
                  {request.assignedFacultyName ?? 'BCA Faculty'}
                </p>
              </>
            ) : isSports ? (
              <>
                <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                  <strong className="text-[var(--text-primary)]">Location Type: </strong>
                  {sportsLocationLabel(request.sportsLocationType)}
                </p>
                <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                  <strong className="text-[var(--text-primary)]">Participation: </strong>
                  {request.participationType === 'team'
                    ? `Team (${request.teamName ?? 'College Team'} · Captain: ${request.teamCaptain ?? '—'})`
                    : 'Individual'}{' '}
                  · {request.representationLevel ?? 'College'}
                </p>
                {request.teamMemberIds && request.teamMemberIds.length > 0 && (
                  <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                    <strong className="text-[var(--text-primary)]">Team Members: </strong>
                    {request.teamMemberIds.join(', ')}
                  </p>
                )}
                <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                  <strong className="text-[var(--text-primary)]">Organizer: </strong>
                  {request.organizerName ?? request.organizer}
                  {request.coachName ? ` · Coach: ${request.coachName}` : ''}
                </p>
                <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                  <strong className="text-[var(--text-primary)]">Purpose: </strong>
                  {request.reason}
                </p>
              </>
            ) : (
              <>
                <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                  <strong className="text-[var(--text-primary)]">Reason: </strong>
                  {request.reason}
                </p>
                <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                  <strong className="text-[var(--text-primary)]">Event Overview: </strong>
                  {request.description}
                </p>
              </>
            )}
            {request.remarks && (
              <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                <strong className="text-[var(--text-primary)]">Remarks: </strong>
                {request.remarks}
              </p>
            )}
          </div>

          {!isInternal && !(isSports && !request.completionVerificationRequired && request.attachments.length === 0) ? (
            <div className="border-t border-[var(--border-hairline)] pt-4">
              <h3 className="text-xs font-semibold text-[var(--text-primary)]">
                Supporting Documents ({request.attachments.length})
              </h3>
              {request.attachments.length === 0 ? (
                <p className="mt-1.5 text-xs text-[var(--text-tertiary)]">
                  No pre-activity documents attached.
                </p>
              ) : (
                <div className="mt-2 space-y-2">
                  {request.attachments.map((att) => (
                    <div
                      key={att.id}
                      className="flex items-center justify-between rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3 py-2 text-xs"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <FileText className="h-3.5 w-3.5 shrink-0 text-[var(--text-secondary)]" />
                        <span className="truncate font-medium text-[var(--text-primary)]">
                          {att.name}
                        </span>
                      </div>
                      {att.downloadUrl ? (
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => void downloadAttachmentFile(att)}
                            className="inline-flex items-center gap-1 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-primary)] hover:border-[var(--border-strong)] cursor-pointer"
                          >
                            <Download className="h-3 w-3" /> Download
                          </button>
                          <a
                            href={att.downloadUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:underline"
                          >
                            <ExternalLink className="h-3 w-3" /> Open
                          </a>
                        </div>
                      ) : (
                        <span className="text-[11px] capitalize text-[var(--text-tertiary)]">
                          {att.type}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="border-t border-[var(--border-hairline)] pt-4">
              <p className="text-xs text-[var(--text-secondary)]">
                Documentation: <strong className="text-[var(--text-primary)]">Proof not required</strong>
              </p>
            </div>
          )}

          {history.length > 0 && (
            <div className="border-t border-[var(--border-hairline)] pt-4">
              <h3 className="text-xs font-semibold text-[var(--text-primary)] mb-2">
                Audit Events
              </h3>
              <div className="space-y-2">
                {history.map((h) => (
                  <div
                    key={h.id}
                    className="flex flex-col gap-0.5 sm:flex-row sm:items-center sm:justify-between text-[11px]"
                  >
                    <span className="text-[var(--text-secondary)]">
                      <strong className="text-[var(--text-primary)]">{h.reviewerName}</strong> ·{' '}
                      {h.action.replace('_', ' ')}
                    </span>
                    <span className="text-[var(--text-tertiary)] shrink-0">
                      {formatDateTime(h.timestamp)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </SurfaceGlowCard>
      </div>
    </PageTransition>
  );
}

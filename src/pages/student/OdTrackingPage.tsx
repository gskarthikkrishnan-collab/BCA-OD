import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  Building2,
  CheckCircle2,
  Download,
  ExternalLink,
  FileText,
  QrCode,
  Send,
  ShieldCheck,
  Trophy,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import {
  useApprovalHistory,
  useOdRequestDetail,
  useSubmitOdMutation,
  useSubmitSportsCompletionMutation,
  useVerifySportsCompletionMutation,
} from '@/hooks/useOdRequests';
import { useSystemSettings } from '@/hooks/useAdminData';
import { dataRepository } from '@/services/dataRepository';
import { getStatusMeta } from '@/lib/stateMachine';
import { sportsLocationLabel } from '@/lib/sportsOptions';
import {
  SPORTS_RESULTS,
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
import { AnimatedButton } from '@/components/ui/AnimatedButton';
import { FileUpload } from '@/components/ui/FileUpload';
import { FormInput } from '@/components/ui/FormInput';
import { MorphingButton, type MorphButtonStatus } from '@/components/ui/MorphingButton';
import { DashboardSkeleton } from '@/components/ui/LoadingSkeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import type {
  AttachmentRecord,
  CertificateAvailability,
  SportsResultType,
} from '@/types/domain';

const SPORTS_COMPLETION_DOC_CATEGORIES: { id: AttachmentRecord['type']; label: string }[] = [
  { id: 'certificate', label: 'Participation Cert' },
  { id: 'achievement', label: 'Achievement Cert' },
  { id: 'evidence', label: 'Attendance Proof' },
];

const EVENT_COMPLETION_DOC_CATEGORIES: { id: AttachmentRecord['type']; label: string }[] = [
  { id: 'certificate', label: 'Participation Cert' },
  { id: 'achievement', label: 'Winner / Merit' },
  { id: 'evidence', label: 'Attendance Proof' },
  { id: 'other', label: 'Other Proof' },
];

export function OdTrackingPage() {
  const { id } = useParams<{ id: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const completionSectionRef = useRef<HTMLDivElement>(null);
  const { user } = useAuth();
  const { showToast, updateToast } = useToast();
  const { data: request, isLoading } = useOdRequestDetail(id);
  const { data: history = [] } = useApprovalHistory(id);
  const { data: settings } = useSystemSettings();
  const submitMutation = useSubmitOdMutation();
  const completionMutation = useSubmitSportsCompletionMutation();
  const verifyCompletionMutation = useVerifySportsCompletionMutation();

  const [downloadStatus, setDownloadStatus] = useState<MorphButtonStatus>('idle');
  const [completionStatusBtn, setCompletionStatusBtn] = useState<MorphButtonStatus>('idle');

  const [certAvailabilityChoice, setCertAvailabilityChoice] = useState<
    CertificateAvailability | undefined
  >(undefined);
  const [sportsResultChoice, setSportsResultChoice] = useState<SportsResultType | undefined>(
    undefined,
  );
  const [sportsResultDetail, setSportsResultDetail] = useState('');
  const [completionNotes, setCompletionNotes] = useState('');
  const [completionFiles, setCompletionFiles] = useState<AttachmentRecord[]>([]);
  const [coordinatorReviewNote, setCoordinatorReviewNote] = useState('');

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
  const isRejected =
    request.status === 'rejected_by_faculty' || request.status === 'rejected_by_hod';

  const effectiveCertAvail =
    certAvailabilityChoice ??
    (request.certificateAvailability === 'not_sure' ? 'yes' : request.certificateAvailability);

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

  const handleSubmitCompletion = async () => {
    if (!user) return;
    setCompletionStatusBtn('loading');
    const toastId = showToast({
      variant: 'pending',
      title: 'Submitting completion verification...',
      description: displayTitle,
    });
    try {
      await completionMutation.mutateAsync({
        requestId: request.id,
        certificateAvailability: effectiveCertAvail,
        sportsResult: sportsResultChoice ?? request.sportsResult,
        sportsResultDetail: sportsResultDetail.trim() || undefined,
        completionNotes: completionNotes.trim() || undefined,
        completionAttachments: completionFiles,
      });
      setCompletionStatusBtn('success');
      updateToast(toastId, {
        variant: 'success',
        title: 'Completion proof submitted',
        description: 'Sent to Sports Coordinator for verification.',
      });
    } catch (err) {
      setCompletionStatusBtn('error');
      updateToast(toastId, {
        variant: 'error',
        title: 'Completion submission failed',
        description: err instanceof Error ? err.message : 'Unable to submit completion proof.',
      });
      setTimeout(() => setCompletionStatusBtn('idle'), 1400);
    }
  };

  const handleVerifyCompletion = async (decision: 'verify' | 'request_update') => {
    const toastId = showToast({
      variant: 'pending',
      title: decision === 'verify' ? 'Verifying participation...' : 'Requesting updated evidence...',
    });
    try {
      await verifyCompletionMutation.mutateAsync({
        requestId: request.id,
        decision,
        notes: coordinatorReviewNote.trim() || undefined,
      });
      updateToast(toastId, {
        variant: 'success',
        title: decision === 'verify' ? 'Participation Verified' : 'Update requested from student',
      });
      setCoordinatorReviewNote('');
    } catch (err) {
      updateToast(toastId, {
        variant: 'error',
        title: 'Action failed',
        description: err instanceof Error ? err.message : 'Unable to update verification.',
      });
    }
  };

  const showCompletionPanel =
    !isInternal &&
    isApproved &&
    (isSports ? Boolean(request.completionVerificationRequired) : request.completionVerificationRequired !== false);
  const canStudentSubmitCompletion =
    user?.uid === request.studentId && request.completionStatus !== 'verified';
  const canStaffVerifyCompletion =
    (user?.role === 'faculty' || user?.role === 'hod') &&
    user?.uid !== request.studentId &&
    request.completionStatus !== 'verified';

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

      {/* Post-Event / Post-Activity Participation Certificate & Completion Panel */}
      {showCompletionPanel && (
        <div id="completion" ref={completionSectionRef}>
          <SurfaceGlowCard
            tone={request.completionStatus === 'verified' ? 'approved' : 'pending'}
            className="p-4 sm:p-6 space-y-4"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
                  {request.completionStatus === 'verified' ? (
                    <CheckCircle2 className="h-4 w-4 text-[var(--status-approved)]" />
                  ) : (
                    <ShieldCheck className="h-4 w-4 text-[var(--status-pending)]" />
                  )}
                  <span>
                    {isSports
                      ? 'Post-Activity Completion Verification'
                      : 'Participation Certificate & Completion Proof'}
                  </span>
                </div>
                <p className="text-xs text-[var(--text-secondary)]">
                  {request.completionStatus === 'verified'
                    ? `Verified by ${request.completionVerifiedByName ?? (isSports ? 'Sports Coordinator' : 'Faculty / HOD')}${
                        request.sportsResult ? ` · Result: ${request.sportsResult}` : ''
                      }`
                    : request.completionStatus === 'submitted'
                      ? isSports
                        ? 'Evidence submitted and awaiting Sports Coordinator / Faculty confirmation.'
                        : 'Participation certificate uploaded and downloadable by Faculty / HOD.'
                      : isSports
                        ? 'Upload tournament participation proof or submit attendance verification details.'
                        : 'After attending the event, upload your participation certificate or completion proof here.'}
                </p>
              </div>
              <span
                className={cn(
                  'rounded-full border px-2.5 py-0.5 text-[11px] font-medium',
                  request.completionStatus === 'verified'
                    ? 'border-[var(--status-approved-border)] bg-[var(--status-approved-bg)] text-[var(--status-approved)]'
                    : 'border-[var(--status-pending-border)] bg-[var(--status-pending-bg)] text-[var(--status-pending)]',
                )}
              >
                {request.completionStatus === 'verified'
                  ? isSports
                    ? 'Participation Verified'
                    : 'Certificate Verified'
                  : request.completionStatus === 'submitted'
                    ? isSports
                      ? 'Awaiting Coordinator Verification'
                      : 'Certificate Submitted'
                    : isSports
                      ? 'Pending Completion'
                      : 'Certificate Pending'}
              </span>
            </div>

            {request.completionAttachments && request.completionAttachments.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-medium text-[var(--text-secondary)]">
                  {isSports ? 'Submitted Completion Documents' : 'Submitted Participation Certificates'}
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

            {request.completionNotes && (
              <p className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-inset)] p-3 text-xs text-[var(--text-secondary)]">
                <strong className="text-[var(--text-primary)]">Student Note: </strong>
                {request.completionNotes}
              </p>
            )}

            {request.completionReviewNotes && request.completionStatus !== 'verified' && (
              <p className="rounded-xl border border-[var(--status-rejected-border)] bg-[var(--status-rejected-bg)] p-3 text-xs text-[var(--status-rejected)]">
                <strong>Reviewer Note: </strong>
                {request.completionReviewNotes}
              </p>
            )}

            {canStudentSubmitCompletion && (
              <div className="space-y-4 border-t border-[var(--border-hairline)] pt-4">
                {isSports && request.certificateAvailability === 'not_sure' && (
                  <div className="space-y-2">
                    <p className="text-xs font-medium text-[var(--text-primary)]">
                      Did the organizer provide a participation certificate?
                    </p>
                    <div className="grid max-w-xs grid-cols-2 gap-2">
                      {(['yes', 'no'] as const).map((opt) => (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => setCertAvailabilityChoice(opt)}
                          className={cn(
                            'rounded-xl border py-2 text-xs font-medium cursor-pointer',
                            effectiveCertAvail === opt
                              ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[var(--accent-ink)]'
                              : 'border-[var(--border-hairline)] bg-[var(--bg-inset)] text-[var(--text-secondary)]',
                          )}
                        >
                          {opt === 'yes' ? 'Yes, Issued' : 'No Certificate'}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <AnimatePresence mode="wait">
                  <motion.div
                    key={effectiveCertAvail ?? 'default'}
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="space-y-3"
                  >
                    <p className="text-xs text-[var(--text-secondary)]">
                      {!isSports || effectiveCertAvail === 'yes'
                        ? 'Upload your official participation certificate (and optional achievement or attendance proof).'
                        : 'Upload alternative attendance proof or provide coordinator verification notes below.'}
                    </p>
                    <FileUpload
                      studentId={user?.uid ?? 'student'}
                      draftRequestId={`${request.id}_completion`}
                      attachments={completionFiles}
                      onChange={setCompletionFiles}
                      maxSizeMb={settings?.maxUploadSizeMb ?? 5}
                      categories={
                        isSports
                          ? SPORTS_COMPLETION_DOC_CATEGORIES
                          : EVENT_COMPLETION_DOC_CATEGORIES
                      }
                    />
                  </motion.div>
                </AnimatePresence>

                {/* Optional Result & Achievement Selection for Sports OD */}
                {isSports && (
                  <div className="space-y-2 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-inset)] p-3.5">
                    <p className="text-xs font-medium text-[var(--text-primary)]">
                      Result Information <span className="text-[var(--text-tertiary)]">(Optional)</span>
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {SPORTS_RESULTS.map((resOpt) => {
                        const active = sportsResultChoice === resOpt;
                        return (
                          <button
                            key={resOpt}
                            type="button"
                            onClick={() =>
                              setSportsResultChoice(active ? undefined : resOpt)
                            }
                            className={cn(
                              'min-h-[34px] rounded-full border px-3 py-1.5 text-[11px] font-medium cursor-pointer transition-colors',
                              active
                                ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[var(--accent-ink)]'
                                : 'border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-secondary)]',
                            )}
                          >
                            {resOpt}
                          </button>
                        );
                      })}
                    </div>
                    {sportsResultChoice === 'Other result' && (
                      <FormInput
                        label="Result Detail"
                        placeholder="e.g. Quarter-finalist / Best Bowler"
                        value={sportsResultDetail}
                        onChange={(e) => setSportsResultDetail(e.target.value)}
                      />
                    )}
                    <p className="text-[11px] text-[var(--text-tertiary)]">
                      Winning or an achievement certificate is not required to validate participation.
                    </p>
                  </div>
                )}

                <FormInput
                  label={isSports ? 'Completion / Attendance Note' : 'Participation Remarks'}
                  hint={
                    isSports && effectiveCertAvail === 'no'
                      ? 'Required if no file uploaded'
                      : 'Optional'
                  }
                  placeholder={
                    isSports
                      ? 'Match attendance details, coordinator presence, or remarks...'
                      : 'Event takeaways, team position, or coordinator notes...'
                  }
                  value={completionNotes}
                  onChange={(e) => setCompletionNotes(e.target.value)}
                />

                <div className="sm:w-72">
                  <MorphingButton
                    status={completionStatusBtn}
                    idleLabel={
                      isSports
                        ? 'Submit Completion Evidence'
                        : 'Submit Participation Certificate'
                    }
                    loadingLabel="Submitting..."
                    successLabel="Certificate Submitted"
                    onClick={handleSubmitCompletion}
                  />
                </div>
              </div>
            )}

            {canStaffVerifyCompletion && (
              <div className="space-y-3 border-t border-[var(--border-hairline)] pt-4">
                <FormInput
                  label="Staff / Coordinator Verification Note"
                  hint="Required if requesting an update"
                  placeholder="Confirm certificate authenticity or attendance..."
                  value={coordinatorReviewNote}
                  onChange={(e) => setCoordinatorReviewNote(e.target.value)}
                />
                <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
                  <AnimatedButton
                    variant="primary"
                    size="sm"
                    className="w-full sm:w-auto h-10 sm:h-8"
                    onClick={() => void handleVerifyCompletion('verify')}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>
                      {isSports ? 'Verify Participation' : 'Verify Certificate'}
                    </span>
                  </AnimatedButton>
                  <AnimatedButton
                    variant="secondary"
                    size="sm"
                    className="w-full sm:w-auto h-10 sm:h-8"
                    onClick={() => void handleVerifyCompletion('request_update')}
                  >
                    <span>Request Updated Proof</span>
                  </AnimatedButton>
                </div>
              </div>
            )}
          </SurfaceGlowCard>
        </div>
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

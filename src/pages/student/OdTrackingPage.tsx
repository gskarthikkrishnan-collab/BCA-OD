import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Download, ExternalLink, FileText, QrCode, Send } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { useApprovalHistory, useOdRequestDetail, useSubmitOdMutation } from '@/hooks/useOdRequests';
import { dataRepository } from '@/services/dataRepository';
import { getStatusMeta } from '@/lib/stateMachine';
import { calculateOdDays, durationLabel, formatDateRange, formatDateTime } from '@/lib/utils';
import { PageTransition } from '@/components/layout/PageTransition';
import { SurfaceGlowCard } from '@/components/ui/SurfaceGlowCard';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { ApprovalTimeline } from '@/components/od/ApprovalTimeline';
import { AnimatedButton } from '@/components/ui/AnimatedButton';
import { MorphingButton, type MorphButtonStatus } from '@/components/ui/MorphingButton';
import { DashboardSkeleton } from '@/components/ui/LoadingSkeleton';
import { EmptyState } from '@/components/ui/EmptyState';

export function OdTrackingPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { showToast, updateToast } = useToast();
  const { data: request, isLoading } = useOdRequestDetail(id);
  const { data: history = [] } = useApprovalHistory(id);
  const submitMutation = useSubmitOdMutation();
  const [downloadStatus, setDownloadStatus] = useState<MorphButtonStatus>('idle');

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
  const days = calculateOdDays(request.odStartDate, request.odEndDate, request.durationType);
  const isApproved = request.status === 'approved';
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
        payload: {
          eventName: request.eventName,
          eventCategory: request.eventCategory,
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

  return (
    <PageTransition className="space-y-5">
      <button
        type="button"
        onClick={() => navigate(-1)}
        className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        <span>Back</span>
      </button>

      {/* Main Status Card with Reference 2 aura */}
      <SurfaceGlowCard
        tone={isApproved ? 'approved' : isRejected ? 'rejected' : 'pending'}
        className="p-5 sm:p-6"
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md bg-[var(--bg-elevated)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]">
                {request.eventCategory}
              </span>
              {request.approvalRef && (
                <span className="font-mono text-xs font-medium text-[var(--text-primary)]">
                  {request.approvalRef}
                </span>
              )}
            </div>
            <h1 className="mt-2 text-xl font-semibold tracking-tight text-[var(--text-primary)]">
              {request.eventName}
            </h1>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">{meta.description}</p>
          </div>
          <StatusBadge status={request.status} />
        </div>

        {/* Key Metadata Inset */}
        <div className="mt-5 grid gap-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-inset)] p-4 text-xs sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <span className="text-[var(--text-secondary)]">Student</span>
            <p className="mt-0.5 font-medium text-[var(--text-primary)]">
              {request.studentSnapshot.name} ({request.studentSnapshot.registerNumber})
            </p>
          </div>
          <div>
            <span className="text-[var(--text-secondary)]">Organizer & Venue</span>
            <p className="mt-0.5 font-medium text-[var(--text-primary)]">
              {request.organizer} · {request.venue}
            </p>
          </div>
          <div>
            <span className="text-[var(--text-secondary)]">Requested OD Dates</span>
            <p className="mt-0.5 font-medium text-[var(--text-primary)]">
              {formatDateRange(request.odStartDate, request.odEndDate)} ({days}{' '}
              {days === 1 ? 'day' : 'days'})
            </p>
          </div>
          <div>
            <span className="text-[var(--text-secondary)]">Duration & Schedule</span>
            <p className="mt-0.5 font-medium text-[var(--text-primary)]">
              {durationLabel(request.durationType)} · {request.startTime}–{request.endTime}
            </p>
          </div>
        </div>

        {isRejected && request.rejectionReason && (
          <div className="mt-4 rounded-2xl border border-[var(--status-rejected-border)] bg-[var(--status-rejected-bg)] p-4 text-xs text-[var(--status-rejected)]">
            <p className="font-semibold">
              Declined during{' '}
              {request.status === 'rejected_by_faculty' ? 'Faculty Advisor' : 'HOD'} review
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
            <AnimatedButton variant="primary" onClick={handleSubmitDraft}>
              <Send className="h-4 w-4" />
              <span>Submit Draft for Faculty Review</span>
            </AnimatedButton>
          </div>
        )}
      </SurfaceGlowCard>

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
              Application Details
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
              <strong className="text-[var(--text-primary)]">Reason: </strong>
              {request.reason}
            </p>
            <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
              <strong className="text-[var(--text-primary)]">Event Overview: </strong>
              {request.description}
            </p>
            {request.remarks && (
              <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                <strong className="text-[var(--text-primary)]">Remarks: </strong>
                {request.remarks}
              </p>
            )}
          </div>

          <div className="border-t border-[var(--border-hairline)] pt-4">
            <h3 className="text-xs font-semibold text-[var(--text-primary)]">
              Supporting Documents ({request.attachments.length})
            </h3>
            {request.attachments.length === 0 ? (
              <p className="mt-1.5 text-xs text-[var(--text-tertiary)]">
                No documents attached.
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
                      <a
                        href={att.downloadUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--text-primary)] hover:underline"
                      >
                        <Download className="h-3 w-3" /> Open
                      </a>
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

          {history.length > 0 && (
            <div className="border-t border-[var(--border-hairline)] pt-4">
              <h3 className="text-xs font-semibold text-[var(--text-primary)] mb-2">
                Audit Events
              </h3>
              <div className="space-y-2">
                {history.map((h) => (
                  <div key={h.id} className="flex items-center justify-between text-[11px]">
                    <span className="text-[var(--text-secondary)]">
                      <strong className="text-[var(--text-primary)]">{h.reviewerName}</strong> ·{' '}
                      {h.action}
                    </span>
                    <span className="text-[var(--text-tertiary)]">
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

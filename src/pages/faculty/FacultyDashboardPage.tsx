import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import { Check, CheckCircle2, CheckSquare, FileSpreadsheet, QrCode, Search, X } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { useOdRequests, useReviewOdMutation } from '@/hooks/useOdRequests';
import { SPRING_SNAPPY, staggerContainer, staggerItem } from '@/lib/motion';
import { cn } from '@/lib/utils';
import { PageTransition } from '@/components/layout/PageTransition';
import { SurfaceGlowCard } from '@/components/ui/SurfaceGlowCard';
import { RequestCard } from '@/components/od/RequestCard';
import { CompletionModal } from '@/components/od/CompletionModal';
import { AnimatedButton } from '@/components/ui/AnimatedButton';
import { ConfirmationDialog } from '@/components/ui/ConfirmationDialog';
import { DashboardSkeleton } from '@/components/ui/LoadingSkeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import type { OdRequest } from '@/types/domain';

type QueueTab = 'pending' | 'partially_approved' | 'history';

export function FacultyDashboardPage() {
  const { user } = useAuth();
  const { showToast, updateToast } = useToast();
  const navigate = useNavigate();
  const { data: requests = [], isLoading } = useOdRequests();
  const reviewMutation = useReviewOdMutation();

  const [tab, setTab] = useState<QueueTab>('pending');
  const [search, setSearch] = useState('');
  const [sectionFilter, setSectionFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState('');

  const [dialogTarget, setDialogTarget] = useState<{
    request: OdRequest;
    decision: 'approve' | 'reject';
  } | null>(null);
  const [completionTarget, setCompletionTarget] = useState<OdRequest | null>(null);
  const hasApprovalAccess = user?.role !== 'faculty' || user?.canApprove !== false;

  const pendingQueue = useMemo(
    () =>
      requests.filter(
        (r) =>
          r.status === 'pending_coordinator' ||
          r.status === 'pending_faculty' ||
          r.status === 'pending_hod',
      ),
    [requests],
  );
  const partiallyApprovedQueue = useMemo(
    () => requests.filter((r) => r.status === 'partially_approved'),
    [requests],
  );
  const reviewedHistory = useMemo(
    () =>
      requests.filter(
        (r) =>
          r.status === 'approved' ||
          r.status === 'rejected_by_faculty' ||
          r.status === 'rejected_by_hod',
      ),
    [requests],
  );

  const sections = useMemo(() => {
    const set = new Set(requests.map((r) => r.studentSnapshot.section));
    return ['all', ...Array.from(set).sort()];
  }, [requests]);

  const activeList = useMemo(() => {
    const base =
      tab === 'pending'
        ? pendingQueue
        : tab === 'partially_approved'
          ? partiallyApprovedQueue
          : reviewedHistory;
    const q = search.trim().toLowerCase();
    return base.filter((req) => {
      if (sectionFilter !== 'all' && req.studentSnapshot.section !== sectionFilter) return false;
      if (dateFilter && req.odStartDate !== dateFilter) return false;
      if (!q) return true;
      return (
        req.eventName.toLowerCase().includes(q) ||
        (req.workTitle ?? '').toLowerCase().includes(q) ||
        (req.activityName ?? '').toLowerCase().includes(q) ||
        (req.sportName ?? '').toLowerCase().includes(q) ||
        (req.representationLevel ?? '').toLowerCase().includes(q) ||
        (req.internalWorkType ?? '').toLowerCase().includes(q) ||
        (req.workLocation ?? '').toLowerCase().includes(q) ||
        (req.assignedFacultyName ?? '').toLowerCase().includes(q) ||
        (req.sportsCoordinatorName ?? '').toLowerCase().includes(q) ||
        req.studentSnapshot.name.toLowerCase().includes(q) ||
        req.studentSnapshot.registerNumber.toLowerCase().includes(q)
      );
    });
  }, [tab, pendingQueue, partiallyApprovedQueue, reviewedHistory, sectionFilter, dateFilter, search]);

  if (isLoading || !user) return <DashboardSkeleton />;

  const handleConfirmDecision = async (comments?: string) => {
    if (!dialogTarget) return;
    const { request, decision } = dialogTarget;
    const toastId = showToast({
      variant: 'pending',
      title: decision === 'approve' ? 'Granting initial approval...' : 'Recording rejection...',
      description: request.studentSnapshot.name,
    });
    try {
      const updated = await reviewMutation.mutateAsync({
        requestId: request.id,
        decision,
        comments,
      });
      updateToast(toastId, {
        variant: 'success',
        title:
          decision === 'approve'
            ? updated.status === 'partially_approved'
              ? 'Partially Approved · Awaiting Event Completion'
              : 'Stage Verified'
            : 'Request declined',
        description: `${request.studentSnapshot.name} · ${request.eventName}`,
      });
    } catch (err) {
      updateToast(toastId, {
        variant: 'error',
        title: 'Action failed',
        description: err instanceof Error ? err.message : 'Unable to review request.',
      });
      throw err;
    }
  };

  return (
    <PageTransition className="space-y-5 sm:space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="text-xs font-medium text-[var(--text-secondary)]">
            Faculty / Staff Advisor Workspace
          </p>
          <h1 className="mt-0.5 text-xl sm:text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
            {user.name}
          </h1>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            {user.departmentName ?? user.departmentCode} · Advisee OD Queue
          </p>
        </div>

        <div className="flex flex-col gap-2.5 sm:items-end">
          <div className="grid grid-cols-2 gap-2.5 w-full sm:w-auto">
            <SurfaceGlowCard tone={pendingQueue.length > 0 ? 'pending' : 'neutral'} className="px-4 py-2.5 text-center">
              <p className="text-[11px] text-[var(--text-secondary)]">Awaiting Review</p>
              <p className="text-lg font-semibold tabular-nums text-[var(--text-primary)]">
                {pendingQueue.length}
              </p>
            </SurfaceGlowCard>
            <SurfaceGlowCard className="px-4 py-2.5 text-center">
              <p className="text-[11px] text-[var(--text-secondary)]">Reviewed</p>
              <p className="text-lg font-semibold tabular-nums text-[var(--text-primary)]">
                {reviewedHistory.length}
              </p>
            </SurfaceGlowCard>
          </div>
          <div className="flex flex-wrap gap-2">
            <AnimatedButton
              variant="secondary"
              size="sm"
              onClick={() => navigate('/scan')}
              className="flex-1 sm:flex-none"
            >
              <QrCode className="h-3.5 w-3.5" />
              <span>Scan QR</span>
            </AnimatedButton>
            <AnimatedButton
              variant="primary"
              size="sm"
              onClick={() => navigate('/reports')}
              className="flex-1 sm:flex-none"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              <span>Report Builder</span>
            </AnimatedButton>
          </div>
        </div>
      </div>

      {/* Approval Access Warning */}
      {!hasApprovalAccess && (
        <SurfaceGlowCard tone="pending" className="p-3.5 text-xs text-[var(--text-primary)]">
          <p className="font-semibold">Approval access not granted</p>
          <p className="mt-0.5 text-[var(--text-secondary)]">
            Your HOD has disabled OD approval access for your account. You can view requests and reports, but cannot approve, reject, or complete ODs until approval access is granted.
          </p>
        </SurfaceGlowCard>
      )}

      {/* Tabs + Filters */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="grid w-full grid-cols-3 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-card)] p-1 sm:inline-flex sm:w-auto">
          {(
            [
              { id: 'pending', label: `Pending (${pendingQueue.length})` },
              { id: 'partially_approved', label: `Partial (${partiallyApprovedQueue.length})` },
              { id: 'history', label: `Completed (${reviewedHistory.length})` },
            ] as const
          ).map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={cn(
                  'relative rounded-full px-4 py-2 sm:py-1.5 text-xs font-medium cursor-pointer text-center',
                  active ? 'text-[var(--text-primary)]' : 'text-[var(--text-secondary)]',
                )}
              >
                {active && (
                  <motion.span
                    layoutId="faculty-tab-pill"
                    transition={SPRING_SNAPPY}
                    className="absolute inset-0 rounded-full bg-[var(--bg-elevated)] border border-[var(--border-hairline)]"
                  />
                )}
                <span className="relative z-10">{item.label}</span>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
          <div className="relative col-span-2 min-w-0 sm:w-52">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-tertiary)]" />
            <input
              type="search"
              placeholder="Student, reg no, event..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-10 sm:h-9 w-full rounded-full border border-[var(--border-hairline)] bg-[var(--bg-card)] pl-8 pr-3 text-base sm:text-xs text-[var(--text-primary)] focus:border-[var(--border-strong)] focus:outline-none"
            />
          </div>

          <select
            aria-label="Filter by section"
            value={sectionFilter}
            onChange={(e) => setSectionFilter(e.target.value)}
            className="h-10 sm:h-9 min-w-0 w-full sm:w-auto rounded-full border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 text-base sm:text-xs font-medium text-[var(--text-primary)] cursor-pointer"
          >
            {sections.map((sec) => (
              <option key={sec} value={sec}>
                {sec === 'all' ? 'All Sections' : `Section ${sec}`}
              </option>
            ))}
          </select>

          <input
            type="date"
            aria-label="Filter by OD start date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            className="h-10 sm:h-9 min-w-0 w-full sm:w-auto rounded-full border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 text-base sm:text-xs text-[var(--text-primary)]"
          />
        </div>
      </div>

      {activeList.length === 0 ? (
        <EmptyState
          icon={CheckSquare}
          title={tab === 'pending' ? 'No pending advisor reviews' : 'No reviewed applications match'}
          description={
            tab === 'pending'
              ? 'All assigned student On-Duty applications have been processed.'
              : 'Adjust your search or section filters to view past decisions.'
          }
        />
      ) : (
        <motion.div
          variants={staggerContainer}
          initial="hidden"
          animate="visible"
          className="space-y-3"
        >
          {activeList.map((req) => (
            <motion.div key={req.id} variants={staggerItem}>
              <RequestCard
                request={req}
                showStudent
                onTrack={(r) => navigate(`/requests/${r.id}`)}
                footerActions={
                  !hasApprovalAccess ? undefined : (
                    req.status === 'pending_coordinator' ||
                    req.status === 'pending_faculty' ||
                    req.status === 'pending_hod' ? (
                      <>
                        <AnimatedButton
                          variant="danger"
                          size="sm"
                          className="flex-1 h-9 sm:h-8 sm:flex-none"
                          onClick={() => setDialogTarget({ request: req, decision: 'reject' })}
                        >
                          <X className="h-3.5 w-3.5" />
                          <span>Reject</span>
                        </AnimatedButton>
                        <AnimatedButton
                          variant="primary"
                          size="sm"
                          className="flex-1 h-9 sm:h-8 sm:flex-none"
                          onClick={() => setDialogTarget({ request: req, decision: 'approve' })}
                        >
                          <Check className="h-3.5 w-3.5" />
                          <span>
                            {req.status === 'pending_coordinator' ? 'Verify Activity' : 'Approve (Initial)'}
                          </span>
                        </AnimatedButton>
                      </>
                    ) : req.status === 'partially_approved' ? (
                      <AnimatedButton
                        variant="primary"
                        size="sm"
                        className="flex-1 h-9 sm:h-8 sm:flex-none"
                        onClick={() => setCompletionTarget(req)}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>Complete OD</span>
                      </AnimatedButton>
                    ) : undefined
                  )
                }
              />
            </motion.div>
          ))}
        </motion.div>
      )}

      <CompletionModal
        open={Boolean(completionTarget)}
        onClose={() => setCompletionTarget(null)}
        requests={completionTarget ? [completionTarget] : []}
      />

      <ConfirmationDialog
        open={Boolean(dialogTarget)}
        onClose={() => setDialogTarget(null)}
        title={
          dialogTarget?.decision === 'approve'
            ? 'Grant Initial Approval'
            : 'Decline OD Application'
        }
        description={
          dialogTarget
            ? dialogTarget.request.odType === 'internal_department_work'
              ? `${dialogTarget.request.studentSnapshot.name} (${dialogTarget.request.studentSnapshot.registerNumber}) · ${dialogTarget.request.workTitle ?? dialogTarget.request.eventName}. Status will move to Partially Approved until event completion is confirmed.`
              : `${dialogTarget.request.studentSnapshot.name} (${dialogTarget.request.studentSnapshot.registerNumber}) · ${dialogTarget.request.eventName}. Status will move to Partially Approved (Awaiting Event Completion Confirmation).`
            : ''
        }
        confirmLabel={
          dialogTarget?.decision === 'approve' ? 'Approve (Partially)' : 'Confirm Rejection'
        }
        tone={dialogTarget?.decision === 'approve' ? 'approve' : 'reject'}
        requireReason={dialogTarget?.decision === 'reject'}
        reasonLabel={dialogTarget?.decision === 'approve' ? 'Approval Comments' : 'Rejection Reason'}
        reasonPlaceholder={
          dialogTarget?.decision === 'approve'
            ? 'Optional comment before issuing QR-verified OD pass...'
            : 'Specify why this OD application cannot be approved...'
        }
        onConfirm={handleConfirmDecision}
      />
    </PageTransition>
  );
}

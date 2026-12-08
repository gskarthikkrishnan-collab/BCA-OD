import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import { Check, FileSpreadsheet, QrCode, Search, ShieldCheck, X } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { useOdRequests, useReviewOdMutation } from '@/hooks/useOdRequests';
import { calculateOdDays } from '@/lib/utils';
import { SPRING_SNAPPY, staggerContainer, staggerItem } from '@/lib/motion';
import { cn } from '@/lib/utils';
import { PageTransition } from '@/components/layout/PageTransition';
import { SurfaceGlowCard } from '@/components/ui/SurfaceGlowCard';
import { RequestCard } from '@/components/od/RequestCard';
import { AnimatedButton } from '@/components/ui/AnimatedButton';
import { ConfirmationDialog } from '@/components/ui/ConfirmationDialog';
import { DashboardSkeleton } from '@/components/ui/LoadingSkeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import type { OdRequest } from '@/types/domain';

type HodTab = 'pending_hod' | 'approved' | 'all';

export function HodDashboardPage() {
  const { user } = useAuth();
  const { showToast, updateToast } = useToast();
  const navigate = useNavigate();
  const { data: requests = [], isLoading } = useOdRequests();
  const reviewMutation = useReviewOdMutation();

  const [tab, setTab] = useState<HodTab>('pending_hod');
  const [search, setSearch] = useState('');
  const [dialogTarget, setDialogTarget] = useState<{
    request: OdRequest;
    decision: 'approve' | 'reject';
  } | null>(null);

  const pendingHod = useMemo(
    () =>
      requests.filter(
        (r) =>
          r.status === 'pending_coordinator' ||
          r.status === 'pending_faculty' ||
          r.status === 'pending_hod',
      ),
    [requests],
  );
  const approvedDept = useMemo(
    () => requests.filter((r) => r.status === 'approved'),
    [requests],
  );
  const totalApprovedDays = useMemo(
    () =>
      approvedDept.reduce(
        (sum, r) => sum + calculateOdDays(r.odStartDate, r.odEndDate, r.durationType),
        0,
      ),
    [approvedDept],
  );

  const filteredList = useMemo(() => {
    const base =
      tab === 'pending_hod'
        ? pendingHod
        : tab === 'approved'
          ? approvedDept
          : requests.filter((r) => r.status !== 'draft');
    const q = search.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (r) =>
        r.eventName.toLowerCase().includes(q) ||
        (r.workTitle ?? '').toLowerCase().includes(q) ||
        (r.activityName ?? '').toLowerCase().includes(q) ||
        (r.sportName ?? '').toLowerCase().includes(q) ||
        (r.representationLevel ?? '').toLowerCase().includes(q) ||
        (r.internalWorkType ?? '').toLowerCase().includes(q) ||
        (r.assignedFacultyName ?? '').toLowerCase().includes(q) ||
        (r.sportsCoordinatorName ?? '').toLowerCase().includes(q) ||
        r.studentSnapshot.name.toLowerCase().includes(q) ||
        r.studentSnapshot.registerNumber.toLowerCase().includes(q),
    );
  }, [tab, pendingHod, approvedDept, requests, search]);

  if (isLoading || !user) return <DashboardSkeleton />;

  const handleConfirmDecision = async (comments?: string) => {
    if (!dialogTarget) return;
    const { request, decision } = dialogTarget;
    const toastId = showToast({
      variant: 'pending',
      title: decision === 'approve' ? 'Finalizing official OD...' : 'Declining request...',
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
        title: decision === 'approve' ? 'Official OD Approved' : 'OD Declined by HOD',
        description: updated.approvalRef
          ? `${updated.approvalRef} · ${request.studentSnapshot.name}`
          : request.eventName,
      });
    } catch (err) {
      updateToast(toastId, {
        variant: 'error',
        title: 'Approval error',
        description: err instanceof Error ? err.message : 'Could not update request.',
      });
      throw err;
    }
  };

  return (
    <PageTransition className="space-y-5 sm:space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="text-xs font-medium text-[var(--text-secondary)]">
            Head of Department Portal · {user.departmentCode}
          </p>
          <h1 className="mt-0.5 text-xl sm:text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
            {user.name}
          </h1>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            {user.departmentName ?? user.departmentCode}
          </p>
        </div>

        <div className="flex flex-wrap gap-2 w-full sm:w-auto">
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
            <span>Department Reports</span>
          </AnimatedButton>
        </div>
      </div>

      {/* Department Compact Summary */}
      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        <SurfaceGlowCard tone={pendingHod.length > 0 ? 'pending' : 'neutral'} className="p-3 sm:p-4">
          <p className="text-[11px] font-medium text-[var(--text-secondary)]">Pending</p>
          <p className="mt-0.5 sm:mt-1 text-lg sm:text-xl font-semibold tabular-nums text-[var(--text-primary)]">
            {pendingHod.length}
          </p>
        </SurfaceGlowCard>
        <SurfaceGlowCard tone={approvedDept.length > 0 ? 'approved' : 'neutral'} className="p-3 sm:p-4">
          <p className="text-[11px] font-medium text-[var(--text-secondary)]">Approved</p>
          <p className="mt-0.5 sm:mt-1 text-lg sm:text-xl font-semibold tabular-nums text-[var(--text-primary)]">
            {approvedDept.length}
          </p>
        </SurfaceGlowCard>
        <SurfaceGlowCard className="p-3 sm:p-4">
          <p className="text-[11px] font-medium text-[var(--text-secondary)]">OD Days</p>
          <p className="mt-0.5 sm:mt-1 text-lg sm:text-xl font-semibold tabular-nums text-[var(--text-primary)]">
            {totalApprovedDays}
          </p>
        </SurfaceGlowCard>
      </div>

      {/* Tabs + Search */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="grid w-full grid-cols-3 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-card)] p-1 sm:inline-flex sm:w-auto">
          {(
            [
              { id: 'pending_hod', label: `Pending (${pendingHod.length})` },
              { id: 'approved', label: `Approved (${approvedDept.length})` },
              { id: 'all', label: 'Dept All' },
            ] as const
          ).map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={cn(
                  'relative shrink-0 rounded-full px-2 sm:px-3.5 py-2 sm:py-1.5 text-xs font-medium cursor-pointer text-center',
                  active ? 'text-[var(--text-primary)]' : 'text-[var(--text-secondary)]',
                )}
              >
                {active && (
                  <motion.span
                    layoutId="hod-tab-pill"
                    transition={SPRING_SNAPPY}
                    className="absolute inset-0 rounded-full bg-[var(--bg-elevated)] border border-[var(--border-hairline)]"
                  />
                )}
                <span className="relative z-10">{item.label}</span>
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-tertiary)]" />
          <input
            type="search"
            placeholder="Filter student, reg no, event..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-10 sm:h-9 w-full rounded-full border border-[var(--border-hairline)] bg-[var(--bg-card)] pl-8 pr-3 text-base sm:text-xs text-[var(--text-primary)] focus:border-[var(--border-strong)] focus:outline-none"
          />
        </div>
      </div>

      {filteredList.length === 0 ? (
        <EmptyState
          icon={ShieldCheck}
          title="No applications in this queue"
          description="Student On-Duty requests awaiting Faculty or HOD review appear here."
        />
      ) : (
        <motion.div
          variants={staggerContainer}
          initial="hidden"
          animate="visible"
          className="space-y-3"
        >
          {filteredList.map((req) => (
            <motion.div key={req.id} variants={staggerItem}>
              <RequestCard
                request={req}
                showStudent
                onTrack={(r) => navigate(`/requests/${r.id}`)}
                footerActions={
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
                          {req.status === 'pending_coordinator' ? 'Verify Activity' : 'Approve OD'}
                        </span>
                      </AnimatedButton>
                    </>
                  ) : undefined
                }
              />
            </motion.div>
          ))}
        </motion.div>
      )}

      <ConfirmationDialog
        open={Boolean(dialogTarget)}
        onClose={() => setDialogTarget(null)}
        title={
          dialogTarget?.decision === 'approve'
            ? 'Approve On-Duty Request'
            : 'Decline Application'
        }
        description={
          dialogTarget
            ? dialogTarget.request.odType === 'internal_department_work'
              ? `${dialogTarget.request.studentSnapshot.name} (${dialogTarget.request.studentSnapshot.registerNumber}) · ${dialogTarget.request.workTitle ?? dialogTarget.request.eventName} (${dialogTarget.request.assignedFacultyName ?? 'BCA Faculty'})`
              : `${dialogTarget.request.studentSnapshot.name} (${dialogTarget.request.studentSnapshot.registerNumber}) · ${dialogTarget.request.eventName}`
            : ''
        }
        confirmLabel={
          dialogTarget?.decision === 'approve' ? 'Issue Official OD' : 'Confirm Rejection'
        }
        tone={dialogTarget?.decision === 'approve' ? 'approve' : 'reject'}
        requireReason={dialogTarget?.decision === 'reject'}
        reasonLabel={dialogTarget?.decision === 'approve' ? 'HOD Remarks' : 'Rejection Reason'}
        reasonPlaceholder={
          dialogTarget?.decision === 'approve'
            ? 'Optional final remark before issuing QR-verified OD pass...'
            : 'State departmental reason for declining...'
        }
        onConfirm={handleConfirmDecision}
      />
    </PageTransition>
  );
}

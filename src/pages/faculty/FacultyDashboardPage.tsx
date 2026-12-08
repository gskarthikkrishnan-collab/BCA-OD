import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import { Check, CheckSquare, QrCode, Search, X } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { useOdRequests, useReviewOdMutation } from '@/hooks/useOdRequests';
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

type QueueTab = 'pending' | 'history';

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

  const pendingQueue = useMemo(
    () => requests.filter((r) => r.status === 'pending_faculty'),
    [requests],
  );
  const reviewedHistory = useMemo(
    () => requests.filter((r) => r.status !== 'pending_faculty' && r.status !== 'draft'),
    [requests],
  );

  const sections = useMemo(() => {
    const set = new Set(requests.map((r) => r.studentSnapshot.section));
    return ['all', ...Array.from(set).sort()];
  }, [requests]);

  const activeList = useMemo(() => {
    const base = tab === 'pending' ? pendingQueue : reviewedHistory;
    const q = search.trim().toLowerCase();
    return base.filter((req) => {
      if (sectionFilter !== 'all' && req.studentSnapshot.section !== sectionFilter) return false;
      if (dateFilter && req.odStartDate !== dateFilter) return false;
      if (!q) return true;
      return (
        req.eventName.toLowerCase().includes(q) ||
        req.studentSnapshot.name.toLowerCase().includes(q) ||
        req.studentSnapshot.registerNumber.toLowerCase().includes(q)
      );
    });
  }, [tab, pendingQueue, reviewedHistory, sectionFilter, dateFilter, search]);

  if (isLoading || !user) return <DashboardSkeleton />;

  const handleConfirmDecision = async (comments?: string) => {
    if (!dialogTarget) return;
    const { request, decision } = dialogTarget;
    const toastId = showToast({
      variant: 'pending',
      title: decision === 'approve' ? 'Recommending to HOD...' : 'Recording rejection...',
      description: request.studentSnapshot.name,
    });
    try {
      await reviewMutation.mutateAsync({
        requestId: request.id,
        decision,
        comments,
      });
      updateToast(toastId, {
        variant: 'success',
        title: decision === 'approve' ? 'Forwarded to HOD' : 'Request declined',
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
          <AnimatedButton
            variant="secondary"
            size="sm"
            onClick={() => navigate('/scan')}
            className="w-full sm:w-auto"
          >
            <QrCode className="h-3.5 w-3.5" />
            <span>Scan OD QR Pass</span>
          </AnimatedButton>
        </div>
      </div>

      {/* Tabs + Filters */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="inline-flex rounded-full border border-[var(--border-hairline)] bg-[var(--bg-card)] p-1 self-start">
          {(
            [
              { id: 'pending', label: `Pending (${pendingQueue.length})` },
              { id: 'history', label: `History (${reviewedHistory.length})` },
            ] as const
          ).map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={cn(
                  'relative rounded-full px-4 py-1.5 text-xs font-medium cursor-pointer',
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
              className="h-9 w-full rounded-full border border-[var(--border-hairline)] bg-[var(--bg-card)] pl-8 pr-3 text-xs text-[var(--text-primary)] focus:border-[var(--border-strong)] focus:outline-none"
            />
          </div>

          <select
            aria-label="Filter by section"
            value={sectionFilter}
            onChange={(e) => setSectionFilter(e.target.value)}
            className="h-9 min-w-0 w-full sm:w-auto rounded-full border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 text-xs font-medium text-[var(--text-primary)] cursor-pointer"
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
            className="h-9 min-w-0 w-full sm:w-auto rounded-full border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 text-xs text-[var(--text-primary)]"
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
                  req.status === 'pending_faculty' ? (
                    <>
                      <AnimatedButton
                        variant="danger"
                        size="sm"
                        onClick={() => setDialogTarget({ request: req, decision: 'reject' })}
                      >
                        <X className="h-3.5 w-3.5" />
                        <span>Reject</span>
                      </AnimatedButton>
                      <AnimatedButton
                        variant="primary"
                        size="sm"
                        onClick={() => setDialogTarget({ request: req, decision: 'approve' })}
                      >
                        <Check className="h-3.5 w-3.5" />
                        <span>Recommend & Forward</span>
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
            ? 'Recommend & Forward to HOD'
            : 'Decline OD Application'
        }
        description={
          dialogTarget
            ? `${dialogTarget.request.studentSnapshot.name} (${dialogTarget.request.studentSnapshot.registerNumber}) · ${dialogTarget.request.eventName}`
            : ''
        }
        confirmLabel={
          dialogTarget?.decision === 'approve' ? 'Forward to HOD' : 'Confirm Rejection'
        }
        tone={dialogTarget?.decision === 'approve' ? 'approve' : 'reject'}
        requireReason={dialogTarget?.decision === 'reject'}
        reasonLabel={dialogTarget?.decision === 'approve' ? 'Advisor Recommendation' : 'Rejection Reason'}
        reasonPlaceholder={
          dialogTarget?.decision === 'approve'
            ? 'Optional note for HOD (e.g. attendance standing, proof verified)...'
            : 'Specify why this OD application cannot be recommended...'
        }
        onConfirm={handleConfirmDecision}
      />
    </PageTransition>
  );
}

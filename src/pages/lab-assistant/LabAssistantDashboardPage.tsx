import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  Calendar,
  CheckCircle2,
  CheckSquare,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  FileX2,
  Layers,
  List,
  QrCode,
  Search,
  Square,
  Users,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useOdRequests } from '@/hooks/useOdRequests';
import { SPRING_SNAPPY, staggerContainer, staggerItem } from '@/lib/motion';
import { cn, formatDateRange, formatDateTime } from '@/lib/utils';
import { PageTransition } from '@/components/layout/PageTransition';
import { SurfaceGlowCard } from '@/components/ui/SurfaceGlowCard';
import { AnimatedButton } from '@/components/ui/AnimatedButton';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { RequestCard } from '@/components/od/RequestCard';
import { CompletionModal } from '@/components/od/CompletionModal';
import { DashboardSkeleton } from '@/components/ui/LoadingSkeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import type { OdRequest } from '@/types/domain';

type LabTab = 'awaiting' | 'events' | 'completed';
type ViewMode = 'event' | 'list';

interface EventGroup {
  key: string;
  title: string;
  organizer: string;
  dateRange: string;
  requests: OdRequest[];
}

function getEventGroupKey(req: OdRequest): string {
  const title = (req.activityName ?? req.workTitle ?? req.eventName).trim().toLowerCase();
  return `${title}__${req.odStartDate}`;
}

export function LabAssistantDashboardPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { data: requests = [], isLoading } = useOdRequests();

  const [tab, setTab] = useState<LabTab>('awaiting');
  const [viewMode, setViewMode] = useState<ViewMode>('event');
  const [search, setSearch] = useState('');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [modalTarget, setModalTarget] = useState<{
    requests: OdRequest[];
    eventTitle?: string;
    eventGroupKey?: string;
  } | null>(null);

  const needsProofUpload = useMemo(
    () =>
      requests.filter(
        (r) =>
          r.status === 'partially_approved' ||
          (r.status === 'approved' &&
            r.odType !== 'internal_department_work' &&
            !(r.completionAttachments && r.completionAttachments.length > 0)),
      ),
    [requests],
  );

  const completedRecords = useMemo(
    () =>
      requests.filter(
        (r) =>
          r.status === 'approved' &&
          (r.odType === 'internal_department_work' ||
            Boolean(r.completionAttachments && r.completionAttachments.length > 0)),
      ),
    [requests],
  );

  const filterBySearch = (list: OdRequest[]) => {
    const q = search.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (r) =>
        r.eventName.toLowerCase().includes(q) ||
        (r.workTitle ?? '').toLowerCase().includes(q) ||
        (r.activityName ?? '').toLowerCase().includes(q) ||
        (r.sportName ?? '').toLowerCase().includes(q) ||
        r.studentSnapshot.name.toLowerCase().includes(q) ||
        r.studentSnapshot.registerNumber.toLowerCase().includes(q) ||
        (r.approvalRef ?? '').toLowerCase().includes(q),
    );
  };

  const filteredAwaiting = useMemo(
    () => filterBySearch(needsProofUpload),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [needsProofUpload, search],
  );

  const filteredCompleted = useMemo(
    () => filterBySearch(completedRecords),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [completedRecords, search],
  );

  const buildEventGroups = (items: OdRequest[]): EventGroup[] => {
    const map = new Map<string, EventGroup>();
    for (const req of items) {
      const key = getEventGroupKey(req);
      const title = req.activityName ?? req.workTitle ?? req.eventName;
      const existing = map.get(key);
      if (existing) {
        existing.requests.push(req);
      } else {
        map.set(key, {
          key,
          title,
          organizer: req.organizer,
          dateRange: formatDateRange(req.odStartDate, req.odEndDate),
          requests: [req],
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => a.title.localeCompare(b.title));
  };

  const awaitingGroups = useMemo(
    () => buildEventGroups(filteredAwaiting),
    [filteredAwaiting],
  );

  const allEventsGroups = useMemo(() => {
    const relevant = filterBySearch(
      requests.filter(
        (r) =>
          r.status !== 'draft' &&
          r.status !== 'rejected_by_faculty' &&
          r.status !== 'rejected_by_hod',
      ),
    );
    return buildEventGroups(relevant);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requests, search]);

  if (isLoading || !user) return <DashboardSkeleton />;

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleGroupSelect = (group: EventGroup) => {
    const allSelected = group.requests.every((r) => selectedIds.has(r.id));
    setSelectedIds((prev) => {
      const next = new Set(prev);
      for (const req of group.requests) {
        if (allSelected) next.delete(req.id);
        else next.add(req.id);
      }
      return next;
    });
  };

  const selectedRequests = needsProofUpload.filter((r) => selectedIds.has(r.id));

  return (
    <PageTransition className="space-y-5 sm:space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="text-xs font-medium text-[var(--text-secondary)]">
            Lab Assistant Portal · {user.departmentCode ?? 'BCA'}
          </p>
          <h1 className="mt-0.5 text-xl sm:text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
            {user.name}
          </h1>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Confirm event completion, upload shared proofs, and issue final OD approvals.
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
            <span>Reports</span>
          </AnimatedButton>
        </div>
      </div>

      {/* Compact Summary KPI Cards */}
      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        <SurfaceGlowCard tone={needsProofUpload.length > 0 ? 'pending' : 'neutral'} className="p-3 sm:p-4">
          <p className="text-[11px] font-medium text-[var(--text-secondary)]">Needs Proof Upload</p>
          <p className="mt-0.5 sm:mt-1 text-lg sm:text-xl font-semibold tabular-nums text-[var(--text-primary)]">
            {needsProofUpload.length}
          </p>
        </SurfaceGlowCard>
        <SurfaceGlowCard tone={completedRecords.length > 0 ? 'approved' : 'neutral'} className="p-3 sm:p-4">
          <p className="text-[11px] font-medium text-[var(--text-secondary)]">With Proof</p>
          <p className="mt-0.5 sm:mt-1 text-lg sm:text-xl font-semibold tabular-nums text-[var(--text-primary)]">
            {completedRecords.length}
          </p>
        </SurfaceGlowCard>
        <SurfaceGlowCard className="p-3 sm:p-4">
          <p className="text-[11px] font-medium text-[var(--text-secondary)]">Active Events</p>
          <p className="mt-0.5 sm:mt-1 text-lg sm:text-xl font-semibold tabular-nums text-[var(--text-primary)]">
            {buildEventGroups(needsProofUpload).length}
          </p>
        </SurfaceGlowCard>
      </div>

      {/* Tabs + Search + View Switch */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="grid w-full grid-cols-3 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-card)] p-1 sm:inline-flex sm:w-auto">
          {(
            [
              { id: 'awaiting', label: `Needs Proof (${needsProofUpload.length})` },
              { id: 'events', label: `Events (${allEventsGroups.length})` },
              { id: 'completed', label: `Completed (${completedRecords.length})` },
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
                    layoutId="lab-tab-pill"
                    transition={SPRING_SNAPPY}
                    className="absolute inset-0 rounded-full bg-[var(--bg-elevated)] border border-[var(--border-hairline)]"
                  />
                )}
                <span className="relative z-10">{item.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          {tab === 'awaiting' && (
            <div className="inline-flex rounded-full border border-[var(--border-hairline)] bg-[var(--bg-card)] p-0.5 shrink-0">
              <button
                type="button"
                aria-label="Event view"
                onClick={() => setViewMode('event')}
                className={cn(
                  'inline-flex h-8 items-center gap-1 rounded-full px-2.5 text-[11px] font-medium cursor-pointer',
                  viewMode === 'event'
                    ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                    : 'text-[var(--text-secondary)]',
                )}
              >
                <Layers className="h-3 w-3" />
                <span className="hidden sm:inline">By Event</span>
              </button>
              <button
                type="button"
                aria-label="List view"
                onClick={() => setViewMode('list')}
                className={cn(
                  'inline-flex h-8 items-center gap-1 rounded-full px-2.5 text-[11px] font-medium cursor-pointer',
                  viewMode === 'list'
                    ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                    : 'text-[var(--text-secondary)]',
                )}
              >
                <List className="h-3 w-3" />
                <span className="hidden sm:inline">List</span>
              </button>
            </div>
          )}

          <div className="relative flex-1 sm:w-64">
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
      </div>

      {/* Bulk Selection Action Bar */}
      {tab === 'awaiting' && selectedRequests.length > 0 && (
        <SurfaceGlowCard tone="pending" className="p-3 sm:p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs">
            <CheckSquare className="h-4 w-4 text-[var(--status-pending)]" />
            <span className="font-semibold text-[var(--text-primary)]">
              {selectedRequests.length} student{selectedRequests.length === 1 ? '' : 's'} selected
            </span>
          </div>
          <div className="flex items-center gap-2">
            <AnimatedButton
              variant="secondary"
              size="sm"
              onClick={() => setSelectedIds(new Set())}
            >
              Clear
            </AnimatedButton>
            <AnimatedButton
              variant="primary"
              size="sm"
              onClick={() => setModalTarget({ requests: selectedRequests })}
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>Complete Selected ({selectedRequests.length})</span>
            </AnimatedButton>
          </div>
        </SurfaceGlowCard>
      )}

      {/* TAB 1: Awaiting Event Completion Confirmation */}
      {tab === 'awaiting' && (
        <>
          {filteredAwaiting.length === 0 ? (
            <EmptyState
              icon={FileCheck2}
              title="No partially approved requests awaiting completion"
              description="Once Faculty or HOD grants initial approval, requests appear here with status 'Awaiting Event Completion Confirmation'."
            />
          ) : viewMode === 'event' ? (
            <div className="space-y-4">
              {awaitingGroups.map((group) => {
                const allSelected = group.requests.every((r) => selectedIds.has(r.id));
                return (
                  <SurfaceGlowCard key={group.key} tone="pending" className="p-4 sm:p-5 space-y-3.5">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="inline-flex items-center gap-1 rounded-full border border-[var(--status-pending-border)] bg-[var(--status-pending-bg)] px-2 py-0.5 text-[10px] font-medium text-[var(--status-pending)]">
                            Awaiting Event Completion Confirmation
                          </span>
                          <span className="inline-flex items-center gap-1 rounded-full bg-[var(--bg-elevated)] px-2 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]">
                            <Users className="h-2.5 w-2.5" />
                            {group.requests.length} student{group.requests.length === 1 ? '' : 's'}
                          </span>
                        </div>
                        <h3 className="mt-1.5 text-base font-semibold text-[var(--text-primary)]">
                          {group.title}
                        </h3>
                        <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)]">
                          <span>{group.organizer}</span>
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="h-3 w-3" />
                            {group.dateRange}
                          </span>
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <AnimatedButton
                          variant="secondary"
                          size="sm"
                          onClick={() => toggleGroupSelect(group)}
                        >
                          {allSelected ? (
                            <CheckSquare className="h-3.5 w-3.5" />
                          ) : (
                            <Square className="h-3.5 w-3.5" />
                          )}
                          <span>{allSelected ? 'Deselect Event' : 'Select All'}</span>
                        </AnimatedButton>
                        <AnimatedButton
                          variant="primary"
                          size="sm"
                          onClick={() =>
                            setModalTarget({
                              requests: group.requests,
                              eventTitle: group.title,
                              eventGroupKey: group.key,
                            })
                          }
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>Complete Event ({group.requests.length})</span>
                        </AnimatedButton>
                      </div>
                    </div>

                    <div className="divide-y divide-[var(--border-hairline)]/60 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-inset)]">
                      {group.requests.map((req) => {
                        const checked = selectedIds.has(req.id);
                        return (
                          <div
                            key={req.id}
                            className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between px-3.5 py-2.5 text-xs"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <button
                                type="button"
                                aria-label={`Select ${req.studentSnapshot.name}`}
                                onClick={() => toggleSelect(req.id)}
                                className="text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
                              >
                                {checked ? (
                                  <CheckSquare className="h-4 w-4 text-[var(--accent-primary)]" />
                                ) : (
                                  <Square className="h-4 w-4" />
                                )}
                              </button>
                            <div className="flex items-center gap-2 min-w-0">
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <p className="font-medium text-[var(--text-primary)] truncate">
                                    {req.studentSnapshot.name}
                                  </p>
                                  <span className="font-mono text-[10px] text-[var(--text-primary)] bg-[var(--bg-elevated)] border border-[var(--border-hairline)] px-1.5 py-0.5 rounded">
                                    {req.approvalRef ?? `ID:${req.id.slice(-6).toUpperCase()}`}
                                  </span>
                                </div>
                                <p className="text-[11px] text-[var(--text-secondary)] truncate">
                                  {req.studentSnapshot.registerNumber} · Y{req.studentSnapshot.year}-{req.studentSnapshot.section}
                                  {req.status === 'approved' ? ' · Proof Missing (Approved Without Files)' : ' · Awaiting Proof & Confirmation'}
                                </p>
                              </div>
                            </div>
                            </div>

                            <div className="flex items-center gap-2 self-end sm:self-auto shrink-0">
                              <AnimatedButton
                                variant="secondary"
                                size="sm"
                                onClick={() => navigate(`/requests/${req.id}`)}
                              >
                                Track
                              </AnimatedButton>
                              <AnimatedButton
                                variant="primary"
                                size="sm"
                                onClick={() =>
                                  setModalTarget({
                                    requests: [req],
                                    eventTitle: group.title,
                                    eventGroupKey: group.key,
                                  })
                                }
                              >
                                Complete
                              </AnimatedButton>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </SurfaceGlowCard>
                );
              })}
            </div>
          ) : (
            <motion.div
              variants={staggerContainer}
              initial="hidden"
              animate="visible"
              className="space-y-3"
            >
              {filteredAwaiting.map((req) => (
                <motion.div key={req.id} variants={staggerItem}>
                  <RequestCard
                    request={req}
                    showStudent
                    onTrack={(r) => navigate(`/requests/${r.id}`)}
                    footerActions={
                      <AnimatedButton
                        variant="primary"
                        size="sm"
                        onClick={() => setModalTarget({ requests: [req] })}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>Complete OD</span>
                      </AnimatedButton>
                    }
                  />
                </motion.div>
              ))}
            </motion.div>
          )}
        </>
      )}

      {/* TAB 2: Assigned Events & Participating Students */}
      {tab === 'events' && (
        <>
          {allEventsGroups.length === 0 ? (
            <EmptyState
              icon={Users}
              title={search.trim() ? 'No matching events' : 'No active or completed events'}
              description={
                search.trim()
                  ? `No events match "${search.trim()}". Clear the search filter to view all events.`
                  : 'Approved and partially approved events with participating students appear here.'
              }
            />
          ) : (
            <div className="space-y-3">
              {allEventsGroups.map((group) => {
                const pendingCount = group.requests.filter((r) => r.status === 'partially_approved').length;
                const doneCount = group.requests.filter((r) => r.status === 'approved').length;
                return (
                  <SurfaceGlowCard key={group.key} className="p-4 sm:p-5 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                          {group.title}
                        </h3>
                        <p className="text-xs text-[var(--text-secondary)]">
                          {group.organizer} · {group.dateRange}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 text-[11px]">
                        {pendingCount > 0 && (
                          <span className="rounded-full border border-[var(--status-pending-border)] bg-[var(--status-pending-bg)] px-2 py-0.5 font-medium text-[var(--status-pending)]">
                            {pendingCount} Awaiting
                          </span>
                        )}
                        {doneCount > 0 && (
                          <span className="rounded-full border border-[var(--status-approved-border)] bg-[var(--status-approved-bg)] px-2 py-0.5 font-medium text-[var(--status-approved)]">
                            {doneCount} Completed
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="grid gap-2 sm:grid-cols-2">
                      {group.requests.map((req) => (
                        <div
                          key={req.id}
                          onClick={() => navigate(`/requests/${req.id}`)}
                          className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3 py-2 text-xs cursor-pointer hover:border-[var(--border-strong)] transition-colors"
                        >
                          <div className="min-w-0">
                            <p className="font-medium text-[var(--text-primary)] truncate">
                              {req.studentSnapshot.name}
                            </p>
                            <p className="text-[11px] text-[var(--text-secondary)] truncate flex items-center gap-1.5">
                              <span>{req.studentSnapshot.registerNumber}</span>
                              <span className="font-mono text-[10px] text-[var(--text-primary)] bg-[var(--bg-elevated)] px-1 rounded">
                                {req.approvalRef ?? `ID:${req.id.slice(-6).toUpperCase()}`}
                              </span>
                            </p>
                          </div>
                          <StatusBadge status={req.status} compact />
                        </div>
                      ))}
                    </div>
                  </SurfaceGlowCard>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* TAB 3: Completed OD Records with Audit Summary */}
      {tab === 'completed' && (
        <>
          {filteredCompleted.length === 0 ? (
            <EmptyState
              icon={FileText}
              title="No completed OD records yet"
              description="Confirmed OD records appear here along with completion method and audit details."
            />
          ) : (
            <div className="space-y-3">
              {filteredCompleted.map((req) => {
                const isWithoutDocs = req.completionMethod === 'without_documents';
                return (
                  <SurfaceGlowCard key={req.id} tone="approved" className="p-4 sm:p-5 space-y-2.5">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <StatusBadge status={req.status} compact />
                          <span
                            className={cn(
                              'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium',
                              isWithoutDocs
                                ? 'border-[var(--status-pending-border)] bg-[var(--status-pending-bg)] text-[var(--status-pending)]'
                                : 'border-[var(--status-approved-border)] bg-[var(--status-approved-bg)] text-[var(--status-approved)]',
                            )}
                          >
                            {isWithoutDocs ? (
                              <>
                                <FileX2 className="h-2.5 w-2.5" />
                                <span>Approved Without Documents</span>
                              </>
                            ) : (
                              <>
                                <FileCheck2 className="h-2.5 w-2.5" />
                                <span>{req.completionMethodLabel ?? 'Completed'}</span>
                              </>
                            )}
                          </span>
                          {req.approvalRef && (
                            <span className="font-mono text-[10px] text-[var(--text-secondary)]">
                              {req.approvalRef}
                            </span>
                          )}
                        </div>
                        <h3 className="mt-1.5 text-sm font-semibold text-[var(--text-primary)]">
                          {req.activityName ?? req.workTitle ?? req.eventName}
                        </h3>
                        <p className="text-xs text-[var(--text-secondary)]">
                          {req.studentSnapshot.name} ({req.studentSnapshot.registerNumber})
                        </p>
                      </div>
                      <AnimatedButton
                        variant="secondary"
                        size="sm"
                        onClick={() => navigate(`/requests/${req.id}`)}
                      >
                        View Record
                      </AnimatedButton>
                    </div>

                    <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-inset)] p-3 text-[11px] text-[var(--text-secondary)] space-y-1">
                      <p>
                        <strong className="text-[var(--text-primary)]">Confirmed By: </strong>
                        {req.completionVerifiedByName ?? req.hodApproverName ?? req.facultyApproverName ?? 'Staff'}
                        {req.completionVerifiedByRole ? ` (${req.completionVerifiedByRole.replace('_', ' ')})` : ''}
                        {req.completionVerifiedAt ? ` · ${formatDateTime(req.completionVerifiedAt)}` : ''}
                      </p>
                      {isWithoutDocs && req.completionWithoutProofReason && (
                        <p>
                          <strong className="text-[var(--text-primary)]">Reason: </strong>
                          {req.completionWithoutProofReason}
                        </p>
                      )}
                      {req.completionAttachments && req.completionAttachments.length > 0 && (
                        <p>
                          <strong className="text-[var(--text-primary)]">Proofs Attached: </strong>
                          {req.completionAttachments.map((a) => a.name).join(', ')}
                        </p>
                      )}
                    </div>
                  </SurfaceGlowCard>
                );
              })}
            </div>
          )}
        </>
      )}

      <CompletionModal
        open={Boolean(modalTarget)}
        onClose={() => setModalTarget(null)}
        requests={modalTarget?.requests ?? []}
        eventTitle={modalTarget?.eventTitle}
        eventGroupKey={modalTarget?.eventGroupKey}
        onCompleted={() => setSelectedIds(new Set())}
      />
    </PageTransition>
  );
}

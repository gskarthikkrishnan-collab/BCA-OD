import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import { Search, FileText, Trophy } from 'lucide-react';
import { useOdRequests } from '@/hooks/useOdRequests';
import { useToast } from '@/contexts/ToastContext';
import { dataRepository } from '@/services/dataRepository';
import { getOdType } from '@/lib/validation';
import { SPRING_SNAPPY, staggerContainer, staggerItem } from '@/lib/motion';
import { cn } from '@/lib/utils';
import { PageTransition } from '@/components/layout/PageTransition';
import { RequestCard } from '@/components/od/RequestCard';
import { RequestListSkeleton } from '@/components/ui/LoadingSkeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import type { OdRequest, OdType } from '@/types/domain';

type FilterTab = 'all' | 'pending' | 'approved' | 'rejected';
type TypeFilter = 'all' | OdType;
type SortKey = 'newest' | 'oldest' | 'event_date';

const FILTER_TABS: { id: FilterTab; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'pending', label: 'Pending' },
  { id: 'approved', label: 'Approved' },
  { id: 'rejected', label: 'Rejected' },
];

const TYPE_FILTERS: { id: TypeFilter; label: string }[] = [
  { id: 'all', label: 'All Categories' },
  { id: 'event_participation', label: 'Events' },
  { id: 'internal_department_work', label: 'Internal Work' },
  { id: 'sports', label: 'Sports OD' },
];

export function MyRequestsPage() {
  const navigate = useNavigate();
  const { showToast, updateToast } = useToast();
  const { data: requests = [], isLoading } = useOdRequests();
  const [filter, setFilter] = useState<FilterTab>('all');
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<SortKey>('newest');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return requests
      .filter((req) => {
        if (typeFilter !== 'all' && getOdType(req) !== typeFilter) {
          return false;
        }
        if (filter === 'pending') {
          return (
            req.status === 'pending_coordinator' ||
            req.status === 'pending_faculty' ||
            req.status === 'pending_hod' ||
            req.status === 'partially_approved'
          );
        }
        if (filter === 'approved') return req.status === 'approved';
        if (filter === 'rejected') {
          return req.status === 'rejected_by_faculty' || req.status === 'rejected_by_hod';
        }
        return true;
      })
      .filter((req) => {
        if (!q) return true;
        return (
          req.eventName.toLowerCase().includes(q) ||
          (req.workTitle ?? '').toLowerCase().includes(q) ||
          (req.activityName ?? '').toLowerCase().includes(q) ||
          (req.sportName ?? '').toLowerCase().includes(q) ||
          (req.representationLevel ?? '').toLowerCase().includes(q) ||
          (req.teamName ?? '').toLowerCase().includes(q) ||
          (req.internalWorkType ?? '').toLowerCase().includes(q) ||
          (req.assignedFacultyName ?? '').toLowerCase().includes(q) ||
          (req.sportsCoordinatorName ?? '').toLowerCase().includes(q) ||
          req.organizer.toLowerCase().includes(q) ||
          (req.approvalRef ?? '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (sortBy === 'oldest') return a.createdAt.localeCompare(b.createdAt);
        if (sortBy === 'event_date') return b.eventStartDate.localeCompare(a.eventStartDate);
        return b.updatedAt.localeCompare(a.updatedAt);
      });
  }, [requests, filter, typeFilter, search, sortBy]);

  const handleDownload = async (req: OdRequest) => {
    const toastId = showToast({
      variant: 'pending',
      title: 'Preparing OD PDF...',
      description: req.approvalRef ?? req.eventName,
    });
    try {
      await dataRepository.downloadApprovedOdPdf(req);
      updateToast(toastId, {
        variant: 'success',
        title: 'OD Pass ready',
        description: req.approvalRef ?? req.eventName,
      });
    } catch (err) {
      updateToast(toastId, {
        variant: 'error',
        title: 'PDF export failed',
        description: err instanceof Error ? err.message : 'Unable to generate PDF.',
      });
    }
  };

  return (
    <PageTransition className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
          My OD Requests
        </h1>
        <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
          Track status transitions, review comments, and download approved passes.
        </p>
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="grid w-full grid-cols-4 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-card)] p-1 sm:inline-flex sm:w-auto">
          {FILTER_TABS.map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={cn(
                  'relative shrink-0 rounded-full px-2 sm:px-3.5 py-2 sm:py-1.5 text-xs font-medium transition-colors cursor-pointer text-center',
                  active
                    ? 'text-[var(--text-primary)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                )}
              >
                {active && (
                  <motion.span
                    layoutId="requests-filter-pill"
                    transition={SPRING_SNAPPY}
                    className="absolute inset-0 rounded-full bg-[var(--bg-elevated)] border border-[var(--border-hairline)]"
                  />
                )}
                <span className="relative z-10">{tab.label}</span>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center min-w-0">
          <div className="relative col-span-2 min-w-0 sm:w-56">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-tertiary)]" />
            <input
              type="search"
              placeholder="Search event or ref..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-10 sm:h-9 w-full rounded-full border border-[var(--border-hairline)] bg-[var(--bg-card)] pl-8 pr-3 text-base sm:text-xs text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] focus:border-[var(--border-strong)] focus:outline-none"
            />
          </div>

          <select
            aria-label="Filter by OD category"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as TypeFilter)}
            className="h-10 sm:h-9 min-w-0 w-full sm:w-auto rounded-full border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 text-base sm:text-xs font-medium text-[var(--text-primary)] focus:outline-none cursor-pointer"
          >
            {TYPE_FILTERS.map((tf) => (
              <option key={tf.id} value={tf.id}>
                {tf.label}
              </option>
            ))}
          </select>

          <select
            aria-label="Sort requests"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortKey)}
            className="h-10 sm:h-9 min-w-0 w-full sm:w-auto rounded-full border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 text-base sm:text-xs font-medium text-[var(--text-primary)] focus:outline-none cursor-pointer"
          >
            <option value="newest">Newest</option>
            <option value="oldest">Oldest</option>
            <option value="event_date">Event Date</option>
          </select>
        </div>
      </div>

      {isLoading ? (
        <RequestListSkeleton count={4} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={typeFilter === 'sports' ? Trophy : FileText}
          title="No matching OD requests"
          description="Try clearing your search filter or tap the + button to create a new OD application."
        />
      ) : (
        <motion.div
          variants={staggerContainer}
          initial="hidden"
          animate="visible"
          className="space-y-3"
        >
          {filtered.map((req) => (
            <motion.div key={req.id} variants={staggerItem}>
              <RequestCard
                request={req}
                onTrack={(r) => navigate(`/student/requests/${r.id}`)}
                onSubmitCertificate={(r) => navigate(`/student/requests/${r.id}#completion`)}
                onDownload={handleDownload}
              />
            </motion.div>
          ))}
        </motion.div>
      )}
    </PageTransition>
  );
}

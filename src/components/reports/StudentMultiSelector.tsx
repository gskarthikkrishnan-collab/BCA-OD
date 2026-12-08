import { useMemo, useState } from 'react';
import { CheckSquare, ChevronLeft, ChevronRight, Search, Square, Users, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { UserProfile } from '@/types/domain';

interface StudentMultiSelectorProps {
  mode: 'single_student' | 'multiple_students';
  students: UserProfile[];
  selectedId?: string;
  selectedIds: string[];
  onSelectSingle: (uid: string) => void;
  onChangeMultiple: (uids: string[]) => void;
}

const PAGE_SIZE = 6;

export function StudentMultiSelector({
  mode,
  students,
  selectedId,
  selectedIds,
  onSelectSingle,
  onChangeMultiple,
}: StudentMultiSelectorProps) {
  const [search, setSearch] = useState('');
  const [yearFilter, setYearFilter] = useState<string>('all');
  const [sectionFilter, setSectionFilter] = useState<string>('all');
  const [page, setPage] = useState(0);

  const sections = useMemo(() => {
    const s = new Set(students.map((st) => st.section ?? 'A'));
    return ['all', ...Array.from(s).sort()];
  }, [students]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students.filter((st) => {
      if (yearFilter !== 'all' && String(st.year ?? '') !== yearFilter) return false;
      if (sectionFilter !== 'all' && (st.section ?? 'A') !== sectionFilter) return false;
      if (!q) return true;
      return (
        st.name.toLowerCase().includes(q) ||
        (st.registerNumber ?? '').toLowerCase().includes(q) ||
        st.email.toLowerCase().includes(q)
      );
    });
  }, [students, search, yearFilter, sectionFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages - 1);
  const visible = filtered.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE);
  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  const toggleStudent = (uid: string) => {
    if (mode === 'single_student') {
      onSelectSingle(uid);
      return;
    }
    const next = new Set(selectedSet);
    if (next.has(uid)) next.delete(uid);
    else next.add(uid);
    onChangeMultiple(Array.from(next));
  };

  const selectAllVisible = () => {
    const next = new Set(selectedSet);
    visible.forEach((st) => next.add(st.uid));
    onChangeMultiple(Array.from(next));
  };

  const selectAllMatching = () => {
    const next = new Set(selectedSet);
    filtered.forEach((st) => next.add(st.uid));
    onChangeMultiple(Array.from(next));
  };

  return (
    <div className="space-y-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-inset)] p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
          <Users className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
          <span>
            {mode === 'single_student'
              ? 'Select Single Student'
              : `Select Students (${selectedIds.length} selected)`}
          </span>
        </span>

        {mode === 'multiple_students' && selectedIds.length > 0 && (
          <button
            type="button"
            onClick={() => onChangeMultiple([])}
            className="inline-flex items-center gap-1 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X className="h-3 w-3" />
            <span>Clear ({selectedIds.length})</span>
          </button>
        )}
      </div>

      {/* Search + Year/Section Filters */}
      <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
        <div className="relative col-span-2 flex-1 min-w-0">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-tertiary)]" />
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(0);
            }}
            placeholder="Search student name or register no..."
            className="h-10 sm:h-9 w-full rounded-full border border-[var(--border-hairline)] bg-[var(--bg-card)] pl-8 pr-3 text-base sm:text-xs text-[var(--text-primary)] focus:border-[var(--border-strong)] focus:outline-none"
          />
        </div>

        <select
          aria-label="Filter students by year"
          value={yearFilter}
          onChange={(e) => {
            setYearFilter(e.target.value);
            setPage(0);
          }}
          className="h-10 sm:h-9 w-full sm:w-auto rounded-full border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 text-base sm:text-xs font-medium text-[var(--text-primary)] cursor-pointer"
        >
          <option value="all">All Years</option>
          <option value="1">1st Year</option>
          <option value="2">2nd Year</option>
          <option value="3">3rd Year</option>
        </select>

        <select
          aria-label="Filter students by section"
          value={sectionFilter}
          onChange={(e) => {
            setSectionFilter(e.target.value);
            setPage(0);
          }}
          className="h-10 sm:h-9 w-full sm:w-auto rounded-full border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 text-base sm:text-xs font-medium text-[var(--text-primary)] cursor-pointer"
        >
          {sections.map((sec) => (
            <option key={sec} value={sec}>
              {sec === 'all' ? 'All Sections' : `Section ${sec}`}
            </option>
          ))}
        </select>
      </div>

      {/* Multi-select batch actions */}
      {mode === 'multiple_students' && filtered.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={selectAllVisible}
            className="rounded-full border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)] cursor-pointer"
          >
            Select Visible ({visible.length})
          </button>
          <button
            type="button"
            onClick={selectAllMatching}
            className="rounded-full border border-[var(--status-pending-border)] bg-[var(--status-pending-bg)] px-2.5 py-1 text-[11px] font-medium text-[var(--status-pending)] hover:opacity-90 cursor-pointer"
          >
            Select All Matching ({filtered.length})
          </button>
        </div>
      )}

      {/* Paginated rows */}
      {visible.length === 0 ? (
        <p className="py-4 text-center text-xs text-[var(--text-tertiary)]">
          No authorized students match the current search or class filters.
        </p>
      ) : (
        <div className="grid gap-1.5 sm:grid-cols-2">
          {visible.map((stu) => {
            const checked =
              mode === 'single_student' ? selectedId === stu.uid : selectedSet.has(stu.uid);
            return (
              <button
                key={stu.uid}
                type="button"
                onClick={() => toggleStudent(stu.uid)}
                className={cn(
                  'flex items-center gap-2.5 rounded-xl border px-3 py-2 text-left text-xs transition-colors cursor-pointer',
                  checked
                    ? 'border-[var(--accent-primary)] bg-[var(--bg-card)]'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-card)]/65 hover:border-[var(--border-strong)]',
                )}
              >
                {checked ? (
                  <CheckSquare className="h-4 w-4 shrink-0 text-[var(--status-pending)]" />
                ) : (
                  <Square className="h-4 w-4 shrink-0 text-[var(--text-tertiary)]" />
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-[var(--text-primary)]">{stu.name}</p>
                  <p className="truncate font-mono text-[10.5px] text-[var(--text-secondary)]">
                    {stu.registerNumber ?? '—'} · Y{stu.year ?? 1}-{stu.section ?? 'A'}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Pagination controls (preserves selection across pages) */}
      {filtered.length > PAGE_SIZE && (
        <div className="flex items-center justify-between pt-1 text-[11px] text-[var(--text-secondary)]">
          <span>
            Page {safePage + 1} of {totalPages} · {filtered.length} matching
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={safePage === 0}
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-card)] disabled:opacity-40 cursor-pointer"
              aria-label="Previous student page"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              disabled={safePage >= totalPages - 1}
              onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
              className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-card)] disabled:opacity-40 cursor-pointer"
              aria-label="Next student page"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

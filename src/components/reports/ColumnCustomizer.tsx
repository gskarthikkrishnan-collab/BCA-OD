import { Reorder } from 'motion/react';
import { ArrowDown, ArrowUp, Check, GripVertical, RotateCcw } from 'lucide-react';
import { cn } from '@/lib/utils';
import { FormSelect } from '@/components/ui/FormInput';
import type {
  ReportColumnConfig,
  ReportDatasetType,
  ReportDateFormat,
  ReportFieldId,
  ReportGroupingOption,
  ReportSheetMode,
} from '@/types/reporting';

interface ColumnCustomizerProps {
  dataset: ReportDatasetType;
  columns: ReportColumnConfig[];
  sortBy: ReportFieldId;
  sortDirection: 'asc' | 'desc';
  grouping: ReportGroupingOption;
  sheetMode: ReportSheetMode;
  dateFormat: ReportDateFormat;
  includeSerialNumbers: boolean;
  includeProofLinks: boolean;
  onChangeColumns: (next: ReportColumnConfig[]) => void;
  onChangeOptions: (patch: {
    sortBy?: ReportFieldId;
    sortDirection?: 'asc' | 'desc';
    grouping?: ReportGroupingOption;
    sheetMode?: ReportSheetMode;
    dateFormat?: ReportDateFormat;
    includeSerialNumbers?: boolean;
    includeProofLinks?: boolean;
  }) => void;
  onResetDefaults: () => void;
}

export function ColumnCustomizer({
  dataset,
  columns,
  sortBy,
  sortDirection,
  grouping,
  sheetMode,
  dateFormat,
  includeSerialNumbers,
  includeProofLinks,
  onChangeColumns,
  onChangeOptions,
  onResetDefaults,
}: ColumnCustomizerProps) {
  const ordered = [...columns].sort((a, b) => a.order - b.order);
  const isInternalDataset = dataset === 'internal_department_work';

  const handleReorder = (nextOrder: ReportColumnConfig[]) => {
    onChangeColumns(nextOrder.map((c, idx) => ({ ...c, order: idx })));
  };

  const toggleInclude = (fieldId: ReportFieldId) => {
    onChangeColumns(
      ordered.map((c) => (c.fieldId === fieldId ? { ...c, included: !c.included } : c)),
    );
  };

  const renameColumn = (fieldId: ReportFieldId, header: string) => {
    onChangeColumns(
      ordered.map((c) => (c.fieldId === fieldId ? { ...c, header } : c)),
    );
  };

  const moveBy = (idx: number, delta: -1 | 1) => {
    const target = idx + delta;
    if (target < 0 || target >= ordered.length) return;
    const copy = [...ordered];
    const [removed] = copy.splice(idx, 1);
    copy.splice(target, 0, removed!);
    handleReorder(copy);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-xs font-semibold text-[var(--text-primary)]">
            Columns, Drag-and-Drop Order &amp; Headings
          </h3>
          <p className="text-[11px] text-[var(--text-secondary)]">
            Toggle, reorder, or rename export headings without altering database keys.
          </p>
        </div>
        <button
          type="button"
          onClick={onResetDefaults}
          className="inline-flex items-center gap-1 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
        >
          <RotateCcw className="h-3 w-3" />
          <span>Reset to Template</span>
        </button>
      </div>

      {/* Options row: Sort, Grouping, Worksheet split, Date format */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <FormSelect
          label="Sort By"
          value={sortBy}
          onChange={(e) => onChangeOptions({ sortBy: e.target.value as ReportFieldId })}
        >
          {ordered.map((c) => (
            <option key={c.fieldId} value={c.fieldId}>
              {c.header || c.fieldId}
            </option>
          ))}
        </FormSelect>

        <FormSelect
          label="Sort Order"
          value={sortDirection}
          onChange={(e) =>
            onChangeOptions({ sortDirection: e.target.value as 'asc' | 'desc' })
          }
        >
          <option value="asc">Ascending (A–Z / Oldest)</option>
          <option value="desc">Descending (Z–A / Newest)</option>
        </FormSelect>

        <FormSelect
          label="Group Records By"
          value={grouping}
          onChange={(e) =>
            onChangeOptions({ grouping: e.target.value as ReportGroupingOption })
          }
        >
          <option value="none">No Grouping (Flat Table)</option>
          <option value="student">Student</option>
          <option value="event">Event / Activity</option>
          <option value="class">Class (Year + Section)</option>
          <option value="section">Section</option>
          <option value="department">Department</option>
          <option value="academic_year">Academic Year</option>
          <option value="semester">Semester (Odd / Even)</option>
          <option value="event_category">Event Category</option>
          <option value="achievement_type">Achievement Outcome</option>
        </FormSelect>

        <FormSelect
          label="Excel Sheet Layout"
          value={sheetMode}
          onChange={(e) => onChangeOptions({ sheetMode: e.target.value as ReportSheetMode })}
        >
          <option value="consolidated">Single Consolidated Sheet</option>
          <option value="per_group_sheets">Separate Sheet Per Group</option>
          <option value="zip_workbooks">Separate Workbooks (ZIP)</option>
        </FormSelect>
      </div>

      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-inset)] p-3 text-xs">
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-medium text-[var(--text-secondary)]">Date Format:</span>
          <select
            aria-label="Report date format"
            value={dateFormat}
            onChange={(e) => onChangeOptions({ dateFormat: e.target.value as ReportDateFormat })}
            className="h-8 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2.5 text-xs font-medium text-[var(--text-primary)] cursor-pointer"
          >
            <option value="DD/MM/YYYY">DD/MM/YYYY</option>
            <option value="DD-MMM-YYYY">DD-MMM-YYYY</option>
            <option value="YYYY-MM-DD">YYYY-MM-DD</option>
          </select>
        </div>

        <button
          type="button"
          onClick={() => onChangeOptions({ includeSerialNumbers: !includeSerialNumbers })}
          className={cn(
            'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-medium cursor-pointer transition-colors',
            includeSerialNumbers
              ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[var(--accent-ink)]'
              : 'border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-secondary)]',
          )}
        >
          {includeSerialNumbers && <Check className="h-3 w-3" />}
          <span>Auto Serial Numbers</span>
        </button>

        {!isInternalDataset ? (
          <button
            type="button"
            onClick={() => onChangeOptions({ includeProofLinks: !includeProofLinks })}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-medium cursor-pointer transition-colors',
              includeProofLinks
                ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[var(--accent-ink)]'
                : 'border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-secondary)]',
            )}
          >
            {includeProofLinks && <Check className="h-3 w-3" />}
            <span>Include Proof / Cert Links</span>
          </button>
        ) : (
          <span className="rounded-full border border-[var(--status-pending-border)] bg-[var(--status-pending-bg)] px-2.5 py-0.5 text-[10.5px] font-medium text-[var(--status-pending)]">
            Internal Work · Proof links disabled
          </span>
        )}
      </div>

      {/* Reorderable column list */}
      <Reorder.Group
        axis="y"
        values={ordered}
        onReorder={handleReorder}
        className="max-h-72 space-y-1.5 overflow-y-auto pr-1"
      >
        {ordered.map((col, idx) => (
          <Reorder.Item
            key={col.fieldId}
            value={col}
            className={cn(
              'flex items-center gap-2 rounded-xl border px-2.5 py-2 transition-colors',
              col.included
                ? 'border-[var(--border-hairline)] bg-[var(--bg-card)]'
                : 'border-[var(--border-hairline)]/60 bg-[var(--bg-inset)] opacity-70',
            )}
          >
            <span
              aria-hidden="true"
              className="cursor-grab text-[var(--text-tertiary)] hover:text-[var(--text-primary)] active:cursor-grabbing"
              title="Drag to reorder"
            >
              <GripVertical className="h-4 w-4" />
            </span>

            <button
              type="button"
              onClick={() => toggleInclude(col.fieldId)}
              aria-label={`Toggle ${col.header}`}
              className={cn(
                'flex h-5 w-5 shrink-0 items-center justify-center rounded border transition-colors cursor-pointer',
                col.included
                  ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[var(--accent-ink)]'
                  : 'border-[var(--border-strong)] bg-transparent',
              )}
            >
              {col.included && <Check className="h-3 w-3 stroke-[2.8]" />}
            </button>

            <div className="min-w-0 flex-1 grid grid-cols-1 gap-1 sm:grid-cols-12 sm:items-center sm:gap-2">
              <input
                type="text"
                aria-label={`Heading for ${col.fieldId}`}
                value={col.header}
                onChange={(e) => renameColumn(col.fieldId, e.target.value)}
                className="sm:col-span-8 h-8 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-2.5 text-xs font-medium text-[var(--text-primary)] focus:border-[var(--border-strong)] focus:outline-none"
              />
              <span className="sm:col-span-4 truncate font-mono text-[10px] text-[var(--text-tertiary)]">
                {col.fieldId}
              </span>
            </div>

            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                disabled={idx === 0}
                onClick={() => moveBy(idx, -1)}
                aria-label={`Move ${col.header} up`}
                className="flex h-7 w-7 items-center justify-center rounded-full border border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-30 cursor-pointer"
              >
                <ArrowUp className="h-3 w-3" />
              </button>
              <button
                type="button"
                disabled={idx === ordered.length - 1}
                onClick={() => moveBy(idx, 1)}
                aria-label={`Move ${col.header} down`}
                className="flex h-7 w-7 items-center justify-center rounded-full border border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-30 cursor-pointer"
              >
                <ArrowDown className="h-3 w-3" />
              </button>
            </div>
          </Reorder.Item>
        ))}
      </Reorder.Group>
    </div>
  );
}

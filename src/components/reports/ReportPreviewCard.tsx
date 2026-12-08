import { AlertCircle, FileDown, FileSpreadsheet, FileText, Table2 } from 'lucide-react';
import { SurfaceGlowCard } from '@/components/ui/SurfaceGlowCard';
import { AnimatedButton } from '@/components/ui/AnimatedButton';
import { MorphingButton, type MorphButtonStatus } from '@/components/ui/MorphingButton';
import { EmptyState } from '@/components/ui/EmptyState';
import type {
  ReportFormat,
  ReportGroupBucket,
  ReportQueryConfig,
  ReportTemplate,
} from '@/types/reporting';

interface ReportPreviewCardProps {
  config: ReportQueryConfig;
  template: ReportTemplate;
  groups: ReportGroupBucket[];
  totalRows: number;
  scopeSummary: string;
  generateStatus: MorphButtonStatus;
  blankDownloading: boolean;
  onChangeFormat: (fmt: ReportFormat) => void;
  onDownloadBlank: () => void;
  onGenerateReport: () => void;
}

const FORMAT_OPTIONS: Array<{ id: ReportFormat; label: string; desc: string }> = [
  { id: 'xlsx', label: 'Excel (.xlsx)', desc: 'Styled tables, tabs & summary' },
  { id: 'pdf', label: 'PDF (.pdf)', desc: 'Print-ready with signatures' },
  { id: 'csv', label: 'CSV (.csv)', desc: 'Raw tabular plain export' },
];

export function ReportPreviewCard({
  config,
  template,
  groups,
  totalRows,
  scopeSummary,
  generateStatus,
  blankDownloading,
  onChangeFormat,
  onDownloadBlank,
  onGenerateReport,
}: ReportPreviewCardProps) {
  const activeCols = [...config.columns]
    .filter((c) => c.included)
    .sort((a, b) => a.order - b.order);

  const previewRows = groups.flatMap((g) => g.rows).slice(0, 8);

  return (
    <SurfaceGlowCard
      tone={generateStatus === 'success' ? 'approved' : generateStatus === 'loading' ? 'processing' : 'neutral'}
      className="p-4 sm:p-6 space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-tertiary)]">
            Live Report Preview
          </span>
          <h2 className="mt-0.5 text-base font-semibold text-[var(--text-primary)]">
            {template.reportTitle}
          </h2>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
            {scopeSummary} · {totalRows} matching {totalRows === 1 ? 'record' : 'records'}
            {groups.length > 1 ? ` · ${groups.length} groups` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          <span className="rounded-full border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-2.5 py-0.5 font-medium text-[var(--text-primary)]">
            {template.name}
          </span>
          <span className="rounded-full bg-[var(--status-pending-bg)] px-2.5 py-0.5 font-semibold text-[var(--status-pending)]">
            {activeCols.length} columns
          </span>
        </div>
      </div>

      {/* Format Selector */}
      <div className="grid grid-cols-3 gap-2">
        {FORMAT_OPTIONS.map((fmt) => {
          const active = config.format === fmt.id;
          return (
            <button
              key={fmt.id}
              type="button"
              onClick={() => onChangeFormat(fmt.id)}
              className={`rounded-2xl border p-2.5 text-left transition-colors cursor-pointer ${
                active
                  ? 'border-[var(--accent-primary)] bg-[var(--bg-elevated)]'
                  : 'border-[var(--border-hairline)] bg-[var(--bg-inset)] hover:border-[var(--border-strong)]'
              }`}
            >
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
                {fmt.id === 'xlsx' ? (
                  <FileSpreadsheet className="h-3.5 w-3.5" />
                ) : fmt.id === 'pdf' ? (
                  <FileText className="h-3.5 w-3.5" />
                ) : (
                  <Table2 className="h-3.5 w-3.5" />
                )}
                <span>{fmt.label}</span>
              </div>
              <p className="mt-0.5 hidden sm:block text-[10.5px] text-[var(--text-secondary)]">
                {fmt.desc}
              </p>
            </button>
          );
        })}
      </div>

      {config.format === 'csv' && (
        <div className="flex items-start gap-2 rounded-xl border border-[var(--status-pending-border)] bg-[var(--status-pending-bg)] p-3 text-xs text-[var(--status-pending)]">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            CSV exports raw data values only — cell borders, fonts, merged headers, logos, and multiple worksheets are omitted.
          </span>
        </div>
      )}

      {/* Preview Table */}
      {totalRows === 0 ? (
        <EmptyState
          icon={FileSpreadsheet}
          title="No matching records for current filters"
          description="Adjust your student selection, date range, or status filters—or download the Blank Template format below."
        />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-inset)]">
          <table className="w-full min-w-[600px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--border-hairline)] bg-[var(--bg-elevated)]">
                {activeCols.map((col) => (
                  <th
                    key={col.fieldId}
                    className="whitespace-nowrap px-3 py-2.5 font-semibold text-[var(--text-primary)]"
                  >
                    {col.header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-hairline)]/60">
              {previewRows.map((row) => (
                <tr key={row.rowId} className="hover:bg-[var(--bg-card)]/60">
                  {activeCols.map((col) => (
                    <td
                      key={col.fieldId}
                      className="max-w-[220px] truncate px-3 py-2 text-[var(--text-secondary)]"
                    >
                      {String(row.values[col.fieldId] ?? '—')}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          {totalRows > previewRows.length && (
            <div className="border-t border-[var(--border-hairline)] px-3 py-2 text-[11px] text-[var(--text-tertiary)]">
              Showing first {previewRows.length} of {totalRows} rows in live preview. Full export includes all {totalRows} records.
            </div>
          )}
        </div>
      )}

      {/* Clear Dual Download Actions: Blank Format vs Populated Report */}
      <div className="flex flex-col gap-2.5 border-t border-[var(--border-hairline)] pt-4 sm:flex-row sm:items-center sm:justify-between">
        <AnimatedButton
          variant="secondary"
          isLoading={blankDownloading}
          onClick={onDownloadBlank}
          className="w-full sm:w-auto h-12"
        >
          <FileDown className="h-4 w-4" />
          <span>Download Blank Template</span>
        </AnimatedButton>

        <div className="w-full sm:w-64">
          <MorphingButton
            status={generateStatus}
            idleLabel="Generate & Download Report"
            loadingLabel="Building Report..."
            successLabel="Report Downloaded"
            disabled={activeCols.length === 0}
            onClick={onGenerateReport}
          />
        </div>
      </div>
    </SurfaceGlowCard>
  );
}

import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookmarkPlus,
  Building2,
  Calendar,
  Check,
  Download,
  Eye,
  FileSpreadsheet,
  Filter,
  Layers,
  Plus,
  Sparkles,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { useOdRequests } from '@/hooks/useOdRequests';
import {
  useAuthorizedStudents,
  useDeleteReportPresetMutation,
  useDeleteReportTemplateMutation,
  useGenerateReportMutation,
  useReportExports,
  useReportPresets,
  useReportTemplates,
  useSaveReportPresetMutation,
  useSaveReportTemplateMutation,
} from '@/hooks/useReports';
import {
  BUILTIN_REPORT_TEMPLATES,
  REPORT_DATASET_OPTIONS,
  buildDefaultColumnsForDataset,
  deriveAcademicYearAndSemester,
} from '@/lib/reporting/reportCatalog';
import { buildReportGroups } from '@/lib/reporting/reportAuthorization';
import { EVENT_CATEGORIES, SPORTS_RESULTS } from '@/lib/validation';
import { BCA_DEPARTMENT, BCA_YEARS } from '@/lib/seedData';
import { cn, formatRelativeTime } from '@/lib/utils';
import { PageTransition } from '@/components/layout/PageTransition';
import { SurfaceGlowCard } from '@/components/ui/SurfaceGlowCard';
import { AnimatedButton } from '@/components/ui/AnimatedButton';
import { FormInput, FormSelect } from '@/components/ui/FormInput';
import type { MorphButtonStatus } from '@/components/ui/MorphingButton';
import { DashboardSkeleton } from '@/components/ui/LoadingSkeleton';
import { StudentMultiSelector } from '@/components/reports/StudentMultiSelector';
import { ColumnCustomizer } from '@/components/reports/ColumnCustomizer';
import { TemplateLibraryModal } from '@/components/reports/TemplateLibraryModal';
import { ReportPreviewCard } from '@/components/reports/ReportPreviewCard';
import type { EventCategory, OdStatus, OdType, SportsResultType, UserProfile } from '@/types/domain';
import type {
  ReportDatasetType,
  ReportPreset,
  ReportQueryConfig,
  ReportScopeMode,
  ReportTemplate,
} from '@/types/reporting';

type BuilderStep = 'scope' | 'template' | 'preview';

const BUILDER_STEPS: Array<{
  id: BuilderStep;
  stepNum: number;
  label: string;
  shortLabel: string;
  icon: typeof Filter;
}> = [
  { id: 'scope', stepNum: 1, label: 'Scope & Filters', shortLabel: 'Scope', icon: Filter },
  { id: 'template', stepNum: 2, label: 'Template & Columns', shortLabel: 'Template', icon: Layers },
  { id: 'preview', stepNum: 3, label: 'Preview & Export', shortLabel: 'Export', icon: Eye },
];

const STAFF_SCOPE_OPTIONS: Array<{ id: ReportScopeMode; label: string; hodOnly?: boolean }> = [
  { id: 'single_student', label: 'Single Student' },
  { id: 'multiple_students', label: 'Multiple Students' },
  { id: 'entire_class', label: 'Entire Class' },
  { id: 'entire_department', label: 'Entire Department', hodOnly: true },
  { id: 'specific_event', label: 'Specific Event(s)' },
  { id: 'custom_combination', label: 'Custom Combination' },
];

const STATUS_FILTER_OPTIONS: Array<{ id: OdStatus; label: string }> = [
  { id: 'approved', label: 'Approved' },
  { id: 'pending_coordinator', label: 'Coordinator Review' },
  { id: 'pending_faculty', label: 'Pending Review' },
  { id: 'pending_hod', label: 'Pending HOD' },
  { id: 'rejected_by_faculty', label: 'Rejected (Staff)' },
  { id: 'rejected_by_hod', label: 'Rejected (HOD)' },
];

export function ReportsPage() {
  const { user } = useAuth();
  const { showToast, updateToast } = useToast();
  const { data: requests = [], isLoading: loadingRequests } = useOdRequests();
  const { data: templates = BUILTIN_REPORT_TEMPLATES } = useReportTemplates();
  const { data: presets = [] } = useReportPresets();
  const { data: directoryStudents = [] } = useAuthorizedStudents();
  const { data: exportLogs = [] } = useReportExports();

  const saveTemplateMut = useSaveReportTemplateMutation();
  const deleteTemplateMut = useDeleteReportTemplateMutation();
  const savePresetMut = useSaveReportPresetMutation();
  const deletePresetMut = useDeleteReportPresetMutation();
  const generateMut = useGenerateReportMutation();

  const isHod = user?.role === 'hod';

  const defaultTemplate = templates[0] ?? BUILTIN_REPORT_TEMPLATES[0]!;
  const [activeStep, setActiveStep] = useState<BuilderStep>('scope');
  const [config, setConfig] = useState<ReportQueryConfig>(() => ({
    dataset: 'all_od',
    scope: {
      mode: isHod ? 'entire_department' : 'custom_combination',
      departmentId: BCA_DEPARTMENT.id,
      semester: 'All',
    },
    columns: buildDefaultColumnsForDataset('all_od', defaultTemplate),
    sortBy: 'odDate',
    sortDirection: 'desc',
    grouping: 'none',
    sheetMode: 'consolidated',
    includeSerialNumbers: true,
    dateFormat: 'DD/MM/YYYY',
    includeProofLinks: true,
    templateId: defaultTemplate.id,
    format: 'xlsx',
  }));

  const [templateModalMode, setTemplateModalMode] = useState<'custom' | 'uploaded' | null>(null);
  const [presetNameInput, setPresetNameInput] = useState('');
  const [presetShared, setPresetShared] = useState(false);
  const [showPresetForm, setShowPresetForm] = useState(false);
  const [generateStatus, setGenerateStatus] = useState<MorphButtonStatus>('idle');
  const [blankDownloading, setBlankDownloading] = useState(false);

  const selectedTemplate: ReportTemplate = useMemo(
    () =>
      templates.find((t) => t.id === config.templateId) ??
      templates[0] ??
      BUILTIN_REPORT_TEMPLATES[0]!,
    [templates, config.templateId],
  );

  // Merge user directory students + students derived from visible OD snapshots
  const selectableStudents = useMemo<UserProfile[]>(() => {
    const map = new Map<string, UserProfile>();
    directoryStudents.forEach((s) => map.set(s.uid, s));
    requests.forEach((r) => {
      if (!map.has(r.studentId)) {
        map.set(r.studentId, {
          uid: r.studentId,
          name: r.studentSnapshot.name,
          email: r.studentSnapshot.email,
          registerNumber: r.studentSnapshot.registerNumber,
          role: 'student',
          departmentId: r.studentSnapshot.departmentId,
          departmentCode: r.studentSnapshot.departmentCode,
          departmentName: r.studentSnapshot.departmentName,
          year: r.studentSnapshot.year,
          section: r.studentSnapshot.section,
          classAdvisorId: r.studentSnapshot.classAdvisorId,
          isActive: true,
          createdAt: r.createdAt,
          updatedAt: r.updatedAt,
        });
      }
    });
    return Array.from(map.values()).sort((a, b) =>
      (a.registerNumber ?? a.name).localeCompare(b.registerNumber ?? b.name),
    );
  }, [directoryStudents, requests]);

  const availableEvents = useMemo(() => {
    const set = new Set<string>();
    requests.forEach((r) => {
      const title = (r.activityName ?? r.workTitle ?? r.eventName).trim();
      if (title) set.add(title);
    });
    return Array.from(set).sort();
  }, [requests]);

  const availableAcademicYears = useMemo(() => {
    const set = new Set<string>(['2026-27', '2025-26', '2024-25']);
    requests.forEach((r) => {
      set.add(deriveAcademicYearAndSemester(r.odStartDate || r.createdAt).academicYear);
    });
    return Array.from(set).sort().reverse();
  }, [requests]);

  const previewResult = useMemo(() => {
    if (!user) return { groups: [], matchedRequests: [], totalRows: 0 };
    try {
      return buildReportGroups(user, requests, config, selectedTemplate);
    } catch {
      return { groups: [], matchedRequests: [], totalRows: 0 };
    }
  }, [user, requests, config, selectedTemplate]);

  if (loadingRequests || !user) return <DashboardSkeleton />;

  const visibleScopeOptions = STAFF_SCOPE_OPTIONS.filter((opt) => !opt.hodOnly || isHod);
  const includedColumnCount = config.columns.filter((c) => c.included).length;

  const handleDatasetChange = (dataset: ReportDatasetType) => {
    const matchingTpl =
      templates.find((t) => t.datasetHint === dataset) ?? selectedTemplate;
    setConfig((prev) => ({
      ...prev,
      dataset,
      templateId: matchingTpl.id,
      columns: buildDefaultColumnsForDataset(dataset, matchingTpl),
      includeProofLinks:
        dataset === 'internal_department_work' ? false : prev.includeProofLinks,
      sortBy: dataset === 'class_department_stats' ? 'statsGroup' : prev.sortBy,
    }));
  };

  const handleSelectTemplate = (tpl: ReportTemplate) => {
    const nextDataset = tpl.datasetHint ?? config.dataset;
    const cols = buildDefaultColumnsForDataset(nextDataset, tpl);
    setConfig((prev) => ({
      ...prev,
      dataset: nextDataset,
      templateId: tpl.id,
      dateFormat: tpl.dateFormat,
      columns: cols,
      includeProofLinks:
        nextDataset === 'internal_department_work' ? false : prev.includeProofLinks,
    }));
  };

  const handleLoadPreset = (preset: ReportPreset) => {
    const targetTpl = templates.find((t) => t.id === preset.config.templateId) ?? selectedTemplate;
    setConfig({
      ...preset.config,
      scope: { ...preset.config.scope, departmentId: user.departmentId },
      templateId: targetTpl.id,
    });
    showToast({
      variant: 'success',
      title: 'Preset loaded',
      description: preset.name,
    });
  };

  const handleSavePreset = async () => {
    if (presetNameInput.trim().length < 2) {
      showToast({
        variant: 'error',
        title: 'Preset name required',
        description: 'Enter at least 2 characters.',
      });
      return;
    }
    const toastId = showToast({ variant: 'pending', title: 'Saving report preset...' });
    try {
      await savePresetMut.mutateAsync({
        name: presetNameInput.trim(),
        isShared: isHod ? presetShared : false,
        config,
      });
      updateToast(toastId, {
        variant: 'success',
        title: 'Preset saved',
        description: presetNameInput.trim(),
      });
      setPresetNameInput('');
      setPresetShared(false);
      setShowPresetForm(false);
    } catch (err) {
      updateToast(toastId, {
        variant: 'error',
        title: 'Failed to save preset',
        description: err instanceof Error ? err.message : 'Try again.',
      });
    }
  };

  const handleDownloadBlank = async () => {
    setBlankDownloading(true);
    const toastId = showToast({
      variant: 'pending',
      title: 'Preparing blank template...',
      description: selectedTemplate.name,
    });
    try {
      const res = await generateMut.mutateAsync({
        requests,
        config,
        template: selectedTemplate,
        isBlank: true,
      });
      updateToast(toastId, {
        variant: 'success',
        title: 'Blank template downloaded',
        description: res.fileName,
      });
    } catch (err) {
      updateToast(toastId, {
        variant: 'error',
        title: 'Template export failed',
        description: err instanceof Error ? err.message : 'Unable to export blank template.',
      });
    } finally {
      setBlankDownloading(false);
    }
  };

  const handleGenerateReport = async () => {
    setGenerateStatus('loading');
    const toastId = showToast({
      variant: 'pending',
      title: 'Generating report...',
      description: `${previewResult.totalRows} records · ${config.format.toUpperCase()}`,
    });
    try {
      const res = await generateMut.mutateAsync({
        requests,
        config,
        template: selectedTemplate,
        isBlank: false,
      });
      setGenerateStatus('success');
      updateToast(toastId, {
        variant: 'success',
        title: 'Report downloaded',
        description: res.fileName,
      });
      setTimeout(() => setGenerateStatus('idle'), 1600);
    } catch (err) {
      setGenerateStatus('error');
      updateToast(toastId, {
        variant: 'error',
        title: 'Report failed',
        description: err instanceof Error ? err.message : 'Unable to generate report.',
      });
      setTimeout(() => setGenerateStatus('idle'), 1500);
    }
  };

  const scopeSummary = (() => {
    switch (config.scope.mode) {
      case 'single_student':
        return (
          selectableStudents.find((s) => s.uid === config.scope.studentId)?.name ??
          'Select 1 student'
        );
      case 'multiple_students':
        return `${config.scope.studentIds?.length ?? 0} selected student(s)`;
      case 'entire_class':
        return `Class ${config.scope.year ?? 'All'} ${BCA_DEPARTMENT.code} ${config.scope.section ?? 'All Sec'}`;
      case 'entire_department':
        return `${BCA_DEPARTMENT.code} Department`;
      case 'specific_event':
        return `${config.scope.eventNames?.length ?? 0} selected event(s)`;
      default:
        return 'Custom filtered records';
    }
  })();

  const toggleInScopeArray = <T extends string | number>(
    key:
      | 'years'
      | 'sections'
      | 'statuses'
      | 'odTypes'
      | 'eventCategories'
      | 'completionStatuses'
      | 'sportsResults'
      | 'eventNames',
    val: T,
  ) => {
    setConfig((prev) => {
      const current = (prev.scope[key] as T[] | undefined) ?? [];
      const exists = current.includes(val);
      const next = exists ? current.filter((x) => x !== val) : [...current, val];
      return { ...prev, scope: { ...prev.scope, [key]: next } };
    });
  };

  return (
    <PageTransition className="space-y-5 sm:space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--bg-elevated)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]">
            <Sparkles className="h-3 w-3" />
            <span>Universal Reporting Engine</span>
          </span>
          <h1 className="mt-2 text-xl sm:text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
            Universal Report Builder
          </h1>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
            Build authorized Excel, PDF, and CSV reports in three calm steps.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <AnimatedButton
            variant="secondary"
            size="sm"
            onClick={() => setTemplateModalMode('uploaded')}
          >
            <UploadCloud className="h-3.5 w-3.5" />
            <span>Upload .xlsx</span>
          </AnimatedButton>
          <AnimatedButton
            variant="primary"
            size="sm"
            onClick={() => setTemplateModalMode('custom')}
          >
            <Plus className="h-3.5 w-3.5" />
            <span>New Template</span>
          </AnimatedButton>
        </div>
      </div>

      {/* Slim Sticky Orientation Summary Bar */}
      <div className="sticky top-14 sm:top-16 z-20 -mx-1 px-1">
        <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-card)]/90 px-3.5 py-2.5 shadow-sm backdrop-blur-md">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 min-w-0 text-xs">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--bg-elevated)] px-2.5 py-0.5 font-semibold tabular-nums text-[var(--text-primary)]">
              <span className="h-1.5 w-1.5 rounded-full bg-[var(--status-approved)]" />
              {previewResult.totalRows} {previewResult.totalRows === 1 ? 'record' : 'records'}
            </span>
            <span className="truncate max-w-[220px] sm:max-w-[280px] font-medium text-[var(--text-primary)]">
              {selectedTemplate.name}
            </span>
            <span className="hidden md:inline text-[var(--text-tertiary)]">·</span>
            <span className="hidden md:inline truncate text-[11px] text-[var(--text-secondary)]">
              {scopeSummary} · {includedColumnCount} cols
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {activeStep !== 'preview' ? (
              <AnimatedButton
                variant="secondary"
                size="sm"
                onClick={() => setActiveStep('preview')}
              >
                <Eye className="h-3.5 w-3.5" />
                <span>Preview &amp; Export</span>
              </AnimatedButton>
            ) : (
              <AnimatedButton
                variant="primary"
                size="sm"
                disabled={includedColumnCount === 0 || generateStatus === 'loading'}
                isLoading={generateStatus === 'loading'}
                onClick={() => void handleGenerateReport()}
              >
                <Download className="h-3.5 w-3.5" />
                <span>Download {config.format.toUpperCase()}</span>
              </AnimatedButton>
            )}
          </div>
        </div>
      </div>

      {/* Step Pill Navigation */}
      <div
        role="tablist"
        aria-label="Report builder steps"
        className="flex flex-wrap gap-2"
      >
        {BUILDER_STEPS.map((step) => {
          const Icon = step.icon;
          const active = activeStep === step.id;
          return (
            <button
              key={step.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveStep(step.id)}
              className={cn(
                'inline-flex items-center gap-2 rounded-full border px-3.5 py-2 text-xs font-medium transition-all cursor-pointer',
                active
                  ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[var(--accent-ink)] shadow-sm'
                  : 'border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]',
              )}
            >
              <span
                className={cn(
                  'flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-semibold',
                  active
                    ? 'bg-[var(--accent-ink)]/15 text-[var(--accent-ink)]'
                    : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)]',
                )}
              >
                {step.stepNum}
              </span>
              <Icon className="h-3.5 w-3.5 hidden sm:inline" />
              <span className="hidden sm:inline">{step.label}</span>
              <span className="sm:hidden">{step.shortLabel}</span>
            </button>
          );
        })}
      </div>

      {/* STEP 1: Scope & Filters */}
      {activeStep === 'scope' && (
        <div className="space-y-5">
          {/* Quick Presets Shelf */}
          {presets.length > 0 && (
            <div className="space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-tertiary)]">
                Saved &amp; Built-In Presets
              </p>
              <div className="flex flex-wrap gap-2">
                {presets.map((p) => {
                  const isCustomSaved =
                    p.id.startsWith('preset_') &&
                    p.ownerId === user.uid &&
                    !p.id.includes('_student_') &&
                    ![
                      'preset_iso_f16',
                      'preset_iii_bca_achievements',
                      'preset_sports_all',
                      'preset_internal_od',
                    ].includes(p.id);
                  return (
                    <div
                      key={p.id}
                      className="inline-flex items-center gap-1 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-card)] pl-3 pr-2 py-1 text-xs"
                    >
                      <button
                        type="button"
                        onClick={() => handleLoadPreset(p)}
                        className="font-medium text-[var(--text-primary)] hover:underline cursor-pointer"
                      >
                        {p.name}
                      </button>
                      {p.isShared && (
                        <span className="rounded-full bg-[var(--status-pending-bg)] px-1.5 py-0.5 text-[9.5px] font-semibold text-[var(--status-pending)]">
                          Shared
                        </span>
                      )}
                      {isCustomSaved && (
                        <button
                          type="button"
                          aria-label={`Delete preset ${p.name}`}
                          onClick={() => void deletePresetMut.mutateAsync(p.id)}
                          className="ml-1 text-[var(--text-tertiary)] hover:text-[var(--status-rejected)] cursor-pointer"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Dataset Selector */}
          <SurfaceGlowCard className="p-4 sm:p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Layers className="h-4 w-4 text-[var(--text-secondary)]" />
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Dataset
              </h2>
            </div>
            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
              {REPORT_DATASET_OPTIONS.map((opt) => {
                const active = config.dataset === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleDatasetChange(opt.id)}
                    className={cn(
                      'rounded-2xl border p-3.5 text-left transition-colors cursor-pointer',
                      active
                        ? 'border-[var(--accent-primary)] bg-[var(--bg-elevated)]'
                        : 'border-[var(--border-hairline)] bg-[var(--bg-inset)] hover:border-[var(--border-strong)]',
                    )}
                  >
                    <p className="text-xs font-semibold text-[var(--text-primary)]">{opt.label}</p>
                    <p className="mt-1 text-[11px] leading-snug text-[var(--text-secondary)]">
                      {opt.description}
                    </p>
                  </button>
                );
              })}
            </div>
          </SurfaceGlowCard>

          {/* Scope & Filters */}
          <SurfaceGlowCard className="p-4 sm:p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Filter className="h-4 w-4 text-[var(--text-secondary)]" />
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Scope &amp; Filters
              </h2>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {visibleScopeOptions.map((opt) => {
                const active = config.scope.mode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() =>
                      setConfig((prev) => ({
                        ...prev,
                        scope: {
                          ...prev.scope,
                          mode: opt.id,
                          departmentId: BCA_DEPARTMENT.id,
                        },
                      }))
                    }
                    className={cn(
                      'rounded-full border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer',
                      active
                        ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[var(--accent-ink)]'
                        : 'border-[var(--border-hairline)] bg-[var(--bg-inset)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                    )}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            {(config.scope.mode === 'single_student' ||
              config.scope.mode === 'multiple_students') && (
              <StudentMultiSelector
                mode={config.scope.mode}
                students={selectableStudents}
                selectedId={config.scope.studentId}
                selectedIds={config.scope.studentIds ?? []}
                onSelectSingle={(uid) =>
                  setConfig((prev) => ({ ...prev, scope: { ...prev.scope, studentId: uid } }))
                }
                onChangeMultiple={(uids) =>
                  setConfig((prev) => ({ ...prev, scope: { ...prev.scope, studentIds: uids } }))
                }
              />
            )}

            {config.scope.mode === 'entire_class' && (
              <div className="grid gap-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-inset)] p-3.5 sm:grid-cols-3">
                <FormSelect
                  label="Year"
                  value={String(config.scope.year ?? '')}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      scope: {
                        ...prev.scope,
                        year: e.target.value ? Number(e.target.value) : undefined,
                      },
                    }))
                  }
                >
                  <option value="">All Years</option>
                  {BCA_YEARS.map((y) => (
                    <option key={y} value={y}>
                      {y === 1 ? '1st Year (I BCA)' : y === 2 ? '2nd Year (II BCA)' : '3rd Year (III BCA)'}
                    </option>
                  ))}
                </FormSelect>
                <FormSelect
                  label="Section"
                  value={config.scope.section ?? 'ALL'}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      scope: { ...prev.scope, section: e.target.value },
                    }))
                  }
                >
                  <option value="ALL">All Sections</option>
                  {BCA_DEPARTMENT.sections.map((sec) => (
                    <option key={sec} value={sec}>
                      Section {sec}
                    </option>
                  ))}
                </FormSelect>
                <FormSelect
                  label="Academic Year"
                  value={config.scope.academicYear ?? 'ALL'}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      scope: { ...prev.scope, academicYear: e.target.value },
                    }))
                  }
                >
                  <option value="ALL">All Academic Years</option>
                  {availableAcademicYears.map((ay) => (
                    <option key={ay} value={ay}>
                      {ay}
                    </option>
                  ))}
                </FormSelect>
              </div>
            )}

            {config.scope.mode === 'specific_event' && (
              <div className="space-y-2 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-inset)] p-3.5">
                <p className="text-xs font-medium text-[var(--text-primary)]">
                  Select One or Multiple Events
                </p>
                {availableEvents.length === 0 ? (
                  <p className="text-xs text-[var(--text-tertiary)]">No events available yet.</p>
                ) : (
                  <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto">
                    {availableEvents.map((ev) => {
                      const selected = (config.scope.eventNames ?? []).includes(ev);
                      return (
                        <button
                          key={ev}
                          type="button"
                          onClick={() => toggleInScopeArray('eventNames', ev)}
                          className={cn(
                            'inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium cursor-pointer',
                            selected
                              ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[var(--accent-ink)]'
                              : 'border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-secondary)]',
                          )}
                        >
                          {selected && <Check className="h-3 w-3" />}
                          <span>{ev}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Shared Academic Year, Semester & Date Range Filters */}
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <FormSelect
                label="Academic Year"
                value={config.scope.academicYear ?? 'ALL'}
                onChange={(e) =>
                  setConfig((prev) => ({
                    ...prev,
                    scope: { ...prev.scope, academicYear: e.target.value },
                  }))
                }
              >
                <option value="ALL">All Academic Years</option>
                {availableAcademicYears.map((ay) => (
                  <option key={ay} value={ay}>
                    {ay}
                  </option>
                ))}
              </FormSelect>

              <FormSelect
                label="Semester"
                value={config.scope.semester ?? 'All'}
                onChange={(e) =>
                  setConfig((prev) => ({
                    ...prev,
                    scope: {
                      ...prev.scope,
                      semester: e.target.value as 'Odd' | 'Even' | 'All',
                    },
                  }))
                }
              >
                <option value="All">All Semesters</option>
                <option value="Odd">Odd (Jul–Dec)</option>
                <option value="Even">Even (Jan–Jun)</option>
              </FormSelect>

              <FormInput
                type="date"
                label="From Date"
                value={config.scope.dateFrom ?? ''}
                onChange={(e) =>
                  setConfig((prev) => ({
                    ...prev,
                    scope: { ...prev.scope, dateFrom: e.target.value || undefined },
                  }))
                }
              />

              <FormInput
                type="date"
                label="To Date"
                value={config.scope.dateTo ?? ''}
                onChange={(e) =>
                  setConfig((prev) => ({
                    ...prev,
                    scope: { ...prev.scope, dateTo: e.target.value || undefined },
                  }))
                }
              />
            </div>

            {/* Multi-chip filters for Status, OD Type, Event Category & Sports Outcomes */}
            <div className="space-y-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-inset)] p-4 text-xs">
              {config.scope.mode !== 'entire_class' && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-medium text-[var(--text-secondary)] mr-1">
                    Class Years:
                  </span>
                  {BCA_YEARS.map((yr) => {
                    const active = (config.scope.years ?? []).includes(yr);
                    return (
                      <button
                        key={yr}
                        type="button"
                        onClick={() => toggleInScopeArray('years', yr)}
                        className={cn(
                          'rounded-full border px-2.5 py-0.5 text-[11px] font-medium cursor-pointer',
                          active
                            ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[var(--accent-ink)]'
                            : 'border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-secondary)]',
                        )}
                      >
                        {yr === 1 ? 'I BCA' : yr === 2 ? 'II BCA' : 'III BCA'}
                      </button>
                    );
                  })}
                  {BCA_DEPARTMENT.sections.map((sec) => {
                    const active = (config.scope.sections ?? []).includes(sec);
                    return (
                      <button
                        key={sec}
                        type="button"
                        onClick={() => toggleInScopeArray('sections', sec)}
                        className={cn(
                          'rounded-full border px-2.5 py-0.5 text-[11px] font-medium cursor-pointer',
                          active
                            ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[var(--accent-ink)]'
                            : 'border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-secondary)]',
                        )}
                      >
                        Sec {sec}
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-medium text-[var(--text-secondary)] mr-1">
                  Approval Status:
                </span>
                {STATUS_FILTER_OPTIONS.map((st) => {
                  const active = (config.scope.statuses ?? []).includes(st.id);
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => toggleInScopeArray('statuses', st.id)}
                      className={cn(
                        'rounded-full border px-2.5 py-0.5 text-[11px] font-medium cursor-pointer',
                        active
                          ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[var(--accent-ink)]'
                          : 'border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-secondary)]',
                      )}
                    >
                      {st.label}
                    </button>
                  );
                })}
              </div>

              {config.dataset !== 'internal_department_work' && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-medium text-[var(--text-secondary)] mr-1">
                    Categories:
                  </span>
                  {EVENT_CATEGORIES.map((cat) => {
                    const active = (config.scope.eventCategories ?? []).includes(
                      cat as EventCategory,
                    );
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => toggleInScopeArray('eventCategories', cat as EventCategory)}
                        className={cn(
                          'rounded-full border px-2.5 py-0.5 text-[11px] font-medium cursor-pointer',
                          active
                            ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[var(--accent-ink)]'
                            : 'border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-secondary)]',
                        )}
                      >
                        {cat}
                      </button>
                    );
                  })}
                </div>
              )}

              {(config.dataset === 'sports' || config.dataset === 'student_achievements') && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-medium text-[var(--text-secondary)] mr-1">
                    Achievement Outcomes:
                  </span>
                  {SPORTS_RESULTS.map((res) => {
                    const active = (config.scope.sportsResults ?? []).includes(
                      res as SportsResultType,
                    );
                    return (
                      <button
                        key={res}
                        type="button"
                        onClick={() => toggleInScopeArray('sportsResults', res as SportsResultType)}
                        className={cn(
                          'rounded-full border px-2.5 py-0.5 text-[11px] font-medium cursor-pointer',
                          active
                            ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[var(--accent-ink)]'
                            : 'border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-secondary)]',
                        )}
                      >
                        {res}
                      </button>
                    );
                  })}
                </div>
              )}

              {config.dataset === 'all_od' && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-medium text-[var(--text-secondary)] mr-1">
                    Workflows:
                  </span>
                  {(
                    [
                      { id: 'event_participation', label: 'Event Participation' },
                      { id: 'internal_department_work', label: 'Internal Work' },
                      { id: 'sports', label: 'Sports OD' },
                    ] as Array<{ id: OdType; label: string }>
                  ).map((wf) => {
                    const active = (config.scope.odTypes ?? []).includes(wf.id);
                    return (
                      <button
                        key={wf.id}
                        type="button"
                        onClick={() => toggleInScopeArray('odTypes', wf.id)}
                        className={cn(
                          'rounded-full border px-2.5 py-0.5 text-[11px] font-medium cursor-pointer',
                          active
                            ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[var(--accent-ink)]'
                            : 'border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-secondary)]',
                        )}
                      >
                        {wf.label}
                      </button>
                    );
                  })}
                </div>
              )}

              <FormInput
                label="Keyword Search"
                placeholder="Filter by event, organizer, register no, or OD reference..."
                value={config.scope.searchText ?? ''}
                onChange={(e) =>
                  setConfig((prev) => ({
                    ...prev,
                    scope: { ...prev.scope, searchText: e.target.value || undefined },
                  }))
                }
              />
            </div>
          </SurfaceGlowCard>

          <div className="flex justify-end">
            <AnimatedButton
              variant="primary"
              onClick={() => setActiveStep('template')}
            >
              <span>Next: Template &amp; Columns</span>
              <ArrowRight className="h-4 w-4" />
            </AnimatedButton>
          </div>
        </div>
      )}

      {/* STEP 2: Template & Columns */}
      {activeStep === 'template' && (
        <div className="space-y-5">
          {/* Report Template Library */}
          <SurfaceGlowCard className="p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Building2 className="h-4 w-4 text-[var(--text-secondary)]" />
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                  Report Template Library
                </h2>
              </div>
              <span className="text-[11px] text-[var(--text-secondary)]">
                Built-in, custom, and uploaded .xlsx formats
              </span>
            </div>

            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {templates.map((tpl) => {
                const active = selectedTemplate.id === tpl.id;
                return (
                  <div
                    key={tpl.id}
                    className={cn(
                      'relative flex flex-col justify-between gap-2 rounded-2xl border p-3.5 transition-colors',
                      active
                        ? 'border-[var(--accent-primary)] bg-[var(--bg-elevated)]'
                        : 'border-[var(--border-hairline)] bg-[var(--bg-inset)] hover:border-[var(--border-strong)]',
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => handleSelectTemplate(tpl)}
                      className="text-left cursor-pointer space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1 rounded-full bg-[var(--bg-card)] px-2 py-0.5 text-[10px] font-semibold uppercase text-[var(--text-secondary)]">
                          <FileSpreadsheet className="h-2.5 w-2.5" />
                          {tpl.kind}
                        </span>
                        {tpl.docCode && (
                          <span className="font-mono text-[10px] text-[var(--text-tertiary)]">
                            {tpl.docCode}
                          </span>
                        )}
                      </div>
                      <p className="text-xs font-semibold text-[var(--text-primary)]">{tpl.name}</p>
                      <p className="text-[11px] leading-snug text-[var(--text-secondary)]">
                        {tpl.description}
                      </p>
                    </button>
                    {tpl.kind !== 'builtin' && (tpl.ownerId === user.uid || isHod) && (
                      <button
                        type="button"
                        aria-label={`Delete template ${tpl.name}`}
                        onClick={() => void deleteTemplateMut.mutateAsync(tpl.id)}
                        className="self-end inline-flex items-center gap-1 text-[10.5px] text-[var(--text-tertiary)] hover:text-[var(--status-rejected)] cursor-pointer"
                      >
                        <Trash2 className="h-3 w-3" /> Remove
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </SurfaceGlowCard>

          {/* Customizable Columns, Grouping & Sorting */}
          <SurfaceGlowCard className="p-4 sm:p-5">
            <ColumnCustomizer
              dataset={config.dataset}
              columns={config.columns}
              sortBy={config.sortBy}
              sortDirection={config.sortDirection}
              grouping={config.grouping}
              sheetMode={config.sheetMode}
              dateFormat={config.dateFormat}
              includeSerialNumbers={config.includeSerialNumbers}
              includeProofLinks={config.includeProofLinks}
              onChangeColumns={(columns) => setConfig((prev) => ({ ...prev, columns }))}
              onChangeOptions={(patch) => setConfig((prev) => ({ ...prev, ...patch }))}
              onResetDefaults={() =>
                setConfig((prev) => ({
                  ...prev,
                  columns: buildDefaultColumnsForDataset(prev.dataset, selectedTemplate),
                  dateFormat: selectedTemplate.dateFormat,
                }))
              }
            />
          </SurfaceGlowCard>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <AnimatedButton
              variant="secondary"
              onClick={() => setActiveStep('scope')}
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Scope &amp; Filters</span>
            </AnimatedButton>
            <AnimatedButton
              variant="primary"
              onClick={() => setActiveStep('preview')}
            >
              <span>Next: Preview &amp; Export</span>
              <ArrowRight className="h-4 w-4" />
            </AnimatedButton>
          </div>
        </div>
      )}

      {/* STEP 3: Preview & Export */}
      {activeStep === 'preview' && (
        <div className="space-y-5">
          {/* Save Preset Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-[var(--text-secondary)]">
              Review the live output below, export a populated file or blank template, or save this setup for reuse.
            </p>
            <AnimatedButton
              variant="secondary"
              size="sm"
              onClick={() => setShowPresetForm((v) => !v)}
            >
              <BookmarkPlus className="h-3.5 w-3.5" />
              <span>Save Preset</span>
            </AnimatedButton>
          </div>

          {showPresetForm && (
            <SurfaceGlowCard className="p-4 space-y-3">
              <div className="grid gap-3 sm:grid-cols-2 sm:items-end">
                <FormInput
                  label="Preset Name"
                  placeholder="e.g. III BCA ISO F16 Odd Sem"
                  value={presetNameInput}
                  onChange={(e) => setPresetNameInput(e.target.value)}
                />
                <div className="flex flex-wrap items-center gap-2">
                  {isHod && (
                    <label className="inline-flex items-center gap-1.5 text-xs text-[var(--text-secondary)] cursor-pointer mr-2">
                      <input
                        type="checkbox"
                        checked={presetShared}
                        onChange={(e) => setPresetShared(e.target.checked)}
                      />
                      <span>Share with BCA staff</span>
                    </label>
                  )}
                  <AnimatedButton variant="primary" size="sm" onClick={() => void handleSavePreset()}>
                    Save Configuration
                  </AnimatedButton>
                  <AnimatedButton variant="ghost" size="sm" onClick={() => setShowPresetForm(false)}>
                    Cancel
                  </AnimatedButton>
                </div>
              </div>
            </SurfaceGlowCard>
          )}

          {/* Preview, Blank Download, & Final Report Generation */}
          <ReportPreviewCard
            config={config}
            template={selectedTemplate}
            groups={previewResult.groups}
            totalRows={previewResult.totalRows}
            scopeSummary={scopeSummary}
            generateStatus={generateStatus}
            blankDownloading={blankDownloading}
            onChangeFormat={(format) => setConfig((prev) => ({ ...prev, format }))}
            onDownloadBlank={() => void handleDownloadBlank()}
            onGenerateReport={() => void handleGenerateReport()}
          />

          {/* Recent Audit / Export Activity */}
          {exportLogs.length > 0 && (
            <SurfaceGlowCard className="p-4 sm:p-5 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
                <Calendar className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
                <span>Recent Report Exports Audit</span>
              </div>
              <div className="divide-y divide-[var(--border-hairline)]/60 text-xs">
                {exportLogs.slice(0, 6).map((exp) => (
                  <div
                    key={exp.id}
                    className="flex flex-col gap-0.5 py-2 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <span className="font-medium text-[var(--text-primary)]">{exp.fileName}</span>{' '}
                      <span className="text-[11px] text-[var(--text-secondary)]">
                        · {exp.exportType === 'blank_template' ? 'Blank Format' : `${exp.recordCount} rows`} ·{' '}
                        {exp.templateName}
                      </span>
                    </div>
                    <span className="shrink-0 text-[11px] text-[var(--text-tertiary)]">
                      {exp.actorName} · {formatRelativeTime(exp.createdAt)}
                    </span>
                  </div>
                ))}
              </div>
            </SurfaceGlowCard>
          )}

          <div className="flex justify-start">
            <AnimatedButton
              variant="secondary"
              onClick={() => setActiveStep('template')}
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Template &amp; Columns</span>
            </AnimatedButton>
          </div>
        </div>
      )}

      {templateModalMode && (
        <TemplateLibraryModal
          open={Boolean(templateModalMode)}
          initialMode={templateModalMode}
          isHod={isHod}
          onClose={() => setTemplateModalMode(null)}
          onSaveTemplate={async (tpl) => {
            const saved = await saveTemplateMut.mutateAsync(tpl);
            handleSelectTemplate(saved);
            showToast({
              variant: 'success',
              title: 'Template saved to library',
              description: saved.name,
            });
          }}
        />
      )}
    </PageTransition>
  );
}

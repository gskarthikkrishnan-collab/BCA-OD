import { useRef, useState } from 'react';
import { AlertTriangle, FileSpreadsheet, UploadCloud } from 'lucide-react';
import { AnimatedModal } from '@/components/ui/AnimatedModal';
import { AnimatedButton } from '@/components/ui/AnimatedButton';
import { FormInput, FormSelect } from '@/components/ui/FormInput';
import { parseUploadedExcelTemplate } from '@/lib/reporting/excelTemplateParser';
import { REPORT_FIELD_DEFINITIONS } from '@/lib/reporting/reportCatalog';
import { BCA_DEPARTMENT, DEFAULT_SYSTEM_SETTINGS } from '@/lib/seedData';
import type {
  ReportAlignment,
  ReportDateFormat,
  ReportFieldId,
  ReportOrientation,
  ReportTemplate,
  UploadedTemplateMeta,
} from '@/types/reporting';

interface TemplateLibraryModalProps {
  open: boolean;
  initialMode: 'custom' | 'uploaded';
  isHod: boolean;
  onClose: () => void;
  onSaveTemplate: (template: ReportTemplate) => Promise<void>;
}

export function TemplateLibraryModal({
  open,
  initialMode,
  isHod,
  onClose,
  onSaveTemplate,
}: TemplateLibraryModalProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [tab, setTab] = useState<'custom' | 'uploaded'>(initialMode);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [reportTitle, setReportTitle] = useState('CUSTOM ON-DUTY REPORT');
  const [institutionName, setInstitutionName] = useState(DEFAULT_SYSTEM_SETTINGS.institutionName);
  const [departmentName, setDepartmentName] = useState(BCA_DEPARTMENT.name);
  const [docCode, setDocCode] = useState('BCA / CUSTOM / 01');
  const [footerText, setFooterText] = useState('Generated via Digital OD Portal');
  const [signaturesRaw, setSignaturesRaw] = useState('Faculty Advisor, Head of Department');
  const [dateFormat, setDateFormat] = useState<ReportDateFormat>('DD/MM/YYYY');
  const [orientation, setOrientation] = useState<ReportOrientation>('landscape');
  const [alignment, setAlignment] = useState<ReportAlignment>('left');
  const [fontSize, setFontSize] = useState(10);
  const [borders, setBorders] = useState(true);
  const [showLogo, setShowLogo] = useState(true);
  const [includeSummarySheet, setIncludeSummarySheet] = useState(true);
  const [showEmptyValues, setShowEmptyValues] = useState(true);
  const [isShared, setIsShared] = useState(true);
  const [studentAllowed, setStudentAllowed] = useState(false);

  const [uploadedMeta, setUploadedMeta] = useState<UploadedTemplateMeta | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    try {
      const parsed = await parseUploadedExcelTemplate(file);
      setUploadedMeta(parsed);
      if (!name.trim()) {
        setName(file.name.replace(/\.xlsx$/i, ''));
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to parse Excel template.');
      setUploadedMeta(null);
    }
  };

  const handleSave = async () => {
    setErrorMsg(null);
    if (name.trim().length < 3) {
      setErrorMsg('Enter a template name (at least 3 characters).');
      return;
    }
    if (tab === 'uploaded' && !uploadedMeta) {
      setErrorMsg('Upload a valid .xlsx Excel template file first.');
      return;
    }

    const mappedFields: ReportFieldId[] = uploadedMeta
      ? (Object.values(uploadedMeta.columnMappings).filter(Boolean) as ReportFieldId[])
      : [
          'serialNumber',
          'registerNumber',
          'studentName',
          'className',
          'eventName',
          'organizer',
          'odDate',
          'approvalStatus',
        ];

    const now = new Date().toISOString();
    const tpl: ReportTemplate = {
      id: `tpl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: name.trim(),
      description:
        description.trim() ||
        (tab === 'uploaded'
          ? `Uploaded Excel mapping (${uploadedMeta?.sourceFileName})`
          : 'Custom institutional report format'),
      kind: tab,
      departmentId: BCA_DEPARTMENT.id,
      isShared: isHod ? isShared : false,
      studentAllowed,
      reportTitle: reportTitle.trim() || name.trim().toUpperCase(),
      institutionName: institutionName.trim() || DEFAULT_SYSTEM_SETTINGS.institutionName,
      departmentName: departmentName.trim() || BCA_DEPARTMENT.name,
      docCode: docCode.trim() || undefined,
      showLogo,
      footerText: footerText.trim(),
      signatureLabels: signaturesRaw
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      dateFormat,
      borders,
      fontSize,
      alignment,
      orientation,
      showEmptyValues,
      emptyValueText: '—',
      includeSummarySheet,
      defaultFields: mappedFields.length > 0 ? mappedFields : ['serialNumber', 'studentName', 'eventName'],
      uploadedMeta: tab === 'uploaded' ? uploadedMeta ?? undefined : undefined,
      createdAt: now,
      updatedAt: now,
    };

    setSaving(true);
    try {
      await onSaveTemplate(tpl);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save template.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AnimatedModal
      open={open}
      onClose={onClose}
      title="Create or Upload Report Template"
      subtitle="Design a reusable institutional format or map an existing .xlsx workbook."
      maxWidthClass="max-w-2xl"
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-inset)] p-1">
          {(
            [
              { id: 'custom', label: 'Custom Designer' },
              { id: 'uploaded', label: 'Upload .xlsx Template' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`rounded-full py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                tab === item.id
                  ? 'bg-[var(--bg-card)] text-[var(--text-primary)] shadow-xs'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <FormInput
            label="Template Name"
            placeholder="e.g. BCA Hackathon Compliance"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <FormInput
            label="Document Reference Code"
            placeholder="e.g. AASC / ISO / F16"
            value={docCode}
            onChange={(e) => setDocCode(e.target.value)}
          />
        </div>

        <FormInput
          label="Report Header Title"
          value={reportTitle}
          onChange={(e) => setReportTitle(e.target.value)}
        />

        <div className="grid gap-3 sm:grid-cols-2">
          <FormInput
            label="Institution Name"
            value={institutionName}
            onChange={(e) => setInstitutionName(e.target.value)}
          />
          <FormInput
            label="Department Name"
            value={departmentName}
            onChange={(e) => setDepartmentName(e.target.value)}
          />
        </div>

        {tab === 'uploaded' && (
          <div className="space-y-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-inset)] p-4">
            <input
              ref={fileRef}
              type="file"
              accept=".xlsx"
              className="hidden"
              onChange={handleFilePick}
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-0.5">
                <p className="text-xs font-semibold text-[var(--text-primary)]">
                  Upload .xlsx Reference Template
                </p>
                <p className="text-[11px] text-[var(--text-secondary)]">
                  Macros (.xlsm) and legacy .xls are blocked. Detected headings map directly to OD fields.
                </p>
              </div>
              <AnimatedButton variant="secondary" size="sm" onClick={() => fileRef.current?.click()}>
                <UploadCloud className="h-3.5 w-3.5" />
                <span>{uploadedMeta ? 'Replace .xlsx' : 'Choose .xlsx'}</span>
              </AnimatedButton>
            </div>

            {uploadedMeta && (
              <div className="space-y-3 border-t border-[var(--border-hairline)] pt-3">
                <div className="flex items-center gap-2 text-xs font-medium text-[var(--status-approved)]">
                  <FileSpreadsheet className="h-4 w-4 shrink-0" />
                  <span>
                    {uploadedMeta.sourceFileName} · Sheet &ldquo;{uploadedMeta.sheetName}&rdquo; · Header row{' '}
                    {uploadedMeta.headerRowIndex}
                  </span>
                </div>

                {uploadedMeta.warnings.length > 0 && (
                  <div className="space-y-1 rounded-xl border border-[var(--status-pending-border)] bg-[var(--status-pending-bg)] p-3 text-[11px] text-[var(--status-pending)]">
                    <p className="flex items-center gap-1.5 font-semibold">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      <span>Template Warnings</span>
                    </p>
                    {uploadedMeta.warnings.map((w, i) => (
                      <p key={i}>• {w}</p>
                    ))}
                  </div>
                )}

                <div className="max-h-52 space-y-2 overflow-y-auto pr-1">
                  {uploadedMeta.detectedHeaders.map((hdr) => (
                    <div
                      key={hdr}
                      className="grid grid-cols-1 gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-card)] p-2.5 text-xs sm:grid-cols-2 sm:items-center"
                    >
                      <span className="truncate font-medium text-[var(--text-primary)]">{hdr}</span>
                      <select
                        aria-label={`Map column ${hdr}`}
                        value={uploadedMeta.columnMappings[hdr] ?? ''}
                        onChange={(e) => {
                          const val = e.target.value as ReportFieldId | '';
                          setUploadedMeta((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  columnMappings: { ...prev.columnMappings, [hdr]: val },
                                }
                              : prev,
                          );
                        }}
                        className="h-8 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-2 text-xs text-[var(--text-primary)]"
                      >
                        <option value="">Ignore / Leave Blank</option>
                        {REPORT_FIELD_DEFINITIONS.map((def) => (
                          <option key={def.id} value={def.id}>
                            {def.label} ({def.group})
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <FormSelect
            label="Orientation"
            value={orientation}
            onChange={(e) => setOrientation(e.target.value as ReportOrientation)}
          >
            <option value="landscape">Landscape</option>
            <option value="portrait">Portrait</option>
          </FormSelect>
          <FormSelect
            label="Date Format"
            value={dateFormat}
            onChange={(e) => setDateFormat(e.target.value as ReportDateFormat)}
          >
            <option value="DD/MM/YYYY">DD/MM/YYYY</option>
            <option value="DD-MMM-YYYY">DD-MMM-YYYY</option>
            <option value="YYYY-MM-DD">YYYY-MM-DD</option>
          </FormSelect>
          <FormSelect
            label="Text Align"
            value={alignment}
            onChange={(e) => setAlignment(e.target.value as ReportAlignment)}
          >
            <option value="left">Left</option>
            <option value="center">Center</option>
            <option value="right">Right</option>
          </FormSelect>
          <FormSelect
            label="Font Size"
            value={String(fontSize)}
            onChange={(e) => setFontSize(Number(e.target.value))}
          >
            <option value="9">9 pt</option>
            <option value="10">10 pt</option>
            <option value="11">11 pt</option>
            <option value="12">12 pt</option>
          </FormSelect>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <FormInput
            label="Signature Labels"
            hint="Comma separated"
            value={signaturesRaw}
            onChange={(e) => setSignaturesRaw(e.target.value)}
          />
          <FormInput
            label="Footer Text"
            value={footerText}
            onChange={(e) => setFooterText(e.target.value)}
          />
        </div>

        <FormInput
          label="Description"
          hint="Optional"
          placeholder="Notes on when to use this template"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />

        <div className="flex flex-wrap gap-3 text-xs">
          {[
            { label: 'Table Borders', value: borders, set: setBorders },
            { label: 'Summary Sheet', value: includeSummarySheet, set: setIncludeSummarySheet },
            { label: 'College Logo Header', value: showLogo, set: setShowLogo },
            { label: 'Show Empty Placeholder (—)', value: showEmptyValues, set: setShowEmptyValues },
            { label: 'Allow Student Blank Download', value: studentAllowed, set: setStudentAllowed },
            ...(isHod ? [{ label: 'Share Across BCA Staff', value: isShared, set: setIsShared }] : []),
          ].map((opt) => (
            <label key={opt.label} className="inline-flex items-center gap-1.5 cursor-pointer text-[var(--text-secondary)]">
              <input
                type="checkbox"
                checked={opt.value}
                onChange={(e) => opt.set(e.target.checked)}
                className="rounded border-[var(--border-strong)]"
              />
              <span>{opt.label}</span>
            </label>
          ))}
        </div>

        {errorMsg && (
          <div className="rounded-xl border border-[var(--status-rejected-border)] bg-[var(--status-rejected-bg)] px-3.5 py-2.5 text-xs text-[var(--status-rejected)]">
            {errorMsg}
          </div>
        )}

        <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
          <AnimatedButton variant="ghost" onClick={onClose} className="w-full sm:w-auto">
            Cancel
          </AnimatedButton>
          <AnimatedButton
            variant="primary"
            isLoading={saving}
            onClick={() => void handleSave()}
            className="w-full sm:w-auto"
          >
            Save Template
          </AnimatedButton>
        </div>
      </div>
    </AnimatedModal>
  );
}

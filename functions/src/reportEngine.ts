import ExcelJS from 'exceljs';
import JSZip from 'jszip';
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib';
import type { OdRequestRecord, UserRecord } from './types';

export interface ServerColumnConfig {
  fieldId: string;
  header: string;
  included: boolean;
  order: number;
  width?: number;
}

export interface ServerTemplateConfig {
  id: string;
  name: string;
  kind: 'builtin' | 'custom' | 'uploaded';
  studentAllowed: boolean;
  reportTitle: string;
  institutionName: string;
  departmentName: string;
  docCode?: string;
  footerText: string;
  signatureLabels: string[];
  dateFormat: 'YYYY-MM-DD' | 'DD/MM/YYYY' | 'DD-MMM-YYYY';
  borders: boolean;
  fontSize: number;
  alignment: 'left' | 'center' | 'right';
  orientation: 'portrait' | 'landscape';
  showEmptyValues: boolean;
  emptyValueText: string;
  includeSummarySheet: boolean;
}

export interface ServerReportQueryConfig {
  dataset:
    | 'all_od'
    | 'event_participation'
    | 'internal_department_work'
    | 'sports'
    | 'student_achievements'
    | 'completion_verification'
    | 'class_department_stats';
  scope: {
    mode:
      | 'self'
      | 'single_student'
      | 'multiple_students'
      | 'entire_class'
      | 'entire_department'
      | 'specific_event'
      | 'custom_combination';
    studentId?: string;
    studentIds?: string[];
    departmentId?: string;
    year?: number;
    years?: number[];
    section?: string;
    sections?: string[];
    academicYear?: string;
    semester?: 'Odd' | 'Even' | 'All';
    eventNames?: string[];
    odTypes?: string[];
    eventCategories?: string[];
    statuses?: string[];
    completionStatuses?: string[];
    sportsResults?: string[];
    dateFrom?: string;
    dateTo?: string;
    searchText?: string;
  };
  columns: ServerColumnConfig[];
  sortBy: string;
  sortDirection: 'asc' | 'desc';
  grouping: string;
  sheetMode: 'consolidated' | 'per_group_sheets' | 'zip_workbooks';
  includeSerialNumbers: boolean;
  dateFormat: 'YYYY-MM-DD' | 'DD/MM/YYYY' | 'DD-MMM-YYYY';
  includeProofLinks: boolean;
  templateId: string;
  format: 'xlsx' | 'pdf' | 'csv';
}

export function sanitizeCell(value: string | number): string | number {
  if (typeof value === 'number') return value;
  const trimmed = value ?? '';
  if (!trimmed) return '';
  return /^[=+\-@\t\r]/.test(trimmed) ? `'${trimmed}` : trimmed;
}

function deriveAySem(isoOrDate?: string): { academicYear: string; semester: 'Odd' | 'Even' } {
  const date = isoOrDate ? new Date(isoOrDate) : new Date();
  const valid = !Number.isNaN(date.getTime()) ? date : new Date();
  const yr = valid.getFullYear();
  const mo = valid.getMonth() + 1;
  if (mo >= 7) {
    return { academicYear: `${yr}-${String(yr + 1).slice(-2)}`, semester: 'Odd' };
  }
  return { academicYear: `${yr - 1}-${String(yr).slice(-2)}`, semester: 'Even' };
}

function fmtDate(iso: string | undefined, fmt: ServerTemplateConfig['dateFormat']): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  if (fmt === 'DD/MM/YYYY') return `${dd}/${mm}/${yyyy}`;
  if (fmt === 'DD-MMM-YYYY') {
    const mon = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getMonth()];
    return `${dd}-${mon}-${yyyy}`;
  }
  return `${yyyy}-${mm}-${dd}`;
}

function isFacultyAuthorized(actor: UserRecord, req: OdRequestRecord): boolean {
  if (req.departmentId !== actor.departmentId) return false;
  if (req.odType === 'internal_department_work') {
    return !req.assignedFacultyId || req.assignedFacultyId === actor.uid;
  }
  if (req.odType === 'sports') {
    return (
      req.sportsCoordinatorId === actor.uid ||
      !req.studentSnapshot.classAdvisorId ||
      req.studentSnapshot.classAdvisorId === actor.uid
    );
  }
  return !req.studentSnapshot.classAdvisorId || req.studentSnapshot.classAdvisorId === actor.uid;
}

export function filterServerAuthorizedRecords(
  actor: UserRecord,
  all: OdRequestRecord[],
  config: ServerReportQueryConfig,
): OdRequestRecord[] {
  const roleScoped = all.filter((req) => {
    if (actor.role === 'student') return req.studentId === actor.uid;
    if (actor.role === 'hod') return req.departmentId === actor.departmentId;
    return isFacultyAuthorized(actor, req);
  });

  const q = config.scope.searchText?.trim().toLowerCase() ?? '';
  return roleScoped.filter((req) => {
    const odType = req.odType ?? 'event_participation';
    if (config.dataset === 'event_participation' && odType !== 'event_participation') return false;
    if (config.dataset === 'internal_department_work' && odType !== 'internal_department_work') return false;
    if (config.dataset === 'sports' && odType !== 'sports') return false;
    if (
      config.dataset === 'student_achievements' &&
      (odType === 'internal_department_work' || req.status !== 'approved')
    ) {
      return false;
    }
    if (
      config.dataset === 'completion_verification' &&
      (odType === 'internal_department_work' || req.status !== 'approved' || !req.completionVerificationRequired)
    ) {
      return false;
    }

    const s = config.scope;
    if (s.mode === 'single_student' && s.studentId && req.studentId !== s.studentId) return false;
    if (s.mode === 'multiple_students') {
      const set = new Set(s.studentIds ?? []);
      if (set.size === 0 || !set.has(req.studentId)) return false;
    }
    if (s.mode === 'entire_class') {
      if (s.year && req.studentSnapshot.year !== s.year) return false;
      if (s.section && s.section !== 'ALL' && req.studentSnapshot.section !== s.section) return false;
    }
    if (s.mode === 'specific_event' && s.eventNames && s.eventNames.length > 0) {
      const set = new Set(s.eventNames.map((n) => n.trim().toLowerCase()));
      const title = (req.activityName ?? req.workTitle ?? req.eventName).trim().toLowerCase();
      if (!set.has(title)) return false;
    }
    if (s.years && s.years.length > 0 && !s.years.includes(req.studentSnapshot.year)) return false;
    if (s.sections && s.sections.length > 0 && !s.sections.includes(req.studentSnapshot.section)) return false;

    const { academicYear, semester } = deriveAySem(req.odStartDate);
    if (s.academicYear && s.academicYear !== 'ALL' && academicYear !== s.academicYear) return false;
    if (s.semester && s.semester !== 'All' && semester !== s.semester) return false;
    if (s.statuses && s.statuses.length > 0 && !s.statuses.includes(req.status)) return false;
    if (s.eventCategories && s.eventCategories.length > 0 && !s.eventCategories.includes(req.eventCategory)) return false;
    if (s.dateFrom && req.odEndDate < s.dateFrom) return false;
    if (s.dateTo && req.odStartDate > s.dateTo) return false;

    if (q) {
      const hay = `${req.studentSnapshot.name} ${req.studentSnapshot.registerNumber} ${req.eventName} ${req.workTitle ?? ''} ${req.activityName ?? ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

function extractValue(
  req: OdRequestRecord,
  fieldId: string,
  serialNo: number,
  cfg: ServerReportQueryConfig,
  tpl: ServerTemplateConfig,
): string | number {
  const isInternal = req.odType === 'internal_department_work';
  const isSports = req.odType === 'sports';
  const empty = tpl.showEmptyValues ? tpl.emptyValueText || '—' : '';
  const { academicYear, semester } = deriveAySem(req.odStartDate);

  switch (fieldId) {
    case 'serialNumber':
      return serialNo;
    case 'studentName':
      return req.studentSnapshot.name;
    case 'registerNumber':
      return req.studentSnapshot.registerNumber;
    case 'department':
      return req.studentSnapshot.departmentCode;
    case 'year':
      return req.studentSnapshot.year;
    case 'className':
      return `${req.studentSnapshot.year} ${req.studentSnapshot.departmentCode} ${req.studentSnapshot.section}`;
    case 'section':
      return req.studentSnapshot.section;
    case 'academicYear':
      return academicYear;
    case 'semester':
      return semester;
    case 'eventName':
      return isSports ? (req.activityName ?? req.eventName) : isInternal ? (req.workTitle ?? req.eventName) : req.eventName;
    case 'eventCategory':
      return isSports ? (req.sportsActivityType ?? req.eventCategory) : isInternal ? (req.internalWorkType ?? req.eventCategory) : req.eventCategory;
    case 'organizer':
      return isSports ? (req.organizerName ?? req.organizer) : req.organizer;
    case 'eventDate':
      return fmtDate(req.eventStartDate, cfg.dateFormat);
    case 'venue':
      return isInternal ? (req.workLocation ?? req.venue) : req.venue;
    case 'odRequestNumber':
      return req.approvalRef ?? req.id;
    case 'odDate':
      return fmtDate(req.odStartDate, cfg.dateFormat);
    case 'approvalStatus':
      return req.status.replace(/_/g, ' ');
    case 'completionStatus':
      return isInternal ? 'not_required' : (req.completionStatus ?? 'pending');
    case 'workType':
      return isInternal ? (req.internalWorkType ?? empty) : empty;
    case 'workTitle':
      return isInternal ? (req.workTitle ?? req.eventName) : empty;
    case 'assignedFaculty':
      return isInternal ? (req.assignedFacultyName ?? empty) : (req.sportsCoordinatorName ?? req.facultyApproverName ?? empty);
    case 'workLocation':
      return isInternal ? (req.workLocation ?? req.venue) : empty;
    case 'prizePosition':
      return isInternal ? empty : (req.sportsResult ?? empty);
    case 'verificationStatus':
      return isInternal ? 'Proof not required' : (req.completionStatus ?? 'pending');
    case 'proofLinks':
      if (!cfg.includeProofLinks || isInternal) return empty;
      return req.attachments.map((a) => a.downloadUrl).filter(Boolean).join(' | ') || empty;
    default:
      return empty;
  }
}

function safeWrap(text: string, font: PDFFont, size: number, maxW: number): string {
  let out = text;
  while (out.length > 3 && font.widthOfTextAtSize(out, size) > maxW) out = `${out.slice(0, -2)}…`;
  return out;
}

export async function generateServerReportFile(params: {
  actor: UserRecord;
  records: OdRequestRecord[];
  config: ServerReportQueryConfig;
  template: ServerTemplateConfig;
  isBlank: boolean;
}): Promise<{ bytes: Uint8Array; fileName: string; mimeType: string; isZip: boolean }> {
  const { actor, records, config, template, isBlank } = params;
  const cols = [...config.columns].filter((c) => c.included).sort((a, b) => a.order - b.order);
  const slug = template.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40) || 'report';
  const baseName = `${slug}-${isBlank ? 'blank-template' : new Date().toISOString().slice(0, 10)}`;

  if (config.format === 'csv') {
    const esc = (v: string | number) => {
      const s = String(sanitizeCell(v));
      return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const lines = [cols.map((c) => esc(c.header)).join(',')];
    if (!isBlank) {
      records.forEach((rec, i) => {
        lines.push(cols.map((c) => esc(extractValue(rec, c.fieldId, i + 1, config, template))).join(','));
      });
    }
    return {
      bytes: new TextEncoder().encode(`\uFEFF${lines.join('\r\n')}`),
      fileName: `${baseName}.csv`,
      mimeType: 'text/csv;charset=utf-8',
      isZip: false,
    };
  }

  if (config.format === 'pdf') {
    const pdf = await PDFDocument.create();
    const regular = await pdf.embedFont(StandardFonts.Helvetica);
    const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
    const size: [number, number] = template.orientation === 'landscape' ? [841.89, 595.28] : [595.28, 841.89];
    const margin = 32;
    const widthSum = cols.reduce((s, c) => s + (c.width ?? 16), 0) || 1;
    const tableW = size[0] - margin * 2;
    const colW = cols.map((c) => ((c.width ?? 16) / widthSum) * tableW);

    let page: PDFPage = pdf.addPage(size);
    let y = size[1] - 40;
    const drawHeader = () => {
      page.drawText(template.institutionName.toUpperCase(), { x: margin, y, size: 11, font: bold, color: rgb(0.1, 0.1, 0.1) });
      y -= 15;
      page.drawText(`${template.departmentName} · ${template.reportTitle}`, { x: margin, y, size: 9, font: bold });
      y -= 18;
      let x = margin;
      page.drawRectangle({ x: margin, y: y - 16, width: tableW, height: 20, color: rgb(0.1, 0.1, 0.1) });
      cols.forEach((col, i) => {
        page.drawText(safeWrap(col.header, bold, 8, Math.max(15, colW[i]! - 6)), {
          x: x + 3,
          y: y - 10,
          size: 8,
          font: bold,
          color: rgb(1, 1, 1),
        });
        x += colW[i]!;
      });
      y -= 24;
    };

    drawHeader();
    const rowTotal = isBlank ? 10 : records.length;
    for (let r = 0; r < rowTotal; r += 1) {
      if (y < 52) {
        page = pdf.addPage(size);
        y = size[1] - 40;
        drawHeader();
      }
      let x = margin;
      cols.forEach((col, i) => {
        const val = isBlank
          ? col.fieldId === 'serialNumber'
            ? r + 1
            : ''
          : extractValue(records[r]!, col.fieldId, r + 1, config, template);
        page.drawText(safeWrap(String(val), regular, 8, Math.max(15, colW[i]! - 6)), {
          x: x + 3,
          y,
          size: 8,
          font: regular,
        });
        x += colW[i]!;
      });
      y -= 18;
    }

    const bytes = await pdf.save();
    return { bytes, fileName: `${baseName}.pdf`, mimeType: 'application/pdf', isZip: false };
  }

  const wb = new ExcelJS.Workbook();
  wb.creator = actor.name;
  const ws = wb.addWorksheet(isBlank ? 'Blank Template' : 'Report');
  ws.getCell('A1').value = template.institutionName.toUpperCase();
  ws.getCell('A1').font = { bold: true, size: 13 };
  ws.getCell('A2').value = `${template.departmentName} · ${template.reportTitle}`;
  ws.getCell('A2').font = { bold: true, size: 11 };

  const hdr = ws.getRow(4);
  cols.forEach((c, i) => {
    const cell = hdr.getCell(i + 1);
    cell.value = sanitizeCell(c.header);
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF171717' } };
    ws.getColumn(i + 1).width = Math.max(c.width ?? 16, c.header.length + 4);
  });

  if (isBlank) {
    for (let r = 0; r < 12; r += 1) {
      const row = ws.getRow(5 + r);
      cols.forEach((c, i) => {
        row.getCell(i + 1).value = c.fieldId === 'serialNumber' ? r + 1 : '';
      });
    }
  } else {
    records.forEach((rec, idx) => {
      const row = ws.getRow(5 + idx);
      cols.forEach((c, i) => {
        row.getCell(i + 1).value = sanitizeCell(extractValue(rec, c.fieldId, idx + 1, config, template));
      });
    });
  }

  if (config.sheetMode === 'zip_workbooks' && !isBlank) {
    const zip = new JSZip();
    const out = await wb.xlsx.writeBuffer();
    zip.file(`${baseName}.xlsx`, out as ArrayBuffer);
    const zBytes = await zip.generateAsync({ type: 'uint8array' });
    return { bytes: zBytes, fileName: `${baseName}.zip`, mimeType: 'application/zip', isZip: true };
  }

  const buf = await wb.xlsx.writeBuffer();
  return {
    bytes: new Uint8Array(buf as ArrayBuffer),
    fileName: `${baseName}.xlsx`,
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    isZip: false,
  };
}

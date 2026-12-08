import ExcelJS from 'exceljs';
import type { ReportFieldId, UploadedTemplateMeta } from '@/types/reporting';
import { REPORT_FIELD_DEFINITIONS } from './reportCatalog';

const MAX_TEMPLATE_BYTES = 3 * 1024 * 1024;
const MAX_STORED_TEMPLATE_BYTES = 280 * 1024;

function normalizeHeaderText(raw: string): string {
  return raw.toLowerCase().replace(/[^a-z0-9]/g, '');
}

const HEADER_ALIAS_MAP: Array<[string[], ReportFieldId]> = [
  [['sno', 'serial', 'serialno', 'slno'], 'serialNumber'],
  [['regno', 'registerno', 'registernumber', 'rollno'], 'registerNumber'],
  [['studentname', 'nameofthestudent', 'nameofstudent', 'name'], 'studentName'],
  [['department', 'dept'], 'department'],
  [['class', 'classsec', 'classsection', 'yearsection'], 'className'],
  [['year', 'studyyear'], 'year'],
  [['section', 'sec'], 'section'],
  [['academicyear', 'acadyear', 'ay'], 'academicYear'],
  [['semester', 'sem'], 'semester'],
  [['eventname', 'activityname', 'nameoftheevent', 'eventtitle', 'activity'], 'eventName'],
  [['eventcategory', 'category', 'type', 'eventtype'], 'eventCategory'],
  [['organizer', 'organizinginstitution', 'organizedby', 'institution'], 'organizer'],
  [['eventdate', 'date', 'dates', 'period', 'perioddate'], 'eventDate'],
  [['venue', 'location'], 'venue'],
  [['prize', 'outcome', 'prizeoutcome', 'position', 'award', 'result'], 'prizePosition'],
  [['achievement', 'achievementresult', 'achievementdetails'], 'achievementResult'],
  [['participationstatus', 'participation', 'status'], 'participationStatus'],
  [['verificationstatus', 'certificateverification', 'verified'], 'verificationStatus'],
  [['prooflink', 'prooflinks', 'certificate', 'certificatelink'], 'proofLinks'],
  [['odref', 'odrefno', 'odrequestnumber', 'refno', 'referenceno'], 'odRequestNumber'],
  [['oddate', 'oddates', 'odperiod'], 'odDate'],
  [['oddays', 'days'], 'odDays'],
  [['worktype', 'internalworktype'], 'workType'],
  [['worktitle'], 'workTitle'],
  [['assignedfaculty', 'faculty', 'mentor'], 'assignedFaculty'],
  [['worklocation'], 'workLocation'],
  [['workdescription'], 'workDescription'],
  [['sport', 'sportname'], 'sportName'],
  [['representationlevel', 'level'], 'representationLevel'],
  [['teamname', 'team'], 'teamName'],
];

export function suggestFieldForExcelHeader(header: string): ReportFieldId | '' {
  const norm = normalizeHeaderText(header);
  if (!norm) return '';

  for (const def of REPORT_FIELD_DEFINITIONS) {
    if (normalizeHeaderText(def.label) === norm || normalizeHeaderText(def.id) === norm) {
      return def.id;
    }
  }
  for (const [aliases, fieldId] of HEADER_ALIAS_MAP) {
    if (aliases.some((alias) => norm === alias || norm.includes(alias))) {
      return fieldId;
    }
  }
  return '';
}

export function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export function base64ToUint8(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function cellText(cell: ExcelJS.Cell): string {
  const v = cell.value;
  if (v === null || v === undefined) return '';
  if (typeof v === 'object') {
    if ('richText' in v && Array.isArray(v.richText)) {
      return v.richText.map((r) => r.text).join('');
    }
    if ('result' in v && v.result !== undefined) {
      return String(v.result);
    }
    if ('formula' in v) {
      return String(v.formula);
    }
    if ('text' in v && v.text !== undefined) {
      return String(v.text);
    }
  }
  return String(v);
}

export async function parseUploadedExcelTemplate(file: File): Promise<UploadedTemplateMeta> {
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.xlsm') || lower.endsWith('.xlsb') || lower.endsWith('.xls')) {
    throw new Error(
      'Macro-enabled (.xlsm/.xlsb) and legacy binary (.xls) templates are rejected for security. Save as standard .xlsx first.',
    );
  }
  if (!lower.endsWith('.xlsx')) {
    throw new Error('Only standard .xlsx Excel template files are supported.');
  }
  if (file.size === 0 || file.size > MAX_TEMPLATE_BYTES) {
    throw new Error('Uploaded .xlsx template must be non-empty and under 3 MB.');
  }

  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(bytes.buffer as ArrayBuffer);
  } catch {
    throw new Error('Could not parse .xlsx workbook. Ensure the file is a valid unencrypted Excel file.');
  }

  if (workbook.worksheets.length === 0) {
    throw new Error('Uploaded workbook does not contain any worksheets.');
  }

  const warnings: string[] = [];
  if (workbook.worksheets.length > 1) {
    warnings.push(
      `Workbook contains ${workbook.worksheets.length} sheets; only "${workbook.worksheets[0]!.name}" is mapped as the template layout.`,
    );
  }

  const sheet = workbook.worksheets[0]!;
  let formulaCount = 0;
  let bestHeaderRow = 1;
  let bestCellCount = 0;
  let detectedHeaders: string[] = [];
  const placeholderTokens = new Set<string>();

  const scanLimit = Math.min(sheet.rowCount || 20, 35);
  for (let r = 1; r <= scanLimit; r += 1) {
    const row = sheet.getRow(r);
    const texts: string[] = [];
    let nonEmptyCount = 0;
    row.eachCell({ includeEmpty: false }, (cell, colNumber) => {
      const val = cell.value;
      if (val && typeof val === 'object' && 'formula' in val) {
        formulaCount += 1;
      }
      const txt = cellText(cell).trim();
      if (!txt) return;

      const matches = txt.match(/\{\{[a-zA-Z0-9_]+\}\}/g);
      if (matches) {
        matches.forEach((m) => placeholderTokens.add(m));
      }

      // Skip slave cells inside merged header banners so A1:D1 counts as 1 cell, not 4 columns
      if (cell.isMerged && cell.master && cell.master.address !== cell.address) {
        return;
      }

      nonEmptyCount += 1;
      while (texts.length < colNumber - 1) texts.push('');
      texts.push(txt);
    });

    if (nonEmptyCount > bestCellCount) {
      bestCellCount = nonEmptyCount;
      bestHeaderRow = r;
      detectedHeaders = texts.filter((h) => h.length > 0);
    }
  }

  if (detectedHeaders.length === 0) {
    throw new Error('No header columns were detected in the first 35 rows of the worksheet.');
  }

  if (formulaCount > 0) {
    warnings.push(
      `Detected ${formulaCount} formula cell(s); exported student values are written safely as literal values without evaluating Excel formulas.`,
    );
  }

  const sheetWithExtras = sheet as unknown as {
    getImages?: () => unknown[];
    hasMerges?: boolean;
  };
  if (sheetWithExtras.getImages && sheetWithExtras.getImages().length > 0) {
    warnings.push('Embedded images or drawing objects may be simplified when regenerating templates.');
  }

  const columnMappings: Record<string, ReportFieldId | ''> = {};
  detectedHeaders.forEach((hdr) => {
    columnMappings[hdr] = suggestFieldForExcelHeader(hdr);
  });

  let serializedBase64: string | undefined;
  if (bytes.byteLength <= MAX_STORED_TEMPLATE_BYTES) {
    serializedBase64 = uint8ToBase64(bytes);
  } else {
    warnings.push(
      'Uploaded workbook exceeds 280 KB; column structure & formatting rules are saved without embedding raw binary media.',
    );
  }

  return {
    sourceFileName: file.name,
    sheetName: sheet.name,
    headerRowIndex: bestHeaderRow,
    startDataRowIndex: bestHeaderRow + 1,
    detectedHeaders,
    columnMappings,
    placeholderTokens: Array.from(placeholderTokens),
    warnings,
    serializedBase64,
  };
}

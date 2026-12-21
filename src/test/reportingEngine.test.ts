import { describe, expect, it } from 'vitest';
import ExcelJS from 'exceljs';
import JSZip from 'jszip';
import {
  BUILTIN_REPORT_TEMPLATES,
  buildDefaultColumnsForDataset,
  sanitizeSpreadsheetCell,
} from '@/lib/reporting/reportCatalog';
import {
  assertUserCanRunReportConfig,
  buildReportGroups,
} from '@/lib/reporting/reportAuthorization';
import { generateReportDocument } from '@/lib/reporting/reportGenerators';
import { parseUploadedExcelTemplate } from '@/lib/reporting/excelTemplateParser';
import { TEST_REQUESTS, TEST_USERS } from './fixtures';
import type { OdRequest } from '@/types/domain';
import type { ReportQueryConfig, ReportTemplate } from '@/types/reporting';

const secondStudentReq: OdRequest = {
  ...TEST_REQUESTS.approved,
  id: 'od_req_second_stu',
  approvalRef: 'OD-2025-BCA-1102B',
  studentId: 'student_riya',
  studentSnapshot: {
    uid: 'student_riya',
    name: 'Riya Menon',
    registerNumber: '24BCA099',
    email: 'riya.menon@alphagroup.edu',
    departmentId: 'dept_bca',
    departmentCode: 'BCA',
    departmentName: 'Bachelor of Computer Applications',
    year: 2,
    section: 'B',
    classAdvisorId: 'faculty_arjun',
    classAdvisorName: 'Prof. Arjun Rao',
  },
  eventName: 'Workshop on Cloud Native Apps',
  eventCategory: 'Workshop',
  odStartDate: '2025-02-12', // Even semester (AY 2024-25)
  odEndDate: '2025-02-12',
  eventStartDate: '2025-02-12',
  eventEndDate: '2025-02-12',
};

const DATASET_REQUESTS: OdRequest[] = [
  TEST_REQUESTS.approved, // Aarav, Y3-A, Hackathon, Dec 2026 (AY 2026-27 Odd)
  TEST_REQUESTS.internalApproved, // Aarav, Y3-A, Internal Dept Work
  TEST_REQUESTS.sportsOutsideApproved, // Aarav, Y3-A, Sports Cricket
  secondStudentReq, // Riya, Y2-B, Workshop, Feb 2025 (AY 2024-25 Even)
];

function baseConfig(
  overrides: Partial<ReportQueryConfig> = {},
  template: ReportTemplate = BUILTIN_REPORT_TEMPLATES[0]!,
): ReportQueryConfig {
  const dataset = overrides.dataset ?? 'all_od';
  return {
    dataset,
    scope: {
      mode: 'entire_department',
      departmentId: 'dept_bca',
      ...(overrides.scope ?? {}),
    },
    columns: overrides.columns ?? buildDefaultColumnsForDataset(dataset, template),
    sortBy: overrides.sortBy ?? 'odDate',
    sortDirection: overrides.sortDirection ?? 'asc',
    grouping: overrides.grouping ?? 'none',
    sheetMode: overrides.sheetMode ?? 'consolidated',
    includeSerialNumbers: overrides.includeSerialNumbers ?? true,
    dateFormat: overrides.dateFormat ?? 'DD/MM/YYYY',
    includeProofLinks: overrides.includeProofLinks ?? true,
    templateId: template.id,
    format: overrides.format ?? 'xlsx',
  };
}

describe('Universal Report Builder Engine & Authorization', () => {
  it('blocks unauthorized role scopes, cross-department requests, and student stats access', () => {
    const tpl = BUILTIN_REPORT_TEMPLATES[0]!;

    expect(() =>
      assertUserCanRunReportConfig(
        TEST_USERS.student,
        baseConfig({ scope: { mode: 'entire_class', departmentId: 'dept_bca', year: 3, section: 'A' } }),
        tpl,
      ),
    ).toThrow(/authorized staff only/i);

    expect(() =>
      assertUserCanRunReportConfig(
        TEST_USERS.student,
        baseConfig({ dataset: 'class_department_stats', scope: { mode: 'self' } }),
        tpl,
      ),
    ).toThrow(/authorized staff only/i);

    expect(() =>
      assertUserCanRunReportConfig(
        TEST_USERS.faculty,
        baseConfig({ scope: { mode: 'entire_department', departmentId: 'dept_bca' } }),
        tpl,
      ),
    ).toThrow(/HOD authorization/i);

    expect(() =>
      assertUserCanRunReportConfig(
        TEST_USERS.hod,
        baseConfig({ scope: { mode: 'entire_department', departmentId: 'dept_cse' } }),
        tpl,
      ),
    ).toThrow(/Cross-department/i);
  });

  it('filters accurately across Single Student, Multiple Students, Entire Class, Event, Academic Year & Internal OD', () => {
    const tpl = BUILTIN_REPORT_TEMPLATES[0]!;

    // Single student
    const single = buildReportGroups(
      TEST_USERS.hod,
      DATASET_REQUESTS,
      baseConfig({ scope: { mode: 'single_student', studentId: 'student_riya' } }),
      tpl,
    );
    expect(single.totalRows).toBe(1);
    expect(single.groups[0]!.rows[0]!.values.studentName).toBe('Riya Menon');

    // Multiple students across sections
    const multi = buildReportGroups(
      TEST_USERS.hod,
      DATASET_REQUESTS,
      baseConfig({
        scope: { mode: 'multiple_students', studentIds: ['student_aarav', 'student_riya'] },
      }),
      tpl,
    );
    expect(multi.totalRows).toBe(4);

    // Entire class (III BCA A only)
    const entireClass = buildReportGroups(
      TEST_USERS.hod,
      DATASET_REQUESTS,
      baseConfig({ scope: { mode: 'entire_class', year: 3, section: 'A' } }),
      tpl,
    );
    expect(entireClass.totalRows).toBe(3);

    // Specific event + custom academic year/semester (Even Sem AY 2024-25)
    const evenSem = buildReportGroups(
      TEST_USERS.hod,
      DATASET_REQUESTS,
      baseConfig({
        scope: {
          mode: 'custom_combination',
          semester: 'Even',
          academicYear: '2024-25',
          eventCategories: ['Workshop'],
        },
      }),
      tpl,
    );
    expect(evenSem.totalRows).toBe(1);
    expect(evenSem.groups[0]!.rows[0]!.values.eventName).toBe('Workshop on Cloud Native Apps');

    // Internal Department Work -> strictly excludes proof links and external event certs
    const internalTpl = BUILTIN_REPORT_TEMPLATES.find((t) => t.id === 'internal_work_register')!;
    const internalRes = buildReportGroups(
      TEST_USERS.hod,
      DATASET_REQUESTS,
      baseConfig({
        dataset: 'internal_department_work',
        includeProofLinks: true,
        scope: { mode: 'entire_department' },
      }, internalTpl),
      internalTpl,
    );
    expect(internalRes.totalRows).toBe(1);
    expect(internalRes.groups[0]!.rows[0]!.values.workTitle).toBe(
      TEST_REQUESTS.internalApproved.workTitle,
    );
    expect(internalRes.groups[0]!.rows[0]!.values.completionStatus).toBe('not_required');
  });

  it('prevents spreadsheet formula injection on CSV and Excel cells', () => {
    expect(sanitizeSpreadsheetCell('=CMD("calc")')).toBe('\'=CMD("calc")');
    expect(sanitizeSpreadsheetCell('+SUM(A1:A2)')).toBe('\'+SUM(A1:A2)');
    expect(sanitizeSpreadsheetCell('-1+1')).toBe('\'-1+1');
    expect(sanitizeSpreadsheetCell('@SUM(1,2)')).toBe('\'@SUM(1,2)');
    expect(sanitizeSpreadsheetCell('Smart India Hackathon')).toBe('Smart India Hackathon');
  });

  it('generates Blank Templates, Populated Multi-Sheet Excel, PDF, CSV, ZIP, and handles Empty Results', async () => {
    const isoTpl = BUILTIN_REPORT_TEMPLATES.find((t) => t.id === 'aasc_iso_f16')!;

    // 1. Blank ISO F16 Excel Template (0 student rows)
    const blankExcel = await generateReportDocument({
      config: baseConfig({ dataset: 'event_participation', format: 'xlsx' }, isoTpl),
      template: isoTpl,
      groups: [{ key: 'blank', label: 'Blank', rows: [] }],
      totalRows: 0,
      isBlank: true,
      generatedByName: TEST_USERS.hod.name,
    });
    expect(blankExcel.rowCount).toBe(0);
    expect(blankExcel.fileName).toContain('blank-template.xlsx');
    const blankWb = new ExcelJS.Workbook();
    await blankWb.xlsx.load(blankExcel.bytes.buffer as ArrayBuffer);
    expect(blankWb.worksheets[0]!.name).toBe('Blank Template');

    // 2. Populated Multi-Sheet Excel grouped by Student
    const grouped = buildReportGroups(
      TEST_USERS.hod,
      DATASET_REQUESTS,
      baseConfig(
        {
          dataset: 'all_od',
          grouping: 'student',
          sheetMode: 'per_group_sheets',
          scope: { mode: 'entire_department' },
        },
        isoTpl,
      ),
      isoTpl,
    );
    const multiSheetExcel = await generateReportDocument({
      config: baseConfig({ grouping: 'student', sheetMode: 'per_group_sheets' }, isoTpl),
      template: isoTpl,
      groups: grouped.groups,
      totalRows: grouped.totalRows,
      isBlank: false,
      generatedByName: TEST_USERS.hod.name,
    });
    const wb2 = new ExcelJS.Workbook();
    await wb2.xlsx.load(multiSheetExcel.bytes.buffer as ArrayBuffer);
    expect(wb2.worksheets.length).toBeGreaterThanOrEqual(3); // 2 students + Summary

    // 3. ZIP bundle of separate Excel workbooks
    const zipBundle = await generateReportDocument({
      config: baseConfig({ grouping: 'student', sheetMode: 'zip_workbooks' }, isoTpl),
      template: isoTpl,
      groups: grouped.groups,
      totalRows: grouped.totalRows,
      isBlank: false,
      generatedByName: TEST_USERS.hod.name,
    });
    expect(zipBundle.isZip).toBe(true);
    const zip = await JSZip.loadAsync(zipBundle.bytes);
    expect(Object.keys(zip.files).length).toBe(2);

    // 4. PDF export + Empty result safety
    const pdfRes = await generateReportDocument({
      config: baseConfig({ format: 'pdf' }, isoTpl),
      template: isoTpl,
      groups: [{ key: 'all', label: 'Empty', rows: [] }],
      totalRows: 0,
      isBlank: false,
      generatedByName: TEST_USERS.hod.name,
    });
    expect(new TextDecoder().decode(pdfRes.bytes.slice(0, 5))).toBe('%PDF-');

    // 5. CSV export with formula injection test & limitation warnings
    const csvRes = await generateReportDocument({
      config: baseConfig({ format: 'csv' }, isoTpl),
      template: isoTpl,
      groups: grouped.groups,
      totalRows: grouped.totalRows,
      isBlank: false,
      generatedByName: TEST_USERS.hod.name,
    });
    expect(csvRes.mimeType).toContain('text/csv');
    expect(csvRes.warnings.length).toBeGreaterThan(0);
  });

  it('parses uploaded .xlsx templates, rejects .xlsm macros, maps columns, and populates data cleanly', async () => {
    // Reject macro-enabled .xlsm
    const macroFile = new File(['dummy'], 'bad-template.xlsm', {
      type: 'application/vnd.ms-excel.sheet.macroEnabled.12',
    });
    await expect(parseUploadedExcelTemplate(macroFile)).rejects.toThrow(/Macro-enabled/i);

    // Create genuine .xlsx template with merged title + formula + detected column headers
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('ISO_Export');
    ws.mergeCells('A1:D1');
    ws.getCell('A1').value = '{{institutionName}} - Custom Format';
    ws.getRow(3).values = ['S.No', 'Reg. No', 'Student Name', 'Name of the Event'];
    ws.getCell('E2').value = { formula: 'SUM(1,2)', result: 3 };
    const buf = (await wb.xlsx.writeBuffer()) as ArrayBuffer;

    const uploadedFile = {
      name: 'college-custom.xlsx',
      size: buf.byteLength,
      arrayBuffer: async () => buf,
    } as unknown as File;

    const meta = await parseUploadedExcelTemplate(uploadedFile);
    expect(meta.detectedHeaders).toEqual([
      'S.No',
      'Reg. No',
      'Student Name',
      'Name of the Event',
    ]);
    expect(meta.columnMappings['Student Name']).toBe('studentName');
    expect(meta.columnMappings['Reg. No']).toBe('registerNumber');
    expect(meta.warnings.some((w) => w.includes('formula'))).toBe(true);
    expect(meta.serializedBase64).toBeDefined();

    const uploadedTemplate: ReportTemplate = {
      ...BUILTIN_REPORT_TEMPLATES[0]!,
      id: 'tpl_uploaded_1',
      name: 'Uploaded College Format',
      kind: 'uploaded',
      uploadedMeta: meta,
    };

    const grouped = buildReportGroups(
      TEST_USERS.hod,
      [TEST_REQUESTS.approved],
      baseConfig({ scope: { mode: 'entire_department' } }, uploadedTemplate),
      uploadedTemplate,
    );
    const out = await generateReportDocument({
      config: baseConfig({ format: 'xlsx' }, uploadedTemplate),
      template: uploadedTemplate,
      groups: grouped.groups,
      totalRows: grouped.totalRows,
      isBlank: false,
      generatedByName: TEST_USERS.hod.name,
    });

    const loadedOut = new ExcelJS.Workbook();
    await loadedOut.xlsx.load(out.bytes.buffer as ArrayBuffer);
    const outSheet = loadedOut.getWorksheet('ISO_Export')!;
    expect(outSheet.getCell('A1').value).toContain('Alpha Group of Institutions');
    expect(outSheet.getCell('C4').value).toBe('Aarav Sharma');
    expect(outSheet.getCell('B4').value).toBe('24BCA041');
  });
});

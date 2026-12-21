import type { OdRequest } from '@/types/domain';
import type {
  ReportColumnConfig,
  ReportDatasetType,
  ReportDateFormat,
  ReportFieldId,
  ReportTemplate,
} from '@/types/reporting';
import { BCA_DEPARTMENT, DEFAULT_SYSTEM_SETTINGS } from '@/lib/seedData';
import { calculateOdDays, durationLabel } from '@/lib/utils';

export interface ReportFieldDefinition {
  id: ReportFieldId;
  label: string;
  group: 'Student' | 'Event & Sports' | 'Achievement & Proof' | 'OD Tracking' | 'Internal Work' | 'Statistics';
  datasets: ReportDatasetType[];
  defaultWidth: number;
  numeric?: boolean;
}

export const REPORT_DATASET_OPTIONS: Array<{
  id: ReportDatasetType;
  label: string;
  description: string;
  studentAllowed: boolean;
}> = [
  {
    id: 'all_od',
    label: 'All OD Records',
    description: 'Unified view across Event Participation, Internal Work, and Sports ODs.',
    studentAllowed: true,
  },
  {
    id: 'event_participation',
    label: 'Event Participation',
    description: 'Hackathons, workshops, conferences, symposiums, and industrial visits.',
    studentAllowed: true,
  },
  {
    id: 'internal_department_work',
    label: 'Internal Dept Work',
    description: 'Faculty-assigned departmental tasks, labs, docs, and coordination (no proof fields).',
    studentAllowed: true,
  },
  {
    id: 'sports',
    label: 'Sports OD',
    description: 'College practices, trials, coaching camps, and inter-college tournaments.',
    studentAllowed: true,
  },
  {
    id: 'student_achievements',
    label: 'Achievements',
    description: 'Student event participation outcomes, sports prizes, and verified results.',
    studentAllowed: true,
  },
  {
    id: 'completion_verification',
    label: 'Certificates & Proofs',
    description: 'Post-event certificate submission and coordinator verification tracker (excludes Internal OD).',
    studentAllowed: true,
  },
  {
    id: 'class_department_stats',
    label: 'Class & Dept Stats',
    description: 'Aggregated counts, total OD days, and verification summary by class or category.',
    studentAllowed: false,
  },
];

const ALL_RECORD_DATASETS: ReportDatasetType[] = [
  'all_od',
  'event_participation',
  'internal_department_work',
  'sports',
  'student_achievements',
  'completion_verification',
];

const EVENT_SPORTS_DATASETS: ReportDatasetType[] = [
  'all_od',
  'event_participation',
  'sports',
  'student_achievements',
  'completion_verification',
];

export const REPORT_FIELD_DEFINITIONS: ReportFieldDefinition[] = [
  // Student Fields
  { id: 'serialNumber', label: 'S.No', group: 'Student', datasets: [...ALL_RECORD_DATASETS, 'class_department_stats'], defaultWidth: 7, numeric: true },
  { id: 'studentName', label: 'Student Name', group: 'Student', datasets: ALL_RECORD_DATASETS, defaultWidth: 24 },
  { id: 'registerNumber', label: 'Register Number', group: 'Student', datasets: ALL_RECORD_DATASETS, defaultWidth: 16 },
  { id: 'department', label: 'Department', group: 'Student', datasets: ALL_RECORD_DATASETS, defaultWidth: 14 },
  { id: 'year', label: 'Year', group: 'Student', datasets: ALL_RECORD_DATASETS, defaultWidth: 8, numeric: true },
  { id: 'className', label: 'Class', group: 'Student', datasets: ALL_RECORD_DATASETS, defaultWidth: 14 },
  { id: 'section', label: 'Section', group: 'Student', datasets: ALL_RECORD_DATASETS, defaultWidth: 10 },
  { id: 'academicYear', label: 'Academic Year', group: 'Student', datasets: ALL_RECORD_DATASETS, defaultWidth: 14 },
  { id: 'semester', label: 'Semester', group: 'Student', datasets: ALL_RECORD_DATASETS, defaultWidth: 11 },

  // Event & Sports Fields
  { id: 'eventName', label: 'Event / Activity Name', group: 'Event & Sports', datasets: ALL_RECORD_DATASETS, defaultWidth: 30 },
  { id: 'eventCategory', label: 'Event Category', group: 'Event & Sports', datasets: ALL_RECORD_DATASETS, defaultWidth: 20 },
  { id: 'subEventName', label: 'Sub-Event / Sport', group: 'Event & Sports', datasets: EVENT_SPORTS_DATASETS, defaultWidth: 18 },
  { id: 'organizer', label: 'Organizing Institution', group: 'Event & Sports', datasets: ALL_RECORD_DATASETS, defaultWidth: 26 },
  { id: 'organizingDepartment', label: 'Organizing Dept / Authority', group: 'Event & Sports', datasets: ALL_RECORD_DATASETS, defaultWidth: 22 },
  { id: 'eventDate', label: 'Event Date', group: 'Event & Sports', datasets: ALL_RECORD_DATASETS, defaultWidth: 16 },
  { id: 'venue', label: 'Venue', group: 'Event & Sports', datasets: ALL_RECORD_DATASETS, defaultWidth: 22 },
  { id: 'participationType', label: 'Participation Type', group: 'Event & Sports', datasets: ['all_od', 'sports', 'student_achievements'], defaultWidth: 16 },
  { id: 'teamName', label: 'Team Name', group: 'Event & Sports', datasets: ['sports', 'student_achievements'], defaultWidth: 20 },
  { id: 'sportName', label: 'Sport Name', group: 'Event & Sports', datasets: ['sports', 'student_achievements'], defaultWidth: 16 },
  { id: 'representationLevel', label: 'Representation Level', group: 'Event & Sports', datasets: ['sports', 'student_achievements'], defaultWidth: 18 },

  // Achievement & Completion Proof Fields (Never linked to Internal Work OD dataset)
  { id: 'participationStatus', label: 'Participation Status', group: 'Achievement & Proof', datasets: EVENT_SPORTS_DATASETS, defaultWidth: 18 },
  { id: 'prizePosition', label: 'Prize / Outcome', group: 'Achievement & Proof', datasets: EVENT_SPORTS_DATASETS, defaultWidth: 18 },
  { id: 'achievementResult', label: 'Achievement Details', group: 'Achievement & Proof', datasets: EVENT_SPORTS_DATASETS, defaultWidth: 24 },
  { id: 'certificateAvailability', label: 'Certificate Expected', group: 'Achievement & Proof', datasets: ['sports', 'completion_verification'], defaultWidth: 18 },
  { id: 'verificationStatus', label: 'Completion / Verification Status', group: 'Achievement & Proof', datasets: EVENT_SPORTS_DATASETS, defaultWidth: 22 },
  { id: 'verificationDate', label: 'Verification Date', group: 'Achievement & Proof', datasets: EVENT_SPORTS_DATASETS, defaultWidth: 16 },
  { id: 'proofLinks', label: 'Proof / Certificate Links', group: 'Achievement & Proof', datasets: EVENT_SPORTS_DATASETS, defaultWidth: 34 },

  // OD Tracking Fields
  { id: 'odRequestNumber', label: 'OD Ref / Request ID', group: 'OD Tracking', datasets: ALL_RECORD_DATASETS, defaultWidth: 22 },
  { id: 'odCategory', label: 'OD Workflow Type', group: 'OD Tracking', datasets: ALL_RECORD_DATASETS, defaultWidth: 22 },
  { id: 'requestedDate', label: 'Requested Date', group: 'OD Tracking', datasets: ALL_RECORD_DATASETS, defaultWidth: 15 },
  { id: 'odDate', label: 'OD Date(s)', group: 'OD Tracking', datasets: ALL_RECORD_DATASETS, defaultWidth: 18 },
  { id: 'odDays', label: 'OD Days', group: 'OD Tracking', datasets: ALL_RECORD_DATASETS, defaultWidth: 10, numeric: true },
  { id: 'facultyApprovalStatus', label: 'Faculty Review', group: 'OD Tracking', datasets: ALL_RECORD_DATASETS, defaultWidth: 20 },
  { id: 'hodApprovalStatus', label: 'HOD Sign-Off', group: 'OD Tracking', datasets: ALL_RECORD_DATASETS, defaultWidth: 20 },
  { id: 'approvalDate', label: 'Approval Date', group: 'OD Tracking', datasets: ALL_RECORD_DATASETS, defaultWidth: 15 },
  { id: 'completionStatus', label: 'Completion State', group: 'OD Tracking', datasets: ALL_RECORD_DATASETS, defaultWidth: 18 },

  // Internal Department Work Fields
  { id: 'workType', label: 'Work Type', group: 'Internal Work', datasets: ['all_od', 'internal_department_work'], defaultWidth: 22 },
  { id: 'workTitle', label: 'Work Title', group: 'Internal Work', datasets: ['all_od', 'internal_department_work'], defaultWidth: 28 },
  { id: 'assignedFaculty', label: 'Assigned Faculty / HOD', group: 'Internal Work', datasets: ['all_od', 'internal_department_work', 'sports'], defaultWidth: 22 },
  { id: 'workDescription', label: 'Work Description', group: 'Internal Work', datasets: ['internal_department_work'], defaultWidth: 34 },
  { id: 'workDate', label: 'Work Date', group: 'Internal Work', datasets: ['internal_department_work'], defaultWidth: 16 },
  { id: 'workLocation', label: 'Work Location', group: 'Internal Work', datasets: ['all_od', 'internal_department_work'], defaultWidth: 22 },
  { id: 'approvalStatus', label: 'Final Status', group: 'OD Tracking', datasets: ALL_RECORD_DATASETS, defaultWidth: 16 },

  // Aggregated Statistics Fields
  { id: 'statsGroup', label: 'Class / Group', group: 'Statistics', datasets: ['class_department_stats'], defaultWidth: 24 },
  { id: 'totalRequests', label: 'Total Requests', group: 'Statistics', datasets: ['class_department_stats'], defaultWidth: 15, numeric: true },
  { id: 'approvedCount', label: 'Approved', group: 'Statistics', datasets: ['class_department_stats'], defaultWidth: 12, numeric: true },
  { id: 'pendingCount', label: 'Pending', group: 'Statistics', datasets: ['class_department_stats'], defaultWidth: 12, numeric: true },
  { id: 'rejectedCount', label: 'Rejected', group: 'Statistics', datasets: ['class_department_stats'], defaultWidth: 12, numeric: true },
  { id: 'totalOdDays', label: 'Total OD Days', group: 'Statistics', datasets: ['class_department_stats'], defaultWidth: 15, numeric: true },
  { id: 'certificatesSubmitted', label: 'Proofs Submitted', group: 'Statistics', datasets: ['class_department_stats'], defaultWidth: 16, numeric: true },
  { id: 'certificatesVerified', label: 'Verified Proofs', group: 'Statistics', datasets: ['class_department_stats'], defaultWidth: 16, numeric: true },
];

export function getFieldsForDataset(dataset: ReportDatasetType): ReportFieldDefinition[] {
  return REPORT_FIELD_DEFINITIONS.filter((f) => f.datasets.includes(dataset));
}

export function sanitizeSpreadsheetCell(value: string | number): string | number {
  if (typeof value === 'number') return value;
  const trimmed = value ?? '';
  if (!trimmed) return '';
  if (/^[=+\-@\t\r]/.test(trimmed)) {
    return `'${trimmed}`;
  }
  return trimmed;
}

export function deriveAcademicYearAndSemester(isoOrDate?: string): {
  academicYear: string;
  semester: 'Odd' | 'Even';
} {
  const date = isoOrDate ? new Date(isoOrDate) : new Date();
  const valid = !Number.isNaN(date.getTime()) ? date : new Date();
  const year = valid.getFullYear();
  const month = valid.getMonth() + 1; // 1..12
  if (month >= 7) {
    const nextShort = String(year + 1).slice(-2);
    return { academicYear: `${year}-${nextShort}`, semester: 'Odd' };
  }
  const currShort = String(year).slice(-2);
  return { academicYear: `${year - 1}-${currShort}`, semester: 'Even' };
}

export function formatReportDate(isoOrDate: string | undefined, fmt: ReportDateFormat): string {
  if (!isoOrDate) return '';
  const date = new Date(isoOrDate);
  if (Number.isNaN(date.getTime())) return isoOrDate;
  const yyyy = date.getFullYear();
  const mmNum = date.getMonth() + 1;
  const mm = String(mmNum).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  if (fmt === 'DD/MM/YYYY') return `${dd}/${mm}/${yyyy}`;
  if (fmt === 'DD-MMM-YYYY') {
    const mon = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][
      date.getMonth()
    ];
    return `${dd}-${mon}-${yyyy}`;
  }
  return `${yyyy}-${mm}-${dd}`;
}

export function formatReportDateRange(
  start: string | undefined,
  end: string | undefined,
  fmt: ReportDateFormat,
): string {
  if (!start) return '';
  const s = formatReportDate(start, fmt);
  const e = end ? formatReportDate(end, fmt) : s;
  return !end || s === e ? s : `${s} to ${e}`;
}

export function romanYear(year: number): string {
  if (year === 1) return 'I';
  if (year === 2) return 'II';
  if (year === 3) return 'III';
  return String(year);
}

export function odTypeReadable(odType?: OdRequest['odType']): string {
  switch (odType) {
    case 'internal_department_work':
      return 'Internal Dept Work';
    case 'sports':
      return 'Sports OD';
    default:
      return 'Event Participation';
  }
}

export function extractFieldValueFromOd(
  req: OdRequest,
  fieldId: ReportFieldId,
  serialNo: number,
  options: {
    dateFormat: ReportDateFormat;
    includeProofLinks: boolean;
    emptyValueText: string;
  },
): string | number {
  const { dateFormat, includeProofLinks, emptyValueText } = options;
  const isInternal = req.odType === 'internal_department_work';
  const isSports = req.odType === 'sports';
  const { academicYear, semester } = deriveAcademicYearAndSemester(req.odStartDate || req.createdAt);
  const odDays = calculateOdDays(req.odStartDate, req.odEndDate, req.durationType);

  const orEmpty = (val?: string | null): string => {
    const trimmed = val?.trim();
    return trimmed && trimmed.length > 0 ? trimmed : emptyValueText;
  };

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
      return `${romanYear(req.studentSnapshot.year)} ${req.studentSnapshot.departmentCode} ${req.studentSnapshot.section}`;
    case 'section':
      return req.studentSnapshot.section;
    case 'academicYear':
      return academicYear;
    case 'semester':
      return semester;
    case 'eventName':
      return isSports
        ? (req.activityName ?? req.eventName)
        : isInternal
          ? (req.workTitle ?? req.eventName)
          : req.eventName;
    case 'eventCategory':
      return isSports
        ? (req.sportsActivityType ?? String(req.eventCategory))
        : isInternal
          ? (req.internalWorkType ?? String(req.eventCategory))
          : String(req.eventCategory);
    case 'subEventName':
      return isSports ? orEmpty(req.sportName) : orEmpty(String(req.eventCategory));
    case 'organizer':
      return isSports ? orEmpty(req.organizerName ?? req.organizer) : orEmpty(req.organizer);
    case 'organizingDepartment':
      return isInternal
        ? `${req.studentSnapshot.departmentCode} Department`
        : isSports
          ? orEmpty(req.organizingAuthority ?? req.sportsCoordinatorName)
          : orEmpty(req.organizer);
    case 'eventDate':
      return formatReportDateRange(req.eventStartDate, req.eventEndDate, dateFormat);
    case 'venue':
      return isInternal ? orEmpty(req.workLocation ?? req.venue) : orEmpty(req.venue);
    case 'participationType':
      return isInternal
        ? emptyValueText
        : isSports
          ? req.participationType === 'team'
            ? 'Team'
            : 'Individual'
          : 'Participant';
    case 'teamName':
      return isSports && req.participationType === 'team' ? orEmpty(req.teamName) : emptyValueText;
    case 'sportName':
      return isSports ? orEmpty(req.sportName) : emptyValueText;
    case 'representationLevel':
      return isSports ? orEmpty(req.representationLevel) : emptyValueText;
    case 'participationStatus':
      if (isInternal) return 'Internal Task (Proof Exempt)';
      if (req.status === 'partially_approved') {
        return 'Partially Approved · Awaiting Event Completion Confirmation';
      }
      if (req.status !== 'approved') return req.status.replace(/_/g, ' ');
      if (req.completionMethod === 'without_documents') {
        return 'Completed (Approved Without Documents)';
      }
      return req.completionStatus === 'verified'
        ? 'Completed & Verified'
        : req.completionStatus === 'submitted'
          ? 'Certificate Submitted'
          : 'Approved / Completed';
    case 'prizePosition':
      if (isInternal) return emptyValueText;
      return isSports ? orEmpty(req.sportsResult) : orEmpty(req.completionNotes ? 'Participated' : '');
    case 'achievementResult':
      if (isInternal) return emptyValueText;
      if (isSports) {
        return orEmpty(
          req.sportsResultDetail
            ? `${req.sportsResult ?? 'Result'}: ${req.sportsResultDetail}`
            : req.sportsResult ?? req.completionNotes,
        );
      }
      return orEmpty(req.completionNotes);
    case 'certificateAvailability':
      if (isInternal) return 'Not required';
      if (isSports && !req.completionVerificationRequired) return 'Not required';
      return req.certificateAvailability
        ? req.certificateAvailability.replace('_', ' ')
        : 'Expected';
    case 'verificationStatus':
      if (isInternal) return 'Proof not required';
      if (req.status === 'partially_approved') {
        return 'Awaiting Event Completion Confirmation';
      }
      if (req.completionMethod === 'without_documents') {
        return 'Approved Without Documents';
      }
      if (isSports && !req.completionVerificationRequired) return 'Not required';
      return req.completionStatus ?? 'pending';
    case 'verificationDate':
      if (isInternal) return emptyValueText;
      return formatReportDate(req.completionVerifiedAt, dateFormat) || emptyValueText;
    case 'odRequestNumber':
      return req.approvalRef ?? req.id;
    case 'odCategory':
      return odTypeReadable(req.odType);
    case 'requestedDate':
      return formatReportDate(req.submittedAt ?? req.createdAt, dateFormat);
    case 'odDate':
      return `${formatReportDateRange(req.odStartDate, req.odEndDate, dateFormat)} (${durationLabel(req.durationType)})`;
    case 'odDays':
      return odDays;
    case 'facultyApprovalStatus':
      return req.facultyApproverName
        ? `Approved (${req.facultyApproverName})`
        : req.status === 'rejected_by_faculty'
          ? 'Rejected by Faculty'
          : req.status === 'approved'
            ? 'Direct HOD Approved'
            : 'Pending';
    case 'hodApprovalStatus':
      return req.hodApproverName
        ? `Approved (${req.hodApproverName})`
        : req.status === 'rejected_by_hod'
          ? 'Rejected by HOD'
          : req.status === 'approved'
            ? 'Faculty Approved'
            : 'Pending';
    case 'approvalDate':
      return formatReportDate(req.approvedAt, dateFormat) || emptyValueText;
    case 'completionStatus':
      return isInternal ? 'not_required' : (req.completionStatus ?? 'pending');
    case 'workType':
      return isInternal ? orEmpty(req.internalWorkType) : emptyValueText;
    case 'workTitle':
      return isInternal ? orEmpty(req.workTitle ?? req.eventName) : emptyValueText;
    case 'assignedFaculty':
      return isInternal
        ? orEmpty(req.assignedFacultyName)
        : isSports
          ? orEmpty(req.sportsCoordinatorName)
          : orEmpty(req.facultyApproverName ?? req.studentSnapshot.classAdvisorName);
    case 'workDescription':
      return isInternal ? orEmpty(req.workDescription ?? req.description) : emptyValueText;
    case 'workDate':
      return isInternal ? formatReportDateRange(req.odStartDate, req.odEndDate, dateFormat) : emptyValueText;
    case 'workLocation':
      return isInternal ? orEmpty(req.workLocation ?? req.venue) : orEmpty(req.venue);
    case 'approvalStatus':
      return req.status.replace(/_/g, ' ');
    case 'proofLinks': {
      // Strictly never expose or require proof links for Internal Department Work OD
      if (!includeProofLinks || isInternal) return emptyValueText;
      const allUrls = [
        ...(req.completionAttachments ?? []).map((a) => a.downloadUrl).filter(Boolean),
        ...(req.attachments ?? []).map((a) => a.downloadUrl).filter(Boolean),
      ] as string[];
      return allUrls.length > 0 ? allUrls.join(' | ') : emptyValueText;
    }
    default:
      return emptyValueText;
  }
}

export const BUILTIN_REPORT_TEMPLATES: ReportTemplate[] = [
  {
    id: 'student_achievement_2024_25_odd',
    name: 'Student Achievement File (All Academic Periods)',
    description: 'Official institutional student achievement log grouped with prize outcomes and verification status.',
    kind: 'builtin',
    datasetHint: 'student_achievements',
    departmentId: BCA_DEPARTMENT.id,
    isShared: true,
    studentAllowed: true,
    reportTitle: 'STUDENT ACHIEVEMENT & CO-CURRICULAR RECORD',
    institutionName: DEFAULT_SYSTEM_SETTINGS.institutionName,
    departmentName: BCA_DEPARTMENT.name,
    docCode: 'BCA / ACH / RECORD',
    headerSubtitle: 'Verified Event Participation, Prizes, Sports & Student Certificates',
    showLogo: true,
    footerText: 'Generated via Digital OD Management System · Verified Academic Records',
    signatureLabels: ['Class Advisor / Event Coordinator', 'Head of Department (BCA)'],
    dateFormat: 'DD/MM/YYYY',
    borders: true,
    fontSize: 10,
    alignment: 'left',
    orientation: 'landscape',
    showEmptyValues: true,
    emptyValueText: '—',
    includeSummarySheet: true,
    defaultFields: [
      'serialNumber',
      'registerNumber',
      'studentName',
      'className',
      'eventCategory',
      'eventName',
      'organizer',
      'eventDate',
      'participationStatus',
      'prizePosition',
      'verificationStatus',
      'proofLinks',
    ],
    columnLabelOverrides: {
      serialNumber: 'S.No',
      registerNumber: 'Reg. No',
      studentName: 'Name of the Student',
      className: 'Class & Sec',
      eventCategory: 'Category',
      eventName: 'Name of the Event / Competition',
      organizer: 'Organizing Institution',
      eventDate: 'Date(s)',
      participationStatus: 'Participation Status',
      prizePosition: 'Prize / Outcome',
      verificationStatus: 'Certificate Verification',
      proofLinks: 'Certificate / Proof Link',
    },
    createdAt: '2026-06-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
  },
  {
    id: 'aasc_iso_f16',
    name: 'AASC ISO F16 — Students Co-curricular Activities',
    description: 'ISO F16 compliance register with document reference box, co-curricular columns, and HOD sign-off block.',
    kind: 'builtin',
    datasetHint: 'event_participation',
    departmentId: BCA_DEPARTMENT.id,
    isShared: true,
    studentAllowed: true,
    reportTitle: 'STUDENTS CO-CURRICULAR & EXTRA-CURRICULAR ACTIVITIES REGISTER',
    institutionName: 'Alpha Arts and Science College (AASC)',
    departmentName: BCA_DEPARTMENT.name,
    docCode: 'AASC / ISO / F16',
    headerSubtitle: 'IQAC & Academic Audit Compliance Form · Department of BCA',
    showLogo: true,
    footerText: 'AASC ISO F16 Quality Record · Electronic Audit Verified',
    signatureLabels: ['Prepared By (Faculty)', 'IQAC Coordinator', 'Head of Department'],
    dateFormat: 'DD/MM/YYYY',
    borders: true,
    fontSize: 10,
    alignment: 'left',
    orientation: 'landscape',
    showEmptyValues: true,
    emptyValueText: '—',
    includeSummarySheet: true,
    defaultFields: [
      'serialNumber',
      'academicYear',
      'semester',
      'registerNumber',
      'studentName',
      'className',
      'eventName',
      'eventCategory',
      'organizer',
      'eventDate',
      'odRequestNumber',
      'prizePosition',
      'verificationStatus',
    ],
    columnLabelOverrides: {
      serialNumber: 'S.No',
      academicYear: 'Acad. Year',
      semester: 'Sem',
      registerNumber: 'Register No.',
      studentName: 'Student Name',
      className: 'Class',
      eventName: 'Activity / Event Title',
      eventCategory: 'Type',
      organizer: 'Organized By / Venue',
      eventDate: 'Period / Date',
      odRequestNumber: 'OD Ref No.',
      prizePosition: 'Achievement / Outcome',
      verificationStatus: 'Verification Status',
    },
    createdAt: '2026-06-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
  },
  {
    id: 'sports_od_registry',
    name: 'Sports Participation & Achievement Register',
    description: 'Dedicated register for college practice, intra/inter-college meets, level, and completion verification.',
    kind: 'builtin',
    datasetHint: 'sports',
    departmentId: BCA_DEPARTMENT.id,
    isShared: true,
    studentAllowed: true,
    reportTitle: 'SPORTS ON-DUTY & TOURNAMENT PARTICIPATION REGISTER',
    institutionName: DEFAULT_SYSTEM_SETTINGS.institutionName,
    departmentName: BCA_DEPARTMENT.name,
    docCode: 'BCA / PED / SPORTS-01',
    headerSubtitle: 'Physical Education & Department Sports Activity Record',
    showLogo: true,
    footerText: 'Sports Authority & Department Record · Digital OD',
    signatureLabels: ['Physical Education Director / Coordinator', 'Head of Department'],
    dateFormat: 'DD-MMM-YYYY',
    borders: true,
    fontSize: 10,
    alignment: 'left',
    orientation: 'landscape',
    showEmptyValues: true,
    emptyValueText: '—',
    includeSummarySheet: true,
    defaultFields: [
      'serialNumber',
      'registerNumber',
      'studentName',
      'className',
      'sportName',
      'eventCategory',
      'eventName',
      'representationLevel',
      'participationType',
      'teamName',
      'odDate',
      'assignedFaculty',
      'achievementResult',
      'verificationStatus',
    ],
    createdAt: '2026-06-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
  },
  {
    id: 'internal_work_register',
    name: 'Internal Department Work OD Register',
    description: 'Zero-proof attendance register for faculty-assigned departmental tasks, labs, and coordination.',
    kind: 'builtin',
    datasetHint: 'internal_department_work',
    departmentId: BCA_DEPARTMENT.id,
    isShared: true,
    studentAllowed: true,
    reportTitle: 'INTERNAL DEPARTMENT WORK ON-DUTY REGISTER',
    institutionName: DEFAULT_SYSTEM_SETTINGS.institutionName,
    departmentName: BCA_DEPARTMENT.name,
    docCode: 'BCA / INT-OD / REG',
    headerSubtitle: 'Authorized Departmental Assignments (No External Certificate Required)',
    showLogo: true,
    footerText: 'Internal Work Attendance Ledger · No Certificate Required',
    signatureLabels: ['Assigning Faculty Member', 'Head of Department'],
    dateFormat: 'DD/MM/YYYY',
    borders: true,
    fontSize: 10,
    alignment: 'left',
    orientation: 'landscape',
    showEmptyValues: true,
    emptyValueText: '—',
    includeSummarySheet: false,
    defaultFields: [
      'serialNumber',
      'registerNumber',
      'studentName',
      'className',
      'workType',
      'workTitle',
      'assignedFaculty',
      'workLocation',
      'workDate',
      'odDays',
      'workDescription',
      'approvalStatus',
      'odRequestNumber',
    ],
    createdAt: '2026-06-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
  },
  {
    id: 'consolidated_od_ledger',
    name: 'Consolidated OD Ledger & Statistics',
    description: 'Clean executive layout across all OD workflows with OD days, sign-off chain, and summary.',
    kind: 'builtin',
    datasetHint: 'all_od',
    departmentId: BCA_DEPARTMENT.id,
    isShared: true,
    studentAllowed: true,
    reportTitle: 'DIGITAL ON-DUTY CONSOLIDATED REPORT',
    institutionName: DEFAULT_SYSTEM_SETTINGS.institutionName,
    departmentName: BCA_DEPARTMENT.name,
    docCode: 'BCA / OD / LEDGER',
    headerSubtitle: 'Official Academic On-Duty Authorization Report',
    showLogo: true,
    footerText: 'Digital OD Portal Export · Alpha Group of Institutions',
    signatureLabels: ['Faculty Advisor', 'Head of Department'],
    dateFormat: 'DD/MM/YYYY',
    borders: true,
    fontSize: 10,
    alignment: 'left',
    orientation: 'landscape',
    showEmptyValues: true,
    emptyValueText: '—',
    includeSummarySheet: true,
    defaultFields: [
      'serialNumber',
      'odRequestNumber',
      'odCategory',
      'registerNumber',
      'studentName',
      'className',
      'eventName',
      'organizer',
      'odDate',
      'odDays',
      'approvalStatus',
      'approvalDate',
      'completionStatus',
    ],
    createdAt: '2026-06-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
  },
];

export function buildDefaultColumnsForDataset(
  dataset: ReportDatasetType,
  template?: ReportTemplate,
): ReportColumnConfig[] {
  const datasetFields = getFieldsForDataset(dataset);
  const preferredOrder = template?.defaultFields ?? [];

  const orderedIds: ReportFieldId[] = [];
  for (const id of preferredOrder) {
    if (datasetFields.some((f) => f.id === id) && !orderedIds.includes(id)) {
      orderedIds.push(id);
    }
  }

  // Fallback default columns when template has custom/different dataset hint
  const fallbackIncludedCount = orderedIds.length > 0 ? orderedIds.length : Math.min(9, datasetFields.length);
  const remaining = datasetFields.filter((f) => !orderedIds.includes(f.id));

  const all = [
    ...orderedIds.map((id, idx) => {
      const def = datasetFields.find((d) => d.id === id)!;
      return {
        fieldId: id,
        header: template?.columnLabelOverrides?.[id] ?? def.label,
        included: true,
        order: idx,
        width: def.defaultWidth,
      };
    }),
    ...remaining.map((def, idx) => ({
      fieldId: def.id,
      header: template?.columnLabelOverrides?.[def.id] ?? def.label,
      included: orderedIds.length === 0 ? idx < fallbackIncludedCount : false,
      order: orderedIds.length + idx,
      width: def.defaultWidth,
    })),
  ];

  return all;
}

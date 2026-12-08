import type {
  EventCategory,
  OdStatus,
  OdType,
  SportsResultType,
  UserRole,
} from './domain';

export type ReportDatasetType =
  | 'all_od'
  | 'event_participation'
  | 'internal_department_work'
  | 'sports'
  | 'student_achievements'
  | 'completion_verification'
  | 'class_department_stats';

export type ReportScopeMode =
  | 'self'
  | 'single_student'
  | 'multiple_students'
  | 'entire_class'
  | 'entire_department'
  | 'specific_event'
  | 'custom_combination';

export type ReportFieldId =
  | 'serialNumber'
  | 'studentName'
  | 'registerNumber'
  | 'department'
  | 'year'
  | 'className'
  | 'section'
  | 'academicYear'
  | 'semester'
  | 'eventName'
  | 'eventCategory'
  | 'subEventName'
  | 'organizer'
  | 'organizingDepartment'
  | 'eventDate'
  | 'venue'
  | 'participationType'
  | 'teamName'
  | 'sportName'
  | 'representationLevel'
  | 'participationStatus'
  | 'prizePosition'
  | 'achievementResult'
  | 'certificateAvailability'
  | 'verificationStatus'
  | 'verificationDate'
  | 'odRequestNumber'
  | 'odCategory'
  | 'requestedDate'
  | 'odDate'
  | 'odDays'
  | 'facultyApprovalStatus'
  | 'hodApprovalStatus'
  | 'approvalDate'
  | 'completionStatus'
  | 'workType'
  | 'workTitle'
  | 'assignedFaculty'
  | 'workDescription'
  | 'workDate'
  | 'workLocation'
  | 'approvalStatus'
  | 'proofLinks'
  | 'statsGroup'
  | 'totalRequests'
  | 'approvedCount'
  | 'pendingCount'
  | 'rejectedCount'
  | 'totalOdDays'
  | 'certificatesSubmitted'
  | 'certificatesVerified';

export interface ReportColumnConfig {
  fieldId: ReportFieldId;
  header: string;
  included: boolean;
  order: number;
  width?: number;
}

export type ReportGroupingOption =
  | 'none'
  | 'student'
  | 'event'
  | 'department'
  | 'class'
  | 'section'
  | 'academic_year'
  | 'semester'
  | 'event_category'
  | 'achievement_type';

export type ReportSheetMode = 'consolidated' | 'per_group_sheets' | 'zip_workbooks';

export type ReportFormat = 'xlsx' | 'pdf' | 'csv';

export type ReportDateFormat = 'YYYY-MM-DD' | 'DD/MM/YYYY' | 'DD-MMM-YYYY';

export type ReportAlignment = 'left' | 'center' | 'right';

export type ReportOrientation = 'portrait' | 'landscape';

export interface ReportScopeConfig {
  mode: ReportScopeMode;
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
  odTypes?: OdType[];
  eventCategories?: EventCategory[];
  statuses?: OdStatus[];
  completionStatuses?: Array<'not_required' | 'pending' | 'submitted' | 'verified'>;
  sportsResults?: SportsResultType[];
  dateFrom?: string;
  dateTo?: string;
  searchText?: string;
}

export interface UploadedTemplateMeta {
  sourceFileName: string;
  sheetName: string;
  headerRowIndex: number;
  startDataRowIndex: number;
  detectedHeaders: string[];
  columnMappings: Record<string, ReportFieldId | ''>;
  placeholderTokens: string[];
  warnings: string[];
  serializedBase64?: string;
}

export interface ReportTemplate {
  id: string;
  name: string;
  description: string;
  kind: 'builtin' | 'custom' | 'uploaded';
  datasetHint?: ReportDatasetType;
  departmentId: string;
  ownerId?: string;
  isShared: boolean;
  studentAllowed: boolean;
  reportTitle: string;
  institutionName: string;
  departmentName: string;
  docCode?: string;
  headerSubtitle?: string;
  showLogo: boolean;
  footerText: string;
  signatureLabels: string[];
  dateFormat: ReportDateFormat;
  borders: boolean;
  fontSize: number;
  alignment: ReportAlignment;
  orientation: ReportOrientation;
  showEmptyValues: boolean;
  emptyValueText: string;
  includeSummarySheet: boolean;
  defaultFields: ReportFieldId[];
  columnLabelOverrides?: Partial<Record<ReportFieldId, string>>;
  uploadedMeta?: UploadedTemplateMeta;
  createdAt: string;
  updatedAt: string;
}

export interface ReportQueryConfig {
  dataset: ReportDatasetType;
  scope: ReportScopeConfig;
  columns: ReportColumnConfig[];
  sortBy: ReportFieldId;
  sortDirection: 'asc' | 'desc';
  grouping: ReportGroupingOption;
  sheetMode: ReportSheetMode;
  includeSerialNumbers: boolean;
  dateFormat: ReportDateFormat;
  includeProofLinks: boolean;
  templateId: string;
  format: ReportFormat;
}

export interface ReportPreset {
  id: string;
  name: string;
  description?: string;
  ownerId: string;
  ownerRole: UserRole;
  departmentId: string;
  isShared: boolean;
  config: ReportQueryConfig;
  createdAt: string;
  updatedAt: string;
}

export interface ReportExportAuditRecord {
  id: string;
  actorId: string;
  actorName: string;
  actorRole: UserRole;
  departmentId: string;
  dataset: ReportDatasetType;
  scopeMode: ReportScopeMode;
  format: ReportFormat;
  exportType: 'populated' | 'blank_template';
  templateId: string;
  templateName: string;
  recordCount: number;
  fileName: string;
  executionMode: 'client' | 'cloud_function';
  createdAt: string;
  expiresAt?: string;
}

export interface ReportDataRow {
  rowId: string;
  studentId: string;
  academicYear: string;
  semester: 'Odd' | 'Even';
  values: Record<ReportFieldId, string | number>;
}

export interface ReportGroupBucket {
  key: string;
  label: string;
  rows: ReportDataRow[];
}

export interface GeneratedReportResult {
  bytes: Uint8Array;
  fileName: string;
  mimeType: string;
  isZip: boolean;
  rowCount: number;
  groupCount: number;
  warnings: string[];
}

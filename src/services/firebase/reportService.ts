import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  query,
  setDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { getFirebaseClients } from './config';
import { BCA_DEPARTMENT } from '@/lib/seedData';
import { sanitizeFirestoreData } from '@/lib/utils';
import {
  BUILTIN_REPORT_TEMPLATES,
  buildDefaultColumnsForDataset,
} from '@/lib/reporting/reportCatalog';
import {
  assertUserCanRunReportConfig,
  buildReportGroups,
} from '@/lib/reporting/reportAuthorization';
import {
  generateReportDocument,
  triggerBinaryDownload,
} from '@/lib/reporting/reportGenerators';
import type { OdRequest, UserProfile } from '@/types/domain';
import type {
  GeneratedReportResult,
  ReportExportAuditRecord,
  ReportPreset,
  ReportQueryConfig,
  ReportTemplate,
} from '@/types/reporting';

const USE_CLOUD_FUNCTIONS = import.meta.env.VITE_USE_CLOUD_FUNCTIONS === 'true';

export function buildBuiltinPresets(actor: UserProfile): ReportPreset[] {
  const isoTemplate = BUILTIN_REPORT_TEMPLATES.find((t) => t.id === 'aasc_iso_f16')!;
  const achTemplate = BUILTIN_REPORT_TEMPLATES.find(
    (t) => t.id === 'student_achievement_2024_25_odd',
  )!;
  const sportsTemplate = BUILTIN_REPORT_TEMPLATES.find((t) => t.id === 'sports_od_registry')!;
  const internalTemplate = BUILTIN_REPORT_TEMPLATES.find(
    (t) => t.id === 'internal_work_register',
  )!;
  const ledgerTemplate = BUILTIN_REPORT_TEMPLATES.find(
    (t) => t.id === 'consolidated_od_ledger',
  )!;

  if (actor.role === 'student') {
    return [
      {
        id: 'preset_student_portfolio',
        name: 'My Complete OD Portfolio',
        description: 'All your approved and pending OD applications cleanly organized.',
        ownerId: actor.uid,
        ownerRole: actor.role,
        departmentId: actor.departmentId,
        isShared: false,
        config: {
          dataset: 'all_od',
          scope: { mode: 'self' },
          columns: buildDefaultColumnsForDataset('all_od', ledgerTemplate),
          sortBy: 'odDate',
          sortDirection: 'desc',
          grouping: 'none',
          sheetMode: 'consolidated',
          includeSerialNumbers: true,
          dateFormat: 'DD/MM/YYYY',
          includeProofLinks: true,
          templateId: ledgerTemplate.id,
          format: 'pdf',
        },
        createdAt: '2026-06-01T00:00:00.000Z',
        updatedAt: '2026-12-01T00:00:00.000Z',
      },
      {
        id: 'preset_student_achievements',
        name: 'My Verified Event & Achievement Record',
        description: 'AASC Achievement format with participation & certificate links.',
        ownerId: actor.uid,
        ownerRole: actor.role,
        departmentId: actor.departmentId,
        isShared: false,
        config: {
          dataset: 'student_achievements',
          scope: { mode: 'self' },
          columns: buildDefaultColumnsForDataset('student_achievements', achTemplate),
          sortBy: 'eventDate',
          sortDirection: 'desc',
          grouping: 'none',
          sheetMode: 'consolidated',
          includeSerialNumbers: true,
          dateFormat: 'DD/MM/YYYY',
          includeProofLinks: true,
          templateId: achTemplate.id,
          format: 'xlsx',
        },
        createdAt: '2026-06-01T00:00:00.000Z',
        updatedAt: '2026-12-01T00:00:00.000Z',
      },
      {
        id: 'preset_student_internal',
        name: 'My Internal Department Work',
        description: 'Faculty-assigned departmental tasks without proof prompts.',
        ownerId: actor.uid,
        ownerRole: actor.role,
        departmentId: actor.departmentId,
        isShared: false,
        config: {
          dataset: 'internal_department_work',
          scope: { mode: 'self' },
          columns: buildDefaultColumnsForDataset('internal_department_work', internalTemplate),
          sortBy: 'workDate',
          sortDirection: 'desc',
          grouping: 'none',
          sheetMode: 'consolidated',
          includeSerialNumbers: true,
          dateFormat: 'DD/MM/YYYY',
          includeProofLinks: false,
          templateId: internalTemplate.id,
          format: 'xlsx',
        },
        createdAt: '2026-06-01T00:00:00.000Z',
        updatedAt: '2026-12-01T00:00:00.000Z',
      },
    ];
  }

  return [
    {
      id: 'preset_iso_f16',
      name: 'ISO F16 Co-Curricular Report',
      description: 'Official AASC ISO F16 format ready for IQAC / HOD sign-off.',
      ownerId: actor.uid,
      ownerRole: actor.role,
      departmentId: actor.departmentId,
      isShared: true,
      config: {
        dataset: 'event_participation',
        scope: {
          mode: actor.role === 'hod' ? 'entire_department' : 'custom_combination',
          departmentId: actor.departmentId,
          statuses: ['approved'],
        },
        columns: buildDefaultColumnsForDataset('event_participation', isoTemplate),
        sortBy: 'studentName',
        sortDirection: 'asc',
        grouping: 'class',
        sheetMode: 'per_group_sheets',
        includeSerialNumbers: true,
        dateFormat: 'DD/MM/YYYY',
        includeProofLinks: true,
        templateId: isoTemplate.id,
        format: 'xlsx',
      },
      createdAt: '2026-06-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    },
    {
      id: 'preset_iii_bca_achievements',
      name: 'III BCA Achievement Report',
      description: 'Final year BCA verified hackathons, competitions & certificates.',
      ownerId: actor.uid,
      ownerRole: actor.role,
      departmentId: actor.departmentId,
      isShared: true,
      config: {
        dataset: 'student_achievements',
        scope: {
          mode: 'custom_combination',
          departmentId: actor.departmentId,
          years: [3],
        },
        columns: buildDefaultColumnsForDataset('student_achievements', achTemplate),
        sortBy: 'registerNumber',
        sortDirection: 'asc',
        grouping: 'section',
        sheetMode: 'consolidated',
        includeSerialNumbers: true,
        dateFormat: 'DD/MM/YYYY',
        includeProofLinks: true,
        templateId: achTemplate.id,
        format: 'xlsx',
      },
      createdAt: '2026-06-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    },
    {
      id: 'preset_sports_all',
      name: 'All Sports Participation',
      description: 'Inter-college, intra-college, practice & athletic achievements.',
      ownerId: actor.uid,
      ownerRole: actor.role,
      departmentId: actor.departmentId,
      isShared: true,
      config: {
        dataset: 'sports',
        scope: {
          mode: actor.role === 'hod' ? 'entire_department' : 'custom_combination',
          departmentId: actor.departmentId,
        },
        columns: buildDefaultColumnsForDataset('sports', sportsTemplate),
        sortBy: 'odDate',
        sortDirection: 'desc',
        grouping: 'event_category',
        sheetMode: 'consolidated',
        includeSerialNumbers: true,
        dateFormat: 'DD-MMM-YYYY',
        includeProofLinks: true,
        templateId: sportsTemplate.id,
        format: 'xlsx',
      },
      createdAt: '2026-06-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    },
    {
      id: 'preset_internal_od',
      name: 'Internal Department Work Summary',
      description: 'Lab maintenance, volunteering, technical tasks (zero proof fields).',
      ownerId: actor.uid,
      ownerRole: actor.role,
      departmentId: actor.departmentId,
      isShared: true,
      config: {
        dataset: 'internal_department_work',
        scope: { mode: 'custom_combination', departmentId: actor.departmentId },
        columns: buildDefaultColumnsForDataset('internal_department_work', internalTemplate),
        sortBy: 'workDate',
        sortDirection: 'desc',
        grouping: 'none',
        sheetMode: 'consolidated',
        includeSerialNumbers: true,
        dateFormat: 'DD/MM/YYYY',
        includeProofLinks: false,
        templateId: internalTemplate.id,
        format: 'xlsx',
      },
      createdAt: '2026-06-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    },
  ];
}

export function subscribeReportTemplates(
  actor: UserProfile,
  onData: (templates: ReportTemplate[]) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  const baseForRole = BUILTIN_REPORT_TEMPLATES.filter(
    (t) => actor.role !== 'student' || t.studentAllowed,
  );
  const clients = getFirebaseClients();
  if (!clients) {
    onData(baseForRole);
    return () => {};
  }

  const col = collection(clients.db, 'reportTemplates');
  const q =
    actor.role === 'student'
      ? query(col, where('departmentId', '==', BCA_DEPARTMENT.id), where('studentAllowed', '==', true))
      : query(col, where('departmentId', '==', BCA_DEPARTMENT.id));

  return onSnapshot(
    q,
    (snap) => {
      const custom = snap.docs
        .map((d) => ({ ...(d.data() as Omit<ReportTemplate, 'id'>), id: d.id }))
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      onData([...custom, ...baseForRole]);
    },
    (err) => {
      onData(baseForRole);
      onError?.(err);
    },
  );
}

export async function saveReportTemplate(
  actor: UserProfile,
  template: ReportTemplate,
): Promise<ReportTemplate> {
  if (actor.role !== 'faculty' && actor.role !== 'hod') {
    throw new Error('Only authorized faculty and HOD can save custom or uploaded templates.');
  }
  const clients = getFirebaseClients();
  if (!clients) throw new Error('Firebase is not configured.');

  const now = new Date().toISOString();
  const id = template.id || `tpl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const record: ReportTemplate = sanitizeFirestoreData({
    ...template,
    id,
    departmentId: actor.departmentId,
    ownerId: actor.uid,
    isShared: actor.role === 'hod' ? template.isShared : false,
    createdAt: template.createdAt || now,
    updatedAt: now,
  });

  await setDoc(doc(clients.db, 'reportTemplates', id), record);
  return record;
}

export async function deleteReportTemplate(templateId: string): Promise<void> {
  const clients = getFirebaseClients();
  if (!clients) return;
  await deleteDoc(doc(clients.db, 'reportTemplates', templateId));
}

export function subscribeReportPresets(
  actor: UserProfile,
  onData: (presets: ReportPreset[]) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  const builtins = buildBuiltinPresets(actor);
  const clients = getFirebaseClients();
  if (!clients) {
    onData(builtins);
    return () => {};
  }

  const q =
    actor.role === 'student'
      ? query(collection(clients.db, 'reportPresets'), where('ownerId', '==', actor.uid))
      : query(
          collection(clients.db, 'reportPresets'),
          where('departmentId', '==', BCA_DEPARTMENT.id),
        );

  return onSnapshot(
    q,
    (snap) => {
      const saved = snap.docs
        .map((d) => ({ ...(d.data() as Omit<ReportPreset, 'id'>), id: d.id }))
        .filter((p) => p.ownerId === actor.uid || (p.isShared && actor.role !== 'student'))
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      onData([...saved, ...builtins]);
    },
    (err) => {
      onData(builtins);
      onError?.(err);
    },
  );
}

export async function saveReportPreset(
  actor: UserProfile,
  input: {
    id?: string;
    name: string;
    description?: string;
    isShared?: boolean;
    config: ReportQueryConfig;
  },
): Promise<ReportPreset> {
  const clients = getFirebaseClients();
  if (!clients) throw new Error('Firebase is not configured.');

  const now = new Date().toISOString();
  const id = input.id || `preset_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const record: ReportPreset = sanitizeFirestoreData({
    id,
    name: input.name.trim(),
    description: input.description?.trim() || undefined,
    ownerId: actor.uid,
    ownerRole: actor.role,
    departmentId: actor.departmentId,
    isShared: actor.role === 'hod' ? Boolean(input.isShared) : false,
    config: input.config,
    createdAt: now,
    updatedAt: now,
  });

  await setDoc(doc(clients.db, 'reportPresets', id), record);
  return record;
}

export async function deleteReportPreset(presetId: string): Promise<void> {
  const clients = getFirebaseClients();
  if (!clients) return;
  await deleteDoc(doc(clients.db, 'reportPresets', presetId));
}

export async function listAuthorizedStudents(actor: UserProfile): Promise<UserProfile[]> {
  if (actor.role === 'student') return [actor];
  const clients = getFirebaseClients();
  if (!clients) return [];
  const snap = await getDocs(
    query(
      collection(clients.db, 'users'),
      where('departmentId', '==', actor.departmentId),
      where('role', '==', 'student'),
    ),
  );
  return snap.docs
    .map((d) => ({ ...(d.data() as Omit<UserProfile, 'uid'>), uid: d.id }))
    .filter((stu) => {
      if (!stu.isActive) return false;
      if (actor.role === 'hod') return true;
      return !stu.classAdvisorId || stu.classAdvisorId === actor.uid;
    })
    .sort((a, b) => (a.registerNumber ?? a.name).localeCompare(b.registerNumber ?? b.name));
}

export function subscribeAuthorizedStudents(
  actor: UserProfile,
  onData: (students: UserProfile[]) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  if (actor.role === 'student') {
    onData([actor]);
    return () => {};
  }
  const clients = getFirebaseClients();
  if (!clients) {
    onData([]);
    return () => {};
  }

  const q = query(
    collection(clients.db, 'users'),
    where('departmentId', '==', actor.departmentId),
    where('role', '==', 'student'),
  );
  return onSnapshot(
    q,
    (snap) => {
      const students = snap.docs
        .map((d) => ({ ...(d.data() as Omit<UserProfile, 'uid'>), uid: d.id }))
        .filter((stu) => {
          if (!stu.isActive) return false;
          if (actor.role === 'hod') return true;
          return !stu.classAdvisorId || stu.classAdvisorId === actor.uid;
        })
        .sort((a, b) => (a.registerNumber ?? a.name).localeCompare(b.registerNumber ?? b.name));
      onData(students);
    },
    (err) => onError?.(err),
  );
}

export function subscribeReportExports(
  actor: UserProfile,
  onData: (exportsList: ReportExportAuditRecord[]) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  const clients = getFirebaseClients();
  if (!clients) {
    onData([]);
    return () => {};
  }
  const q =
    actor.role === 'hod'
      ? query(
          collection(clients.db, 'reportExports'),
          where('departmentId', '==', actor.departmentId),
        )
      : query(collection(clients.db, 'reportExports'), where('actorId', '==', actor.uid));

  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => ({ ...(d.data() as Omit<ReportExportAuditRecord, 'id'>), id: d.id }))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .slice(0, 25);
      onData(items);
    },
    (err) => onError?.(err),
  );
}

async function logClientReportAudit(
  actor: UserProfile,
  config: ReportQueryConfig,
  template: ReportTemplate,
  result: GeneratedReportResult,
  isBlank: boolean,
): Promise<void> {
  const clients = getFirebaseClients();
  if (!clients) return;
  const id = `exp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 15 * 60 * 1000).toISOString();
  const record: ReportExportAuditRecord = sanitizeFirestoreData({
    id,
    actorId: actor.uid,
    actorName: actor.name,
    actorRole: actor.role,
    departmentId: actor.departmentId,
    dataset: config.dataset,
    scopeMode: config.scope.mode,
    format: config.format,
    exportType: isBlank ? 'blank_template' : 'populated',
    templateId: template.id,
    templateName: template.name,
    recordCount: result.rowCount,
    fileName: result.fileName,
    executionMode: 'client',
    createdAt: now.toISOString(),
    expiresAt,
  });
  try {
    await setDoc(doc(clients.db, 'reportExports', id), record);
  } catch {
    // Non-fatal if audit rules haven't been published yet
  }
}

export async function executeReportExport(params: {
  actor: UserProfile;
  requests: OdRequest[];
  config: ReportQueryConfig;
  template: ReportTemplate;
  isBlank: boolean;
}): Promise<GeneratedReportResult> {
  const { actor, requests, config, template, isBlank } = params;
  assertUserCanRunReportConfig(actor, config, template);

  const clients = getFirebaseClients();
  if (USE_CLOUD_FUNCTIONS && clients) {
    const fn = httpsCallable<
      { config: ReportQueryConfig; template: ReportTemplate; isBlank: boolean },
      {
        downloadUrl?: string;
        base64Data?: string;
        fileName: string;
        mimeType: string;
        isZip: boolean;
        rowCount: number;
        groupCount: number;
        warnings: string[];
      }
    >(getFunctions(clients.app), 'generateCustomReport');

    const res = await fn({ config, template, isBlank });
    const data = res.data;
    if (data.downloadUrl) {
      const anchor = document.createElement('a');
      anchor.href = data.downloadUrl;
      anchor.download = data.fileName;
      anchor.target = '_blank';
      anchor.rel = 'noreferrer';
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      return {
        bytes: new Uint8Array(0),
        fileName: data.fileName,
        mimeType: data.mimeType,
        isZip: data.isZip,
        rowCount: data.rowCount,
        groupCount: data.groupCount,
        warnings: data.warnings ?? [],
      };
    }
    if (data.base64Data) {
      const binStr = atob(data.base64Data);
      const bytes = new Uint8Array(binStr.length);
      for (let i = 0; i < binStr.length; i += 1) bytes[i] = binStr.charCodeAt(i);
      triggerBinaryDownload(bytes, data.fileName, data.mimeType);
      return {
        bytes,
        fileName: data.fileName,
        mimeType: data.mimeType,
        isZip: data.isZip,
        rowCount: data.rowCount,
        groupCount: data.groupCount,
        warnings: data.warnings ?? [],
      };
    }
  }

  const { groups, totalRows } = isBlank
    ? { groups: [{ key: 'blank', label: 'Blank Format', rows: [] }], totalRows: 0 }
    : buildReportGroups(actor, requests, config, template);

  const result = await generateReportDocument({
    config,
    template,
    groups,
    totalRows,
    isBlank,
    generatedByName: actor.name,
  });

  triggerBinaryDownload(result.bytes, result.fileName, result.mimeType);
  await logClientReportAudit(actor, config, template, result, isBlank);
  return result;
}

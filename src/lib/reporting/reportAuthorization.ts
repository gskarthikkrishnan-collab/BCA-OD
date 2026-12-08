import type { OdRequest, UserProfile } from '@/types/domain';
import type {
  ReportDataRow,
  ReportFieldId,
  ReportGroupBucket,
  ReportGroupingOption,
  ReportQueryConfig,
  ReportTemplate,
} from '@/types/reporting';
import {
  deriveAcademicYearAndSemester,
  extractFieldValueFromOd,
  odTypeReadable,
  romanYear,
} from './reportCatalog';
import { calculateOdDays } from '@/lib/utils';

export function isFacultyAuthorizedForRequest(faculty: UserProfile, req: OdRequest): boolean {
  if (req.departmentId !== faculty.departmentId) return false;
  if (req.odType === 'internal_department_work') {
    return !req.assignedFacultyId || req.assignedFacultyId === faculty.uid;
  }
  if (req.odType === 'sports') {
    return (
      req.sportsCoordinatorId === faculty.uid ||
      !req.studentSnapshot.classAdvisorId ||
      req.studentSnapshot.classAdvisorId === faculty.uid
    );
  }
  return !req.studentSnapshot.classAdvisorId || req.studentSnapshot.classAdvisorId === faculty.uid;
}

export function assertUserCanRunReportConfig(
  actor: UserProfile,
  config: ReportQueryConfig,
  template?: ReportTemplate,
): void {
  if (!actor.isActive) {
    throw new Error('Your account is inactive and cannot generate reports.');
  }

  if (actor.role === 'student') {
    if (config.dataset === 'class_department_stats') {
      throw new Error('Class and department statistical reports are restricted to staff and HOD.');
    }
    if (
      config.scope.mode !== 'self' &&
      !(config.scope.mode === 'single_student' && config.scope.studentId === actor.uid) &&
      !(
        config.scope.mode === 'multiple_students' &&
        config.scope.studentIds?.length === 1 &&
        config.scope.studentIds[0] === actor.uid
      )
    ) {
      throw new Error('Students may only generate reports for their own OD records.');
    }
    if (template && !template.studentAllowed && template.ownerId !== actor.uid) {
      throw new Error('This template is restricted to authorized staff and HOD.');
    }
    return;
  }

  if (config.scope.departmentId && config.scope.departmentId !== actor.departmentId) {
    throw new Error('Cross-department reporting is not permitted.');
  }

  if (actor.role === 'faculty' && config.scope.mode === 'entire_department') {
    throw new Error('Entire department reports require HOD authorization.');
  }
}

export function filterAuthorizedOdRequests(
  actor: UserProfile,
  allRequests: OdRequest[],
  config: ReportQueryConfig,
): OdRequest[] {
  const { dataset, scope } = config;

  // Step 1: Strict authorization perimeter
  const roleScoped = allRequests.filter((req) => {
    if (actor.role === 'student') return req.studentId === actor.uid;
    if (actor.role === 'hod') return req.departmentId === actor.departmentId;
    return isFacultyAuthorizedForRequest(actor, req);
  });

  // Step 2: Dataset filter
  const datasetFiltered = roleScoped.filter((req) => {
    const odType = req.odType ?? 'event_participation';
    switch (dataset) {
      case 'event_participation':
        return odType === 'event_participation';
      case 'internal_department_work':
        return odType === 'internal_department_work';
      case 'sports':
        return odType === 'sports';
      case 'student_achievements':
        return odType !== 'internal_department_work' && req.status === 'approved';
      case 'completion_verification':
        return (
          odType !== 'internal_department_work' &&
          req.status === 'approved' &&
          (odType === 'sports'
            ? Boolean(req.completionVerificationRequired)
            : req.completionVerificationRequired !== false)
        );
      case 'all_od':
      case 'class_department_stats':
      default:
        return true;
    }
  });

  // Step 3: Scope & custom filters
  const q = scope.searchText?.trim().toLowerCase() ?? '';
  return datasetFiltered.filter((req) => {
    // Scope modes
    if (scope.mode === 'single_student' && scope.studentId) {
      if (req.studentId !== scope.studentId) return false;
    } else if (scope.mode === 'multiple_students') {
      const selected = new Set(scope.studentIds ?? []);
      if (selected.size === 0 || !selected.has(req.studentId)) return false;
    } else if (scope.mode === 'entire_class') {
      if (scope.year && req.studentSnapshot.year !== scope.year) return false;
      if (scope.section && scope.section !== 'ALL' && req.studentSnapshot.section !== scope.section) {
        return false;
      }
    } else if (scope.mode === 'specific_event') {
      const selectedEvents = new Set(
        (scope.eventNames ?? []).map((e) => e.trim().toLowerCase()).filter(Boolean),
      );
      if (selectedEvents.size > 0) {
        const title = (req.activityName ?? req.workTitle ?? req.eventName).trim().toLowerCase();
        if (!selectedEvents.has(title)) return false;
      }
    }

    // Shared attribute filters (also used for entire_department & custom_combination)
    if (scope.years && scope.years.length > 0 && !scope.years.includes(req.studentSnapshot.year)) {
      return false;
    }
    if (
      scope.sections &&
      scope.sections.length > 0 &&
      !scope.sections.includes(req.studentSnapshot.section)
    ) {
      return false;
    }

    const { academicYear, semester } = deriveAcademicYearAndSemester(req.odStartDate || req.createdAt);
    if (scope.academicYear && scope.academicYear !== 'ALL' && academicYear !== scope.academicYear) {
      return false;
    }
    if (scope.semester && scope.semester !== 'All' && semester !== scope.semester) {
      return false;
    }

    if (scope.odTypes && scope.odTypes.length > 0) {
      const t = req.odType ?? 'event_participation';
      if (!scope.odTypes.includes(t)) return false;
    }
    if (scope.eventCategories && scope.eventCategories.length > 0) {
      if (!scope.eventCategories.includes(req.eventCategory as never)) return false;
    }
    if (scope.statuses && scope.statuses.length > 0 && !scope.statuses.includes(req.status)) {
      return false;
    }
    if (scope.completionStatuses && scope.completionStatuses.length > 0) {
      const comp = req.completionStatus ?? 'pending';
      if (!scope.completionStatuses.includes(comp)) return false;
    }
    if (scope.sportsResults && scope.sportsResults.length > 0) {
      if (!req.sportsResult || !scope.sportsResults.includes(req.sportsResult)) return false;
    }
    if (scope.dateFrom && req.odEndDate < scope.dateFrom) return false;
    if (scope.dateTo && req.odStartDate > scope.dateTo) return false;

    if (q) {
      const haystack = [
        req.studentSnapshot.name,
        req.studentSnapshot.registerNumber,
        req.eventName,
        req.workTitle ?? '',
        req.activityName ?? '',
        req.sportName ?? '',
        req.organizer,
        req.approvalRef ?? '',
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(q)) return false;
    }

    return true;
  });
}

function buildStatsRows(
  requests: OdRequest[],
  grouping: ReportGroupingOption,
  dateFormat: ReportQueryConfig['dateFormat'],
): ReportDataRow[] {
  const buckets = new Map<string, { label: string; academicYear: string; semester: 'Odd' | 'Even'; items: OdRequest[] }>();

  for (const req of requests) {
    const { academicYear, semester } = deriveAcademicYearAndSemester(req.odStartDate || req.createdAt);
    let key = `${romanYear(req.studentSnapshot.year)} ${req.studentSnapshot.departmentCode} ${req.studentSnapshot.section}`;
    if (grouping === 'department') key = req.studentSnapshot.departmentCode;
    else if (grouping === 'event_category') key = String(req.eventCategory);
    else if (grouping === 'academic_year') key = academicYear;
    else if (grouping === 'semester') key = `${academicYear} (${semester})`;
    else if (grouping === 'student') {
      key = `${req.studentSnapshot.name} (${req.studentSnapshot.registerNumber})`;
    }

    const existing = buckets.get(key);
    if (existing) {
      existing.items.push(req);
    } else {
      buckets.set(key, { label: key, academicYear, semester, items: [req] });
    }
  }

  return Array.from(buckets.values())
    .sort((a, b) => a.label.localeCompare(b.label))
    .map((bucket, idx) => {
      let approved = 0;
      let pending = 0;
      let rejected = 0;
      let totalDays = 0;
      let submitted = 0;
      let verified = 0;
      for (const r of bucket.items) {
        if (r.status === 'approved') {
          approved += 1;
          totalDays += calculateOdDays(r.odStartDate, r.odEndDate, r.durationType);
        } else if (r.status === 'rejected_by_faculty' || r.status === 'rejected_by_hod') {
          rejected += 1;
        } else if (r.status !== 'draft') {
          pending += 1;
        }
        if (r.completionStatus === 'submitted' || r.completionStatus === 'verified') {
          submitted += 1;
        }
        if (r.completionStatus === 'verified') {
          verified += 1;
        }
      }

      const emptyRow = {} as Record<ReportFieldId, string | number>;
      emptyRow.serialNumber = idx + 1;
      emptyRow.statsGroup = bucket.label;
      emptyRow.totalRequests = bucket.items.length;
      emptyRow.approvedCount = approved;
      emptyRow.pendingCount = pending;
      emptyRow.rejectedCount = rejected;
      emptyRow.totalOdDays = totalDays;
      emptyRow.certificatesSubmitted = submitted;
      emptyRow.certificatesVerified = verified;
      emptyRow.academicYear = bucket.academicYear;
      emptyRow.semester = bucket.semester;
      emptyRow.odDate = `${dateFormat}`;

      return {
        rowId: `stats_${idx}`,
        studentId: 'stats',
        academicYear: bucket.academicYear,
        semester: bucket.semester,
        values: emptyRow,
      };
    });
}

function groupKeyForRequest(
  req: OdRequest,
  grouping: ReportGroupingOption,
): { key: string; label: string } {
  const { academicYear, semester } = deriveAcademicYearAndSemester(req.odStartDate || req.createdAt);
  switch (grouping) {
    case 'student':
      return {
        key: req.studentId,
        label: `${req.studentSnapshot.registerNumber} - ${req.studentSnapshot.name}`,
      };
    case 'event': {
      const title = req.activityName ?? req.workTitle ?? req.eventName;
      return { key: title.toLowerCase(), label: title };
    }
    case 'department':
      return {
        key: req.studentSnapshot.departmentCode,
        label: `${req.studentSnapshot.departmentCode} Department`,
      };
    case 'class':
      return {
        key: `${req.studentSnapshot.year}_${req.studentSnapshot.section}`,
        label: `${romanYear(req.studentSnapshot.year)} ${req.studentSnapshot.departmentCode} ${req.studentSnapshot.section}`,
      };
    case 'section':
      return {
        key: `Sec_${req.studentSnapshot.section}`,
        label: `Section ${req.studentSnapshot.section}`,
      };
    case 'academic_year':
      return { key: academicYear, label: `AY ${academicYear}` };
    case 'semester':
      return { key: `${academicYear}_${semester}`, label: `${academicYear} (${semester} Sem)` };
    case 'event_category':
      return { key: String(req.eventCategory), label: String(req.eventCategory) };
    case 'achievement_type': {
      const outcome =
        req.odType === 'internal_department_work'
          ? 'Internal Work'
          : req.sportsResult ?? (req.completionStatus === 'verified' ? 'Verified' : odTypeReadable(req.odType));
      return { key: outcome, label: outcome };
    }
    case 'none':
    default:
      return { key: 'all', label: 'Report Data' };
  }
}

export function buildReportGroups(
  actor: UserProfile,
  allRequests: OdRequest[],
  config: ReportQueryConfig,
  template: ReportTemplate,
): { groups: ReportGroupBucket[]; matchedRequests: OdRequest[]; totalRows: number } {
  assertUserCanRunReportConfig(actor, config, template);
  const matched = filterAuthorizedOdRequests(actor, allRequests, config);

  const emptyValueText = template.showEmptyValues ? template.emptyValueText || '—' : '';

  if (config.dataset === 'class_department_stats') {
    const statRows = buildStatsRows(matched, config.grouping, config.dateFormat);
    return {
      groups: [{ key: 'stats', label: 'Class & Department Statistics', rows: statRows }],
      matchedRequests: matched,
      totalRows: statRows.length,
    };
  }

  // Group matched requests
  const groupMap = new Map<string, { label: string; requests: OdRequest[] }>();
  for (const req of matched) {
    const g = groupKeyForRequest(req, config.grouping);
    const existing = groupMap.get(g.key);
    if (existing) {
      existing.requests.push(req);
    } else {
      groupMap.set(g.key, { label: g.label, requests: [req] });
    }
  }

  const allFieldIds = config.columns.map((c) => c.fieldId);
  const extractOpts = {
    dateFormat: config.dateFormat,
    includeProofLinks:
      config.dataset === 'internal_department_work' ? false : config.includeProofLinks,
    emptyValueText,
  };

  let globalSerial = 1;
  const groups: ReportGroupBucket[] = Array.from(groupMap.entries()).map(([key, bucket]) => {
    const rows: ReportDataRow[] = bucket.requests.map((req, idx) => {
      const serial = config.sheetMode === 'per_group_sheets' ? idx + 1 : globalSerial++;
      const values = {} as Record<ReportFieldId, string | number>;
      for (const fieldId of allFieldIds) {
        values[fieldId] = extractFieldValueFromOd(req, fieldId, serial, extractOpts);
      }
      const { academicYear, semester } = deriveAcademicYearAndSemester(req.odStartDate || req.createdAt);
      return {
        rowId: req.id,
        studentId: req.studentId,
        academicYear,
        semester,
        values,
      };
    });

    rows.sort((a, b) => {
      const av = a.values[config.sortBy] ?? '';
      const bv = b.values[config.sortBy] ?? '';
      const cmp =
        typeof av === 'number' && typeof bv === 'number'
          ? av - bv
          : String(av).localeCompare(String(bv));
      return config.sortDirection === 'asc' ? cmp : -cmp;
    });

    if (config.includeSerialNumbers) {
      rows.forEach((row, idx) => {
        row.values.serialNumber = idx + 1;
      });
    }

    return {
      key,
      label: bucket.label,
      rows,
    };
  });

  if (groups.length === 0) {
    groups.push({ key: 'all', label: 'Report Data', rows: [] });
  }

  return {
    groups,
    matchedRequests: matched,
    totalRows: matched.length,
  };
}

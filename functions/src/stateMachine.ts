import { HttpsError } from 'firebase-functions/v2/https';
import type { OdRequestRecord, OdStatus, UserRecord } from './types';

export const ALLOWED_TRANSITIONS: Record<OdStatus, readonly OdStatus[]> = {
  draft: ['pending_faculty', 'pending_coordinator'],
  pending_coordinator: [
    'pending_faculty',
    'pending_hod',
    'partially_approved',
    'approved',
    'rejected_by_faculty',
    'rejected_by_hod',
  ],
  pending_faculty: [
    'partially_approved',
    'approved',
    'rejected_by_faculty',
    'rejected_by_hod',
    'pending_hod',
  ],
  pending_hod: ['partially_approved', 'approved', 'rejected_by_hod', 'rejected_by_faculty'],
  partially_approved: ['approved'],
  approved: [],
  rejected_by_faculty: [],
  rejected_by_hod: [],
};

export function assertServerTransitionAuthorized(
  request: OdRequestRecord,
  actor: UserRecord,
  nextStatus: OdStatus,
  comments?: string,
): void {
  if (!actor.isActive) {
    throw new HttpsError('permission-denied', 'Account is deactivated.');
  }

  // Full override authority for active department HOD across all statuses
  const isDepartmentHod =
    actor.role === 'hod' &&
    actor.departmentId === request.departmentId &&
    actor.uid !== request.studentId;

  if (isDepartmentHod) {
    const hodAllowedTargets: readonly OdStatus[] = [
      'pending_faculty',
      'partially_approved',
      'approved',
      'rejected_by_hod',
      'rejected_by_faculty',
    ];
    if (!hodAllowedTargets.includes(nextStatus)) {
      throw new HttpsError(
        'failed-precondition',
        `HOD override to ${nextStatus} is not permitted.`,
      );
    }
    if (
      (nextStatus === 'rejected_by_hod' || nextStatus === 'rejected_by_faculty') &&
      (!comments || comments.trim().length < 5)
    ) {
      throw new HttpsError('invalid-argument', 'A rejection reason of at least 5 characters is required.');
    }
    return;
  }

  if (!ALLOWED_TRANSITIONS[request.status].includes(nextStatus)) {
    throw new HttpsError(
      'failed-precondition',
      `Invalid transition from ${request.status} to ${nextStatus}.`,
    );
  }

  if (
    actor.uid === request.studentId &&
    nextStatus !== 'pending_faculty' &&
    nextStatus !== 'pending_coordinator'
  ) {
    throw new HttpsError('permission-denied', 'Students cannot approve or reject their own OD request.');
  }

  if (
    (nextStatus === 'rejected_by_faculty' || nextStatus === 'rejected_by_hod') &&
    (!comments || comments.trim().length < 5)
  ) {
    throw new HttpsError('invalid-argument', 'A rejection reason of at least 5 characters is required.');
  }

  if (request.status === 'partially_approved' && nextStatus === 'approved') {
    const canComplete =
      (actor.role === 'lab_assistant' || actor.role === 'faculty' || actor.role === 'hod') &&
      actor.departmentId === request.departmentId;
    if (!canComplete) {
      throw new HttpsError(
        'permission-denied',
        'Only an authorized Lab Assistant, Faculty member, or department HOD may confirm event completion.',
      );
    }
    return;
  }

  if (request.status === 'pending_coordinator') {
    const isCoordinator =
      (actor.role === 'faculty' || actor.role === 'hod') &&
      actor.departmentId === request.departmentId &&
      (!request.sportsCoordinatorId || actor.uid === request.sportsCoordinatorId);
    const isHod = actor.role === 'hod' && actor.departmentId === request.departmentId;
    if (!isCoordinator && !isHod) {
      throw new HttpsError(
        'permission-denied',
        'Only the assigned Sports Coordinator or department HOD may verify this Sports OD stage.',
      );
    }
    return;
  }

  if (request.status === 'pending_faculty' || request.status === 'pending_hod') {
    const isInternal = request.odType === 'internal_department_work';
    const isSports = request.odType === 'sports';
    const advisorId = request.studentSnapshot.classAdvisorId;

    let isFaculty = false;
    if (actor.role === 'faculty' && actor.departmentId === request.departmentId) {
      if (isInternal) {
        isFaculty = Boolean(request.assignedFacultyId) && actor.uid === request.assignedFacultyId;
      } else if (isSports) {
        isFaculty =
          (Boolean(request.sportsCoordinatorId) && actor.uid === request.sportsCoordinatorId) ||
          !advisorId ||
          actor.uid === advisorId;
      } else {
        isFaculty = !advisorId || actor.uid === advisorId;
      }
    }

    const isHod = actor.role === 'hod' && actor.departmentId === request.departmentId;
    if (!isFaculty && !isHod) {
      throw new HttpsError(
        'permission-denied',
        isInternal
          ? 'Only the assigned faculty member or department HOD may review this Internal OD request.'
          : isSports
            ? 'Only the assigned Sports Coordinator, Class Advisor, or HOD may review this Sports OD request.'
            : 'Only an authorized department faculty member or HOD may review this request.',
      );
    }
  }
}

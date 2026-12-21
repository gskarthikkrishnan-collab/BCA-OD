import type { OdRequest, OdStatus, UserProfile } from '@/types/domain';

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
} as const;

export interface TransitionAuthorizationInput {
  request: Pick<
    OdRequest,
    | 'studentId'
    | 'departmentId'
    | 'status'
    | 'studentSnapshot'
    | 'odType'
    | 'assignedFacultyId'
    | 'sportsCoordinatorId'
  >;
  actor: Pick<UserProfile, 'uid' | 'role' | 'departmentId' | 'isActive' | 'canApprove'>;
  nextStatus: OdStatus;
  rejectionReason?: string;
}

export class ApprovalStateError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'ApprovalStateError';
    this.code = code;
  }
}

export function isValidStatusTransition(from: OdStatus, to: OdStatus): boolean {
  return ALLOWED_TRANSITIONS[from].includes(to);
}

export function assertTransitionAuthorized({
  request,
  actor,
  nextStatus,
  rejectionReason,
}: TransitionAuthorizationInput): void {
  if (!actor.isActive) {
    throw new ApprovalStateError(
      'ACCOUNT_INACTIVE',
      'Your account is inactive and cannot perform workflow actions.',
    );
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
      throw new ApprovalStateError(
        'INVALID_TRANSITION',
        `HOD override to "${nextStatus}" is not permitted.`,
      );
    }
    if (
      (nextStatus === 'rejected_by_hod' || nextStatus === 'rejected_by_faculty') &&
      (!rejectionReason || rejectionReason.trim().length < 5)
    ) {
      throw new ApprovalStateError(
        'REJECTION_REASON_REQUIRED',
        'A clear rejection reason (at least 5 characters) is required.',
      );
    }
    return;
  }

  if (!isValidStatusTransition(request.status, nextStatus)) {
    throw new ApprovalStateError(
      'INVALID_TRANSITION',
      `Transition from "${request.status}" to "${nextStatus}" is not permitted.`,
    );
  }

  // Submitting draft -> pending_faculty / pending_coordinator
  if (
    request.status === 'draft' &&
    (nextStatus === 'pending_faculty' || nextStatus === 'pending_coordinator')
  ) {
    if (actor.uid !== request.studentId) {
      throw new ApprovalStateError('FORBIDDEN_SUBMIT', 'Only the owning student can submit this draft.');
    }
    return;
  }

  // Explicitly forbid self-approval or self-rejection by the student
  if (actor.uid === request.studentId) {
    throw new ApprovalStateError(
      'SELF_APPROVAL_FORBIDDEN',
      'Students cannot approve or review their own On-Duty applications.',
    );
  }

  // Rejections always require an explicit reason
  if (
    (nextStatus === 'rejected_by_faculty' || nextStatus === 'rejected_by_hod') &&
    (!rejectionReason || rejectionReason.trim().length < 5)
  ) {
    throw new ApprovalStateError(
      'REJECTION_REASON_REQUIRED',
      'A clear rejection reason (at least 5 characters) is required.',
    );
  }

  // Event completion confirmation stage (partially_approved -> approved)
  if (request.status === 'partially_approved' && nextStatus === 'approved') {
    if (actor.role === 'faculty' && actor.canApprove === false) {
      throw new ApprovalStateError(
        'APPROVAL_ACCESS_REQUIRED',
        'Your account does not currently have OD approval permission. Contact your HOD to grant approval access.',
      );
    }
    const canComplete =
      (actor.role === 'lab_assistant' || actor.role === 'faculty' || actor.role === 'hod') &&
      actor.departmentId === request.departmentId;
    if (!canComplete) {
      throw new ApprovalStateError(
        'FORBIDDEN_COMPLETION',
        'Only an authorized Lab Assistant, Faculty member, or HOD may confirm event completion.',
      );
    }
    return;
  }

  // Coordinator verification stage (when multi-stage Sports workflow is configured)
  if (request.status === 'pending_coordinator') {
    if (actor.role === 'faculty' && actor.canApprove === false) {
      throw new ApprovalStateError(
        'APPROVAL_ACCESS_REQUIRED',
        'Your account does not currently have OD approval permission. Contact your HOD to grant approval access.',
      );
    }
    const isCoordinator =
      (actor.role === 'faculty' || actor.role === 'hod') &&
      actor.departmentId === request.departmentId &&
      (!request.sportsCoordinatorId || actor.uid === request.sportsCoordinatorId);
    const isDeptHod = actor.role === 'hod' && actor.departmentId === request.departmentId;

    if (!isCoordinator && !isDeptHod) {
      throw new ApprovalStateError(
        'FORBIDDEN_REVIEW',
        'Only the assigned Sports Coordinator or HOD may verify this Sports OD stage.',
      );
    }
    return;
  }

  // Standard single-approval review:
  // - Internal Department Work: assignedFacultyId OR HOD
  // - Sports OD: assigned sportsCoordinatorId OR assigned classAdvisorId OR HOD
  // - Event Participation OD: assigned classAdvisorId OR HOD
  if (request.status === 'pending_faculty' || request.status === 'pending_hod') {
    const isInternal = request.odType === 'internal_department_work';
    const isSports = request.odType === 'sports';
    const advisorId = request.studentSnapshot.classAdvisorId;

    let isAuthorizedFaculty = false;
    if (actor.role === 'faculty' && actor.departmentId === request.departmentId) {
      if (actor.canApprove === false) {
        throw new ApprovalStateError(
          'APPROVAL_ACCESS_REQUIRED',
          'Your account does not currently have OD approval permission. Contact your HOD to grant approval access.',
        );
      }
      if (isInternal) {
        isAuthorizedFaculty = Boolean(request.assignedFacultyId) && actor.uid === request.assignedFacultyId;
      } else if (isSports) {
        isAuthorizedFaculty =
          (Boolean(request.sportsCoordinatorId) && actor.uid === request.sportsCoordinatorId) ||
          !advisorId ||
          actor.uid === advisorId;
      } else {
        isAuthorizedFaculty = !advisorId || actor.uid === advisorId;
      }
    }

    const isAuthorizedHod =
      actor.role === 'hod' && actor.departmentId === request.departmentId;

    if (!isAuthorizedFaculty && !isAuthorizedHod) {
      throw new ApprovalStateError(
        'FORBIDDEN_REVIEW',
        isInternal
          ? 'Only the assigned department Faculty member or HOD may review this Internal OD request.'
          : isSports
            ? 'Only the assigned Sports Coordinator, Class Advisor, or HOD may review this Sports OD request.'
            : 'Only an authorized department Faculty member or HOD may review this request.',
      );
    }
  }
}

export interface StatusMetadata {
  label: string;
  shortLabel: string;
  tone: 'approved' | 'pending' | 'rejected' | 'neutral';
  description: string;
}

export function getStatusMeta(status: OdStatus): StatusMetadata {
  switch (status) {
    case 'draft':
      return {
        label: 'Draft',
        shortLabel: 'Draft',
        tone: 'neutral',
        description: 'Saved locally or pending submission by student.',
      };
    case 'pending_coordinator':
      return {
        label: 'Coordinator Verification',
        shortLabel: 'Coordinator',
        tone: 'pending',
        description: 'Awaiting Sports Coordinator / PED verification.',
      };
    case 'pending_faculty':
    case 'pending_hod':
      return {
        label: 'Pending Approval',
        shortLabel: 'Pending',
        tone: 'pending',
        description: 'Awaiting initial approval from Faculty / Staff or HOD.',
      };
    case 'partially_approved':
      return {
        label: 'Partially Approved',
        shortLabel: 'Partial',
        tone: 'pending',
        description: 'Awaiting Event Completion Confirmation from Lab Assistant or Faculty.',
      };
    case 'approved':
      return {
        label: 'Fully Approved / Completed',
        shortLabel: 'Completed',
        tone: 'approved',
        description: 'Event completion confirmed. Official Digital OD pass is ready to download.',
      };
    case 'rejected_by_faculty':
      return {
        label: 'Rejected (Staff)',
        shortLabel: 'Rejected',
        tone: 'rejected',
        description: 'Declined during Faculty / Staff review.',
      };
    case 'rejected_by_hod':
      return {
        label: 'Rejected (HOD)',
        shortLabel: 'Rejected',
        tone: 'rejected',
        description: 'Declined during Head of Department review.',
      };
  }
}

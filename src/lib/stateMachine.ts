import type { OdRequest, OdStatus, UserProfile } from '@/types/domain';

export const ALLOWED_TRANSITIONS: Record<OdStatus, readonly OdStatus[]> = {
  draft: ['pending_faculty'],
  pending_faculty: ['pending_hod', 'rejected_by_faculty'],
  pending_hod: ['approved', 'rejected_by_hod'],
  approved: [],
  rejected_by_faculty: [],
  rejected_by_hod: [],
} as const;

export interface TransitionAuthorizationInput {
  request: Pick<OdRequest, 'studentId' | 'departmentId' | 'status' | 'studentSnapshot'>;
  actor: Pick<UserProfile, 'uid' | 'role' | 'departmentId' | 'isActive'>;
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
    throw new ApprovalStateError('ACCOUNT_INACTIVE', 'Your account is inactive and cannot perform workflow actions.');
  }

  if (!isValidStatusTransition(request.status, nextStatus)) {
    throw new ApprovalStateError(
      'INVALID_TRANSITION',
      `Transition from "${request.status}" to "${nextStatus}" is not permitted.`,
    );
  }

  // Submitting draft -> pending_faculty
  if (request.status === 'draft' && nextStatus === 'pending_faculty') {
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

  // Faculty review stage
  if (request.status === 'pending_faculty') {
    const assignedAdvisorId = request.studentSnapshot.classAdvisorId;
    const isAssignedFaculty =
      actor.role === 'faculty' &&
      (assignedAdvisorId ? actor.uid === assignedAdvisorId : actor.departmentId === request.departmentId);
    if (!isAssignedFaculty) {
      throw new ApprovalStateError(
        'FORBIDDEN_FACULTY_REVIEW',
        'Only the assigned class advisor may review this request at the faculty stage.',
      );
    }
    return;
  }

  // HOD review stage
  if (request.status === 'pending_hod') {
    const isDepartmentHod = actor.role === 'hod' && actor.departmentId === request.departmentId;
    if (!isDepartmentHod) {
      throw new ApprovalStateError(
        'FORBIDDEN_HOD_REVIEW',
        'Only the authorized Head of Department may grant final approval for this department.',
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
    case 'pending_faculty':
      return {
        label: 'Pending Faculty',
        shortLabel: 'Faculty',
        tone: 'pending',
        description: 'Awaiting Class Advisor verification and recommendation.',
      };
    case 'pending_hod':
      return {
        label: 'Pending HOD',
        shortLabel: 'HOD Review',
        tone: 'pending',
        description: 'Faculty recommended. Awaiting final HOD sign-off.',
      };
    case 'approved':
      return {
        label: 'Approved',
        shortLabel: 'Approved',
        tone: 'approved',
        description: 'Officially approved. Digital OD pass is ready to download.',
      };
    case 'rejected_by_faculty':
      return {
        label: 'Rejected (Faculty)',
        shortLabel: 'Rejected',
        tone: 'rejected',
        description: 'Declined at Class Advisor review.',
      };
    case 'rejected_by_hod':
      return {
        label: 'Rejected (HOD)',
        shortLabel: 'Rejected',
        tone: 'rejected',
        description: 'Declined at Head of Department review.',
      };
  }
}

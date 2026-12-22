import { describe, expect, it } from 'vitest';
import {
  ApprovalStateError,
  assertTransitionAuthorized,
  isValidStatusTransition,
} from '@/lib/stateMachine';
import { extractApprovalRefFromQr } from '@/services/firebase/odService';
import { TEST_REQUESTS, TEST_USERS } from './fixtures';

describe('Approval State Machine, Role Authorization & QR Parsing', () => {
  it('allows single-approval transition from pending_faculty or pending_hod to approved', () => {
    expect(isValidStatusTransition('draft', 'pending_faculty')).toBe(true);
    expect(isValidStatusTransition('pending_faculty', 'approved')).toBe(true);
    expect(isValidStatusTransition('pending_faculty', 'rejected_by_faculty')).toBe(true);
    expect(isValidStatusTransition('pending_faculty', 'rejected_by_hod')).toBe(true);
    expect(isValidStatusTransition('pending_hod', 'approved')).toBe(true);
    expect(isValidStatusTransition('pending_hod', 'rejected_by_hod')).toBe(true);

    expect(isValidStatusTransition('draft', 'approved')).toBe(false);
    expect(isValidStatusTransition('approved', 'pending_hod')).toBe(false);
    expect(isValidStatusTransition('rejected_by_faculty', 'approved')).toBe(false);
  });

  it('prevents a student from approving their own OD request', () => {
    expect(() =>
      assertTransitionAuthorized({
        request: TEST_REQUESTS.pendingFaculty,
        actor: TEST_USERS.student,
        nextStatus: 'approved',
      }),
    ).toThrowError(ApprovalStateError);

    try {
      assertTransitionAuthorized({
        request: TEST_REQUESTS.pendingFaculty,
        actor: TEST_USERS.student,
        nextStatus: 'approved',
      });
    } catch (err) {
      expect((err as ApprovalStateError).code).toBe('SELF_APPROVAL_FORBIDDEN');
    }
  });

  it('allows either assigned faculty OR department HOD to directly approve a pending request', () => {
    // Unassigned faculty in same dept cannot approve if a specific advisor is assigned
    expect(() =>
      assertTransitionAuthorized({
        request: TEST_REQUESTS.pendingFaculty,
        actor: TEST_USERS.otherFaculty,
        nextStatus: 'approved',
      }),
    ).toThrowError('Only an authorized department Faculty member or HOD');

    // Assigned faculty directly approves -> approved
    expect(() =>
      assertTransitionAuthorized({
        request: TEST_REQUESTS.pendingFaculty,
        actor: TEST_USERS.faculty,
        nextStatus: 'approved',
      }),
    ).not.toThrow();

    // Department HOD directly approves -> approved (even if faculty hasn't reviewed yet)
    expect(() =>
      assertTransitionAuthorized({
        request: TEST_REQUESTS.pendingFaculty,
        actor: TEST_USERS.hod,
        nextStatus: 'approved',
      }),
    ).not.toThrow();
  });

  it('blocks faculty without HOD-granted approval access from approving or completing ODs', () => {
    const restrictedFaculty = { ...TEST_USERS.faculty, canApprove: false };
    expect(() =>
      assertTransitionAuthorized({
        request: TEST_REQUESTS.pendingFaculty,
        actor: restrictedFaculty,
        nextStatus: 'approved',
      }),
    ).toThrowError('approval permission');

    expect(() =>
      assertTransitionAuthorized({
        request: { ...TEST_REQUESTS.pendingFaculty, status: 'partially_approved' },
        actor: restrictedFaculty,
        nextStatus: 'approved',
      }),
    ).toThrowError('approval permission');

    expect(() =>
      assertTransitionAuthorized({
        request: TEST_REQUESTS.pendingFaculty,
        actor: { ...TEST_USERS.faculty, canApprove: true },
        nextStatus: 'approved',
      }),
    ).not.toThrow();
  });

  it('blocks external-department HOD from approving BCA requests', () => {
    expect(() =>
      assertTransitionAuthorized({
        request: TEST_REQUESTS.pendingHod,
        actor: TEST_USERS.otherHod,
        nextStatus: 'approved',
      }),
    ).toThrowError('Only an authorized department Faculty member or HOD');

    expect(() =>
      assertTransitionAuthorized({
        request: TEST_REQUESTS.pendingHod,
        actor: TEST_USERS.hod,
        nextStatus: 'approved',
      }),
    ).not.toThrow();
  });

  it('requires a meaningful rejection reason when declining an application', () => {
    expect(() =>
      assertTransitionAuthorized({
        request: TEST_REQUESTS.pendingFaculty,
        actor: TEST_USERS.faculty,
        nextStatus: 'rejected_by_faculty',
        rejectionReason: 'no',
      }),
    ).toThrowError('rejection reason');
  });

  it('blocks inactive accounts from approving', () => {
    expect(() =>
      assertTransitionAuthorized({
        request: TEST_REQUESTS.pendingFaculty,
        actor: { ...TEST_USERS.faculty, isActive: false },
        nextStatus: 'pending_hod',
      }),
    ).toThrowError('inactive');
  });

  it('extracts approval reference cleanly from full QR URLs, paths, or codes', () => {
    expect(extractApprovalRefFromQr('https://digital-od.web.app/verify/OD-2026-BCA-4821A')).toBe(
      'OD-2026-BCA-4821A',
    );
    expect(extractApprovalRefFromQr('/verify/od-2026-bca-4821a')).toBe('OD-2026-BCA-4821A');
    expect(extractApprovalRefFromQr('https://example.com/verify?ref=OD-2026-BCA-9120X')).toBe(
      'OD-2026-BCA-9120X',
    );
    expect(extractApprovalRefFromQr('  od-2026-bca-4821a  ')).toBe('OD-2026-BCA-4821A');
  });

  it('allows only assigned faculty or department HOD to review Internal Department Work OD', () => {
    // Non-assigned faculty cannot approve another faculty member's assigned internal work
    expect(() =>
      assertTransitionAuthorized({
        request: TEST_REQUESTS.internalPending,
        actor: TEST_USERS.otherFaculty,
        nextStatus: 'approved',
      }),
    ).toThrowError('Only the assigned department Faculty member or HOD');

    // Assigned faculty confirms work and approves directly
    expect(() =>
      assertTransitionAuthorized({
        request: TEST_REQUESTS.internalPending,
        actor: TEST_USERS.faculty,
        nextStatus: 'approved',
      }),
    ).not.toThrow();

    // Department HOD can approve as department authority
    expect(() =>
      assertTransitionAuthorized({
        request: TEST_REQUESTS.internalPending,
        actor: TEST_USERS.hod,
        nextStatus: 'approved',
      }),
    ).not.toThrow();

    // Student cannot self-approve internal OD
    expect(() =>
      assertTransitionAuthorized({
        request: TEST_REQUESTS.internalPending,
        actor: TEST_USERS.student,
        nextStatus: 'approved',
      }),
    ).toThrowError(ApprovalStateError);
  });

  it('supports Sports Coordinator verification stage and authorized coordinator approval', () => {
    expect(isValidStatusTransition('pending_coordinator', 'pending_faculty')).toBe(true);
    expect(isValidStatusTransition('pending_coordinator', 'approved')).toBe(true);

    // Assigned Sports Coordinator can verify stage -> pending_faculty
    expect(() =>
      assertTransitionAuthorized({
        request: TEST_REQUESTS.sportsCoordinatorStage,
        actor: TEST_USERS.faculty,
        nextStatus: 'pending_faculty',
      }),
    ).not.toThrow();

    // Non-assigned faculty cannot verify coordinator stage when sportsCoordinatorId is set
    expect(() =>
      assertTransitionAuthorized({
        request: TEST_REQUESTS.sportsCoordinatorStage,
        actor: TEST_USERS.otherFaculty,
        nextStatus: 'pending_faculty',
      }),
    ).toThrowError('Only the assigned Sports Coordinator or HOD');

    // Department HOD can approve Sports practice/events directly
    expect(() =>
      assertTransitionAuthorized({
        request: TEST_REQUESTS.sportsInsidePractice,
        actor: TEST_USERS.hod,
        nextStatus: 'approved',
      }),
    ).not.toThrow();
  });

  it('supports partially_approved -> approved completion confirmation by Lab Assistant, Faculty, or HOD', () => {
    expect(isValidStatusTransition('pending_faculty', 'partially_approved')).toBe(true);
    expect(isValidStatusTransition('pending_hod', 'partially_approved')).toBe(true);
    expect(isValidStatusTransition('partially_approved', 'approved')).toBe(true);
    expect(isValidStatusTransition('partially_approved', 'draft')).toBe(false);

    const partialRequest = {
      ...TEST_REQUESTS.pendingFaculty,
      status: 'partially_approved' as const,
    };

    const labAssistant = {
      uid: 'lab_01',
      role: 'lab_assistant' as const,
      departmentId: partialRequest.departmentId,
      isActive: true,
    };

    expect(() =>
      assertTransitionAuthorized({
        request: partialRequest,
        actor: labAssistant,
        nextStatus: 'approved',
      }),
    ).not.toThrow();

    expect(() =>
      assertTransitionAuthorized({
        request: partialRequest,
        actor: TEST_USERS.faculty,
        nextStatus: 'approved',
      }),
    ).not.toThrow();

    expect(() =>
      assertTransitionAuthorized({
        request: partialRequest,
        actor: TEST_USERS.hod,
        nextStatus: 'approved',
      }),
    ).not.toThrow();

    // Student cannot confirm completion of their own OD
    expect(() =>
      assertTransitionAuthorized({
        request: partialRequest,
        actor: TEST_USERS.student,
        nextStatus: 'approved',
      }),
    ).toThrowError(ApprovalStateError);
  });

  it('grants department HOD full override authority across approved and rejected states', () => {
    const approvedRequest = {
      ...TEST_REQUESTS.pendingFaculty,
      status: 'approved' as const,
    };
    const rejectedByFacultyRequest = {
      ...TEST_REQUESTS.pendingFaculty,
      status: 'rejected_by_faculty' as const,
    };
    const rejectedByHodRequest = {
      ...TEST_REQUESTS.pendingHod,
      status: 'rejected_by_hod' as const,
    };

    // approved -> rejected_by_hod (requires reason >= 5 chars)
    expect(() =>
      assertTransitionAuthorized({
        request: approvedRequest,
        actor: TEST_USERS.hod,
        nextStatus: 'rejected_by_hod',
        rejectionReason: 'no',
      }),
    ).toThrowError(ApprovalStateError);

    expect(() =>
      assertTransitionAuthorized({
        request: approvedRequest,
        actor: TEST_USERS.hod,
        nextStatus: 'rejected_by_hod',
        rejectionReason: 'Revoked due to attendance discrepancy.',
      }),
    ).not.toThrow();

    // rejected_by_faculty -> approved
    expect(() =>
      assertTransitionAuthorized({
        request: rejectedByFacultyRequest,
        actor: TEST_USERS.hod,
        nextStatus: 'approved',
      }),
    ).not.toThrow();

    // rejected_by_hod -> approved
    expect(() =>
      assertTransitionAuthorized({
        request: rejectedByHodRequest,
        actor: TEST_USERS.hod,
        nextStatus: 'approved',
      }),
    ).not.toThrow();

    // approved -> pending_faculty
    expect(() =>
      assertTransitionAuthorized({
        request: approvedRequest,
        actor: TEST_USERS.hod,
        nextStatus: 'pending_faculty',
      }),
    ).not.toThrow();

    // approved -> partially_approved
    expect(() =>
      assertTransitionAuthorized({
        request: approvedRequest,
        actor: TEST_USERS.hod,
        nextStatus: 'partially_approved',
      }),
    ).not.toThrow();

    // Non-HOD roles remain blocked from overriding final states
    const labAssistant = {
      uid: 'lab_01',
      role: 'lab_assistant' as const,
      departmentId: approvedRequest.departmentId,
      isActive: true,
    };

    expect(() =>
      assertTransitionAuthorized({
        request: approvedRequest,
        actor: TEST_USERS.faculty,
        nextStatus: 'rejected_by_faculty',
        rejectionReason: 'Attempted override by faculty',
      }),
    ).toThrowError(ApprovalStateError);

    expect(() =>
      assertTransitionAuthorized({
        request: rejectedByFacultyRequest,
        actor: TEST_USERS.faculty,
        nextStatus: 'approved',
      }),
    ).toThrowError(ApprovalStateError);

    expect(() =>
      assertTransitionAuthorized({
        request: approvedRequest,
        actor: labAssistant,
        nextStatus: 'pending_faculty',
      }),
    ).toThrowError(ApprovalStateError);

    expect(() =>
      assertTransitionAuthorized({
        request: approvedRequest,
        actor: TEST_USERS.student,
        nextStatus: 'pending_faculty',
      }),
    ).toThrowError(ApprovalStateError);

    // External-department HOD cannot override BCA requests
    expect(() =>
      assertTransitionAuthorized({
        request: rejectedByFacultyRequest,
        actor: TEST_USERS.otherHod,
        nextStatus: 'approved',
      }),
    ).toThrowError(ApprovalStateError);
  });
});

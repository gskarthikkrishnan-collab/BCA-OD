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
});

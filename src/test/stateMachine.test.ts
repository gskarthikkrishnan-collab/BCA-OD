import { describe, expect, it } from 'vitest';
import {
  ApprovalStateError,
  assertTransitionAuthorized,
  isValidStatusTransition,
} from '@/lib/stateMachine';
import { extractApprovalRefFromQr } from '@/services/firebase/odService';
import { TEST_REQUESTS, TEST_USERS } from './fixtures';

describe('Approval State Machine, Role Authorization & QR Parsing', () => {
  it('allows valid state machine transitions only', () => {
    expect(isValidStatusTransition('draft', 'pending_faculty')).toBe(true);
    expect(isValidStatusTransition('pending_faculty', 'pending_hod')).toBe(true);
    expect(isValidStatusTransition('pending_faculty', 'rejected_by_faculty')).toBe(true);
    expect(isValidStatusTransition('pending_hod', 'approved')).toBe(true);
    expect(isValidStatusTransition('pending_hod', 'rejected_by_hod')).toBe(true);

    expect(isValidStatusTransition('draft', 'approved')).toBe(false);
    expect(isValidStatusTransition('pending_faculty', 'approved')).toBe(false);
    expect(isValidStatusTransition('approved', 'pending_hod')).toBe(false);
    expect(isValidStatusTransition('rejected_by_faculty', 'pending_hod')).toBe(false);
  });

  it('prevents a student from approving their own OD request', () => {
    expect(() =>
      assertTransitionAuthorized({
        request: TEST_REQUESTS.pendingFaculty,
        actor: TEST_USERS.student,
        nextStatus: 'pending_hod',
      }),
    ).toThrowError(ApprovalStateError);

    try {
      assertTransitionAuthorized({
        request: TEST_REQUESTS.pendingFaculty,
        actor: TEST_USERS.student,
        nextStatus: 'pending_hod',
      });
    } catch (err) {
      expect((err as ApprovalStateError).code).toBe('SELF_APPROVAL_FORBIDDEN');
    }
  });

  it('restricts faculty approval to the assigned class advisor', () => {
    expect(() =>
      assertTransitionAuthorized({
        request: TEST_REQUESTS.pendingFaculty,
        actor: TEST_USERS.otherFaculty,
        nextStatus: 'pending_hod',
      }),
    ).toThrowError('Only the assigned class advisor');

    expect(() =>
      assertTransitionAuthorized({
        request: TEST_REQUESTS.pendingFaculty,
        actor: TEST_USERS.faculty,
        nextStatus: 'pending_hod',
      }),
    ).not.toThrow();
  });

  it('restricts HOD approval to the matching department HOD', () => {
    expect(() =>
      assertTransitionAuthorized({
        request: TEST_REQUESTS.pendingHod,
        actor: TEST_USERS.otherHod,
        nextStatus: 'approved',
      }),
    ).toThrowError('Only the authorized Head of Department');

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
});

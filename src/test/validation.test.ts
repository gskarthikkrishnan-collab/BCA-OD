import { describe, expect, it } from 'vitest';
import {
  INTERNAL_WORK_TYPES,
  SPORTS_ACTIVITY_TYPES,
  completeProfileSchema,
  getOdType,
  internalStepOneWorkSchema,
  internalStepTwoScheduleSchema,
  isInternalDepartmentWork,
  isSportsOd,
  resolveSportsProofPolicy,
  sportsStepThreeAuthoritySchema,
  sportsStepTwoParticipationSchema,
  stepOneEventSchema,
  stepTwoOdSchema,
  validateUploadFile,
} from '@/lib/validation';
import { TEST_REQUESTS } from './fixtures';
import { extractApprovalRefFromQr } from '@/services/firebase/odService';

describe('Form & Upload Validation', () => {
  it('restricts BCA onboarding profile to dept_bca and years 1, 2, 3', () => {
    expect(
      completeProfileSchema.safeParse({
        name: 'Aarav Sharma',
        departmentId: 'dept_bca',
        registerNumber: '24BCA041',
        year: 2,
        section: 'A',
      }).success,
    ).toBe(true);

    expect(
      completeProfileSchema.safeParse({
        name: 'Aarav Sharma',
        departmentId: 'dept_bca',
        registerNumber: '24BCA041',
        year: 4,
      }).success,
    ).toBe(false);

    expect(
      completeProfileSchema.safeParse({
        name: 'Aarav Sharma',
        departmentId: 'dept_cse',
        registerNumber: '24CS041',
        year: 1,
      }).success,
    ).toBe(false);
  });
  it('rejects event end dates earlier than start dates', () => {
    const res = stepOneEventSchema.safeParse({
      eventName: 'AI Summit',
      eventCategory: 'Conference',
      organizer: 'IISc',
      venue: 'Bengaluru',
      eventStartDate: '2026-12-20',
      eventEndDate: '2026-12-18',
      startTime: '09:00',
      endTime: '17:00',
      description: 'Annual student machine learning symposium.',
    });
    expect(res.success).toBe(false);
  });

  it('rejects OD end date earlier than OD start date', () => {
    const res = stepTwoOdSchema.safeParse({
      reason: 'Attending official conference presentation.',
      odStartDate: '2026-12-22',
      odEndDate: '2026-12-20',
      durationType: 'full_day',
    });
    expect(res.success).toBe(false);
  });

  it('validates allowed file MIME types and size limits', () => {
    const validPdf = new File(['%PDF-1.4'], 'invite.pdf', { type: 'application/pdf' });
    expect(validateUploadFile(validPdf, 5)).toBeNull();

    const invalidExe = new File(['binary'], 'malware.exe', { type: 'application/x-msdownload' });
    expect(validateUploadFile(invalidExe, 5)).toContain('unsupported');

    const oversized = new File([new Uint8Array(6 * 1024 * 1024)], 'huge.png', {
      type: 'image/png',
    });
    expect(validateUploadFile(oversized, 5)).toContain('exceeds the 5 MB limit');
  });

  it('validates all 8 Internal Department Work types and required fields without attachments', () => {
    expect(INTERNAL_WORK_TYPES).toHaveLength(8);
    expect(INTERNAL_WORK_TYPES).toContain('Event Coordination');
    expect(INTERNAL_WORK_TYPES).toContain('Technical Work');
    expect(INTERNAL_WORK_TYPES).toContain('Lab Work');
    expect(INTERNAL_WORK_TYPES).toContain('Other Department Work');

    const step1Valid = internalStepOneWorkSchema.safeParse({
      internalWorkType: 'Lab Work',
      workTitle: 'Networking Lab Switch Configuration',
      workLocation: 'BCA Lab 1',
      workDescription: 'Configuring practical lab workstations before university exam.',
    });
    expect(step1Valid.success).toBe(true);

    const step1MissingLocation = internalStepOneWorkSchema.safeParse({
      internalWorkType: 'Lab Work',
      workTitle: 'Lab setup',
      workLocation: '',
      workDescription: 'Configuring practical lab workstations.',
    });
    expect(step1MissingLocation.success).toBe(false);

    const step2Valid = internalStepTwoScheduleSchema.safeParse({
      assignedFacultyId: 'faculty_meera',
      odStartDate: '2026-12-20',
      odEndDate: '2026-12-20',
      startTime: '09:00',
      endTime: '17:00',
      durationType: 'full_day',
    });
    expect(step2Valid.success).toBe(true);

    const step2MissingFaculty = internalStepTwoScheduleSchema.safeParse({
      assignedFacultyId: '',
      odStartDate: '2026-12-20',
      odEndDate: '2026-12-20',
      startTime: '09:00',
      endTime: '17:00',
      durationType: 'full_day',
    });
    expect(step2MissingFaculty.success).toBe(false);
  });

  it('preserves compatibility with legacy OD requests without odType', () => {
    expect(getOdType(TEST_REQUESTS.approved)).toBe('event_participation');
    expect(isInternalDepartmentWork(TEST_REQUESTS.approved)).toBe(false);
    expect(getOdType(TEST_REQUESTS.internalPending)).toBe('internal_department_work');
    expect(isInternalDepartmentWork(TEST_REQUESTS.internalPending)).toBe(true);
    expect(getOdType(TEST_REQUESTS.sportsInsidePractice)).toBe('sports');
    expect(isSportsOd(TEST_REQUESTS.sportsInsidePractice)).toBe(true);
  });

  it('enforces location-based Sports OD proof rules and conditional team/certificate checks', () => {
    expect(SPORTS_ACTIVITY_TYPES).toHaveLength(8);
    expect(SPORTS_ACTIVITY_TYPES).toContain('Sports Practice');
    expect(SPORTS_ACTIVITY_TYPES).toContain('Inter-College Tournament');

    // Inside Practice -> zero proof, zero completion verification
    const practicePolicy = resolveSportsProofPolicy('inside_practice');
    expect(practicePolicy.proofRequired).toBe(false);
    expect(practicePolicy.completionVerificationRequired).toBe(false);
    expect(practicePolicy.defaultCompletionStatus).toBe('not_required');
    expect(practicePolicy.showCertificateQuestion).toBe(false);

    // Outside Tournament -> mandatory post-event verification & certificate prompt
    const tournamentPolicy = resolveSportsProofPolicy('outside_tournament');
    expect(tournamentPolicy.proofRequired).toBe(true);
    expect(tournamentPolicy.completionVerificationRequired).toBe(true);
    expect(tournamentPolicy.defaultCompletionStatus).toBe('pending');
    expect(tournamentPolicy.showCertificateQuestion).toBe(true);

    // Team participation requires teamName and teamCaptain
    expect(
      sportsStepTwoParticipationSchema.safeParse({
        participationType: 'team',
        teamName: '',
        teamCaptain: '',
        representationLevel: 'Inter-College',
        eventStartDate: '2026-12-26',
        eventEndDate: '2026-12-26',
        startTime: '09:00',
        endTime: '17:00',
        odStartDate: '2026-12-26',
        odEndDate: '2026-12-26',
        durationType: 'full_day',
        reason: 'Inter-college tournament squad match.',
      }).success,
    ).toBe(false);

    // Outside Tournament requires certificateAvailability selection
    expect(
      sportsStepThreeAuthoritySchema.safeParse({
        sportsLocationType: 'outside_tournament',
        sportsCoordinatorId: 'faculty_meera',
        certificateAvailability: undefined,
      }).success,
    ).toBe(false);

    expect(
      sportsStepThreeAuthoritySchema.safeParse({
        sportsLocationType: 'inside_practice',
        sportsCoordinatorId: 'faculty_meera',
      }).success,
    ).toBe(true);
  });

  it('extracts approval reference codes cleanly from verification URLs, JSON, and raw text', () => {
    expect(extractApprovalRefFromQr('https://bca-od.netlify.app/verify/OD-2026-BCA-4821A')).toBe(
      'OD-2026-BCA-4821A',
    );
    expect(extractApprovalRefFromQr('https://bca-od.netlify.app/scan?ref=od-2026-bca-1234z')).toBe(
      'OD-2026-BCA-1234Z',
    );
    expect(extractApprovalRefFromQr('{"approvalRef":"od-2026-bca-9999k"}')).toBe(
      'OD-2026-BCA-9999K',
    );
    expect(extractApprovalRefFromQr('  od-2026-bca-0001a  ')).toBe('OD-2026-BCA-0001A');
  });
});

import { describe, expect, it } from 'vitest';
import {
  completeProfileSchema,
  stepOneEventSchema,
  stepTwoOdSchema,
  validateUploadFile,
} from '@/lib/validation';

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
});

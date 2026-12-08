import { describe, expect, it, vi, afterEach } from 'vitest';
import { sanitizeFirestoreData } from '@/lib/utils';

function assertNoUndefinedDeep(obj: unknown, path = 'root'): void {
  if (obj === undefined) {
    throw new Error(`Found undefined at ${path}`);
  }
  if (Array.isArray(obj)) {
    obj.forEach((item, idx) => assertNoUndefinedDeep(item, `${path}[${idx}]`));
    return;
  }
  if (obj !== null && typeof obj === 'object') {
    for (const [key, val] of Object.entries(obj)) {
      if (val === undefined) {
        throw new Error(`Found undefined property at ${path}.${key}`);
      }
      assertNoUndefinedDeep(val, `${path}.${key}`);
    }
  }
}

describe('Firestore Payload Sanitizer & Batch/Transaction Safety', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.resetModules();
  });

  it('deeply removes nested undefined properties inside objects and attachment arrays', () => {
    const raw = {
      id: 'od_1',
      remarks: undefined,
      submittedAt: '2026-12-08T00:00:00.000Z',
      studentSnapshot: {
        uid: 'stu_1',
        name: 'Aarav Sharma',
        classAdvisorId: '',
        classAdvisorName: undefined,
      },
      attachments: [
        {
          id: 'att_1',
          name: 'invite.pdf',
          mimeType: 'application/pdf',
          previewDataUrl: undefined,
          downloadUrl: 'https://res.cloudinary.com/demo/invite.pdf',
        },
      ],
    };

    const cleaned = sanitizeFirestoreData(raw);
    assertNoUndefinedDeep(cleaned);
    expect('remarks' in cleaned).toBe(false);
    expect('classAdvisorName' in cleaned.studentSnapshot).toBe(false);
    expect('previewDataUrl' in cleaned.attachments[0]!).toBe(false);
  });

  it('uses atomic writeBatch with zero undefined fields when submitting a new OD', async () => {
    const batchPayloads: unknown[] = [];
    const commitMock = vi.fn().mockResolvedValue(undefined);

    vi.doMock('@/services/firebase/config', () => ({
      isFirebaseConfigured: true,
      getFirebaseClients: () => ({
        db: { __mockDb: true },
      }),
    }));

    vi.doMock('@/services/firebase/authService', () => ({
      ensureDepartmentsInitialized: vi.fn(),
      fetchFacultyDirectory: vi.fn().mockResolvedValue([]),
    }));

    vi.doMock('firebase/firestore', () => ({
      collection: (_db: unknown, name: string) => ({ __col: name }),
      doc: (parent: { __col?: string }, id?: string) => ({
        id: id ?? `auto_${parent.__col ?? 'doc'}_id`,
        __parent: parent,
      }),
      getDoc: vi.fn().mockResolvedValue({ exists: () => false }),
      getDocs: vi.fn(),
      limit: vi.fn(),
      query: vi.fn(),
      updateDoc: vi.fn(),
      where: vi.fn(),
      runTransaction: vi.fn(),
      writeBatch: () => ({
        set: (_ref: unknown, data: unknown) => {
          batchPayloads.push(data);
        },
        commit: commitMock,
      }),
    }));

    const { firebaseSubmitOdRequest } = await import('@/services/firebase/odService');

    const result = await firebaseSubmitOdRequest(
      {
        uid: 'stu_bca_1',
        name: 'Aarav Sharma',
        email: 'aarav@alphagroup.edu',
        registerNumber: '24BCA041',
        role: 'student',
        departmentId: 'dept_bca',
        departmentCode: 'BCA',
        departmentName: 'Bachelor of Computer Applications',
        year: 2,
        section: 'A',
        classAdvisorId: '',
        isActive: true,
        createdAt: '2026-12-01T00:00:00.000Z',
        updatedAt: '2026-12-01T00:00:00.000Z',
      },
      {
        eventName: 'Hackathon 2026',
        eventCategory: 'Hackathon',
        organizer: 'IIT Madras',
        venue: 'Chennai',
        eventStartDate: '2026-12-20',
        eventEndDate: '2026-12-21',
        startTime: '09:00',
        endTime: '17:00',
        description: 'National coding event for BCA students.',
        reason: 'Representing BCA department.',
        odStartDate: '2026-12-20',
        odEndDate: '2026-12-21',
        durationType: 'multi_day',
        remarks: undefined,
        attachments: [
          {
            id: 'att_pdf',
            name: 'invite.pdf',
            type: 'invitation',
            mimeType: 'application/pdf',
            sizeBytes: 1200,
            storagePath: 'digital-od/stu/invite.pdf',
            downloadUrl: 'https://res.cloudinary.com/demo/invite.pdf',
            previewDataUrl: undefined,
            uploadedAt: '2026-12-08T00:00:00.000Z',
          },
        ],
      },
    );

    expect(commitMock).toHaveBeenCalledTimes(1);
    expect(batchPayloads.length).toBeGreaterThanOrEqual(2);
    batchPayloads.forEach((payload, i) => assertNoUndefinedDeep(payload, `batch[${i}]`));
    expect('classAdvisorName' in result.studentSnapshot).toBe(false);
  });
});

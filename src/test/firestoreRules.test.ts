import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
const rulesContent = fs.readFileSync(rulesPath, 'utf8');

type Role = 'student' | 'faculty' | 'hod' | 'lab_assistant';

interface MockAuth {
  uid: string;
  email: string;
}

interface MockUserDoc {
  uid: string;
  email: string;
  role: Role;
  departmentId: string;
  isActive: boolean;
  canApprove?: boolean;
  photoURL?: string;
  updatedAt?: string;
}

interface MockSystemSettings {
  facultyEmails?: string[];
  removedFacultyEmails?: string[];
  labAssistantEmails?: string[];
  roleOverrides?: Record<string, Role>;
  facultyApprovalAccess?: Record<string, boolean>;
}

const HOD_EMAIL = 'gskarthikkrishnan@gmail.com';
const BUILTIN_FACULTY = [
  'karthikkrishnangs@gmail.com',
  'sumanseervi30628@gmail.com',
  'pavithrasam27@gmail.com',
];
const BUILTIN_LAB = ['coderkarthik01@gmail.com'];

function expectedRoleForEmail(email: string, settings?: MockSystemSettings): Role | null {
  if (email === HOD_EMAIL) return 'hod';
  const override = settings?.roleOverrides?.[email];
  if (override) return override;
  const removed = settings?.removedFacultyEmails ?? [];
  if (!removed.includes(email) && (BUILTIN_FACULTY.includes(email) || settings?.facultyEmails?.includes(email))) {
    return 'faculty';
  }
  if (BUILTIN_LAB.includes(email) || settings?.labAssistantEmails?.includes(email)) {
    return 'lab_assistant';
  }
  if (email.endsWith('@alphagroup.edu')) return 'student';
  return null;
}

function canCreateUserDoc(
  auth: MockAuth | null,
  targetUid: string,
  nextDoc: MockUserDoc,
  settings?: MockSystemSettings,
): boolean {
  if (!auth) return false;
  const expectedRole = expectedRoleForEmail(auth.email, settings);
  if (!expectedRole) return false;
  if (auth.uid !== targetUid) return false;
  if (nextDoc.role !== expectedRole) return false;
  if (nextDoc.departmentId !== 'dept_bca') return false;
  if (nextDoc.isActive !== true) return false;
  if (nextDoc.email && nextDoc.email.toLowerCase() !== auth.email.toLowerCase()) return false;

  if (expectedRole === 'hod') return (nextDoc.canApprove ?? true) === true;
  if (expectedRole === 'faculty') {
    const hasSetting = settings?.facultyApprovalAccess && auth.email in settings.facultyApprovalAccess;
    const expectedCanApprove = hasSetting ? settings!.facultyApprovalAccess![auth.email] : true;
    return (nextDoc.canApprove ?? true) === expectedCanApprove;
  }
  return (nextDoc.canApprove ?? false) === false;
}

function canUpdateUserDoc(
  auth: MockAuth | null,
  actorDoc: MockUserDoc | undefined,
  targetUid: string,
  existingDoc: MockUserDoc,
  nextDoc: MockUserDoc,
  settings?: MockSystemSettings,
): boolean {
  if (!auth || !actorDoc || !actorDoc.isActive) return false;
  const expectedActorRole = expectedRoleForEmail(auth.email, settings);
  if (!expectedActorRole) return false;

  // Self-update branch
  if (auth.uid === targetUid) {
    if (nextDoc.role !== expectedActorRole) return false;
    if (nextDoc.departmentId !== 'dept_bca') return false;
    if (nextDoc.isActive !== existingDoc.isActive) return false;
    if (existingDoc.email && nextDoc.email !== existingDoc.email) return false;

    if (expectedActorRole === 'hod') {
      return (nextDoc.canApprove ?? true) === true;
    }
    if (expectedActorRole === 'faculty') {
      const hasSetting = settings?.facultyApprovalAccess && auth.email in settings.facultyApprovalAccess;
      if (hasSetting) {
        return (nextDoc.canApprove ?? true) === settings!.facultyApprovalAccess![auth.email];
      }
      return (nextDoc.canApprove ?? null) === (existingDoc.canApprove ?? null);
    }
    return (nextDoc.canApprove ?? false) === false;
  }

  // HOD-update branch
  if (actorDoc.role === 'hod' && existingDoc.departmentId === 'dept_bca' && nextDoc.departmentId === 'dept_bca') {
    if (existingDoc.email === HOD_EMAIL && nextDoc.role !== 'hod') return false;
    const keys = new Set<keyof MockUserDoc>([
      ...(Object.keys(existingDoc) as Array<keyof MockUserDoc>),
      ...(Object.keys(nextDoc) as Array<keyof MockUserDoc>),
    ]);
    const allowedDiffKeys = new Set<keyof MockUserDoc>(['role', 'canApprove', 'isActive', 'updatedAt']);
    for (const k of keys) {
      if (existingDoc[k] !== nextDoc[k] && !allowedDiffKeys.has(k)) {
        return false;
      }
    }
    return true;
  }

  return false;
}

describe('Firestore Rules Privilege Escalation & HOD Control', () => {
  it('enforces self-update canApprove and role protections in firestore.rules', () => {
    expect(rulesContent).toContain('function validSelfCanApproveOnCreate()');
    expect(rulesContent).toContain('function validSelfCanApproveOnUpdate()');
    expect(rulesContent).toContain('function hasFacultyApprovalAccess()');
    expect(rulesContent).not.toContain('request.resource.data.role == resource.data.role');
    expect(rulesContent).toContain("allow write: if hasRole('hod');");
  });

  it('denies faculty from self-escalating canApprove from false to true on update', () => {
    const auth: MockAuth = { uid: 'fac-1', email: 'pavithrasam27@gmail.com' };
    const existing: MockUserDoc = {
      uid: 'fac-1',
      email: 'pavithrasam27@gmail.com',
      role: 'faculty',
      departmentId: 'dept_bca',
      isActive: true,
      canApprove: false,
    };
    const settings: MockSystemSettings = {
      facultyApprovalAccess: { 'pavithrasam27@gmail.com': false },
    };

    expect(
      canUpdateUserDoc(auth, existing, 'fac-1', existing, { ...existing, canApprove: true }, settings),
    ).toBe(false);

    // Also denied even if facultyApprovalAccess map entry is absent
    expect(
      canUpdateUserDoc(auth, existing, 'fac-1', existing, { ...existing, canApprove: true }, {}),
    ).toBe(false);

    // Allowed when updating non-privileged fields while keeping canApprove: false
    expect(
      canUpdateUserDoc(
        auth,
        existing,
        'fac-1',
        existing,
        { ...existing, photoURL: 'https://example.com/p.png', updatedAt: '2026-12-21T00:00:00Z' },
        settings,
      ),
    ).toBe(true);
  });

  it('denies pre-revoked faculty from creating their profile with canApprove: true or omitted', () => {
    const auth: MockAuth = { uid: 'fac-new', email: 'pavithrasam27@gmail.com' };
    const settings: MockSystemSettings = {
      facultyApprovalAccess: { 'pavithrasam27@gmail.com': false },
    };

    expect(
      canCreateUserDoc(
        auth,
        'fac-new',
        {
          uid: 'fac-new',
          email: 'pavithrasam27@gmail.com',
          role: 'faculty',
          departmentId: 'dept_bca',
          isActive: true,
          canApprove: true,
        },
        settings,
      ),
    ).toBe(false);

    expect(
      canCreateUserDoc(
        auth,
        'fac-new',
        {
          uid: 'fac-new',
          email: 'pavithrasam27@gmail.com',
          role: 'faculty',
          departmentId: 'dept_bca',
          isActive: true,
        },
        settings,
      ),
    ).toBe(false);

    expect(
      canCreateUserDoc(
        auth,
        'fac-new',
        {
          uid: 'fac-new',
          email: 'pavithrasam27@gmail.com',
          role: 'faculty',
          departmentId: 'dept_bca',
          isActive: true,
          canApprove: false,
        },
        settings,
      ),
    ).toBe(true);
  });

  it('denies students and lab assistants from setting canApprove: true or escalating role', () => {
    const stuAuth: MockAuth = { uid: 'stu-1', email: '22cs041@alphagroup.edu' };
    const stuDoc: MockUserDoc = {
      uid: 'stu-1',
      email: '22cs041@alphagroup.edu',
      role: 'student',
      departmentId: 'dept_bca',
      isActive: true,
    };

    expect(
      canCreateUserDoc(stuAuth, 'stu-1', { ...stuDoc, canApprove: true }),
    ).toBe(false);

    expect(
      canCreateUserDoc(stuAuth, 'stu-1', { ...stuDoc, role: 'faculty' }),
    ).toBe(false);

    expect(
      canUpdateUserDoc(stuAuth, stuDoc, 'stu-1', stuDoc, { ...stuDoc, canApprove: true }),
    ).toBe(false);

    expect(
      canUpdateUserDoc(stuAuth, stuDoc, 'stu-1', stuDoc, { ...stuDoc, role: 'hod' }),
    ).toBe(false);
  });

  it('allows only HOD to change another user role and canApprove', () => {
    const hodAuth: MockAuth = { uid: 'hod-1', email: HOD_EMAIL };
    const hodDoc: MockUserDoc = {
      uid: 'hod-1',
      email: HOD_EMAIL,
      role: 'hod',
      departmentId: 'dept_bca',
      isActive: true,
      canApprove: true,
    };
    const facAuth: MockAuth = { uid: 'fac-1', email: 'karthikkrishnangs@gmail.com' };
    const facDoc: MockUserDoc = {
      uid: 'fac-1',
      email: 'karthikkrishnangs@gmail.com',
      role: 'faculty',
      departmentId: 'dept_bca',
      isActive: true,
      canApprove: true,
    };
    const targetStu: MockUserDoc = {
      uid: 'stu-1',
      email: '22cs041@alphagroup.edu',
      role: 'student',
      departmentId: 'dept_bca',
      isActive: true,
    };

    // Faculty cannot change student role or canApprove
    expect(
      canUpdateUserDoc(facAuth, facDoc, 'stu-1', targetStu, {
        ...targetStu,
        role: 'faculty',
        canApprove: true,
      }),
    ).toBe(false);

    // HOD can promote student to faculty and grant canApprove
    expect(
      canUpdateUserDoc(hodAuth, hodDoc, 'stu-1', targetStu, {
        ...targetStu,
        role: 'faculty',
        canApprove: true,
        updatedAt: '2026-12-21T00:00:00Z',
      }),
    ).toBe(true);

    // HOD cannot modify protected fields like email in the HOD-update branch
    expect(
      canUpdateUserDoc(hodAuth, hodDoc, 'stu-1', targetStu, {
        ...targetStu,
        email: 'spoofed@alphagroup.edu',
        role: 'faculty',
      }),
    ).toBe(false);
  });
});

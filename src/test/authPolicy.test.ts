import { describe, expect, it } from 'vitest';
import { resolveAuthorizedRole } from '@/lib/authPolicy';

describe('Google Email Domain & Staff Role Policy', () => {
  it('assigns HOD role to designated HOD email', () => {
    expect(resolveAuthorizedRole('gskarthikkrishnan@gmail.com')).toEqual({
      allowed: true,
      role: 'hod',
    });
    expect(resolveAuthorizedRole(' GSKARTHIKKRISHNAN@GMAIL.COM ')).toEqual({
      allowed: true,
      role: 'hod',
    });
  });

  it('assigns Faculty role to designated faculty email list', () => {
    expect(resolveAuthorizedRole('karthikkrishnangs@gmail.com')).toEqual({
      allowed: true,
      role: 'faculty',
    });
    expect(resolveAuthorizedRole('sumanseervi30628@gmail.com')).toEqual({
      allowed: true,
      role: 'faculty',
    });
    expect(resolveAuthorizedRole(' SUMANSEERVI30628@GMAIL.COM ')).toEqual({
      allowed: true,
      role: 'faculty',
    });
    expect(resolveAuthorizedRole('pavithrasam27@gmail.com')).toEqual({
      allowed: true,
      role: 'faculty',
    });
    expect(resolveAuthorizedRole(' PAVITHRASAM27@GMAIL.COM ')).toEqual({
      allowed: true,
      role: 'faculty',
    });
  });

  it('assigns Lab Assistant role to designated lab assistant email list', () => {
    expect(resolveAuthorizedRole('coderkarthik01@gmail.com')).toEqual({
      allowed: true,
      role: 'lab_assistant',
    });
    expect(resolveAuthorizedRole(' CODERKARTHIK01@GMAIL.COM ')).toEqual({
      allowed: true,
      role: 'lab_assistant',
    });
  });

  it('supports dynamic faculty and lab_assistant allowlists from admin settings', () => {
    expect(
      resolveAuthorizedRole('new.faculty@gmail.com', {
        facultyEmails: ['new.faculty@gmail.com'],
      }),
    ).toEqual({
      allowed: true,
      role: 'faculty',
    });

    expect(
      resolveAuthorizedRole('lab.assist@gmail.com', {
        labAssistantEmails: ['lab.assist@gmail.com'],
      }),
    ).toEqual({
      allowed: true,
      role: 'lab_assistant',
    });
  });

  it('supports removing core faculty emails and assigning role overrides from HOD settings', () => {
    expect(
      resolveAuthorizedRole('pavithrasam27@gmail.com', {
        removedFacultyEmails: ['pavithrasam27@gmail.com'],
      }).allowed,
    ).toBe(false);

    expect(
      resolveAuthorizedRole('22cs041@alphagroup.edu', {
        roleOverrides: { '22cs041@alphagroup.edu': 'faculty' },
      }),
    ).toEqual({
      allowed: true,
      role: 'faculty',
    });

    expect(
      resolveAuthorizedRole('pavithrasam27@gmail.com', {
        roleOverrides: { 'pavithrasam27@gmail.com': 'lab_assistant' },
      }),
    ).toEqual({
      allowed: true,
      role: 'lab_assistant',
    });
  });

  it('allows any @alphagroup.edu email as Student unless listed as staff', () => {
    expect(resolveAuthorizedRole('22cs041@alphagroup.edu')).toEqual({
      allowed: true,
      role: 'student',
    });
  });

  it('rejects non-@alphagroup.edu accounts outside the staff allowlist', () => {
    const res1 = resolveAuthorizedRole('someone@gmail.com');
    expect(res1.allowed).toBe(false);

    const res2 = resolveAuthorizedRole('student@alphagroup.edu.evil.com');
    expect(res2.allowed).toBe(false);

    const res3 = resolveAuthorizedRole('');
    expect(res3.allowed).toBe(false);
  });
});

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

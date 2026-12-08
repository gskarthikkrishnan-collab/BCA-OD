import type { UserRole } from '@/types/domain';

/**
 * Institutional student email domain allowed to sign in with Google.
 */
export const ALLOWED_STUDENT_DOMAIN = '@alphagroup.edu';

/**
 * Authorized Head of Department email.
 * Update this to the official @alphagroup.edu HOD email after temporary testing.
 */
export const HOD_EMAIL = 'gskarthikkrishnan@gmail.com';

/**
 * Authorized Faculty / Staff emails.
 * Add all faculty @alphagroup.edu emails to this list after temporary testing.
 */
export const FACULTY_EMAILS: readonly string[] = [
  'karthikkrishnangs@gmail.com',
];

export interface EmailAuthorizationResult {
  allowed: boolean;
  role?: UserRole;
  reason?: string;
}

export function resolveAuthorizedRole(rawEmail?: string | null): EmailAuthorizationResult {
  const email = rawEmail?.trim().toLowerCase() ?? '';
  if (!email) {
    return {
      allowed: false,
      reason: 'Google account did not return a verified email address.',
    };
  }

  if (email === HOD_EMAIL.toLowerCase()) {
    return { allowed: true, role: 'hod' };
  }

  if (FACULTY_EMAILS.some((entry) => entry.toLowerCase() === email)) {
    return { allowed: true, role: 'faculty' };
  }

  if (email.endsWith(ALLOWED_STUDENT_DOMAIN)) {
    return { allowed: true, role: 'student' };
  }

  return {
    allowed: false,
    reason: `Only ${ALLOWED_STUDENT_DOMAIN} Google accounts (and authorized staff accounts) can access Digital OD.`,
  };
}

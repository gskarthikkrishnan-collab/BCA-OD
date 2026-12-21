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
 * Additional faculty emails can also be managed dynamically from the HOD Dashboard.
 */
export const FACULTY_EMAILS: readonly string[] = [
  'karthikkrishnangs@gmail.com',
  'sumanseervi30628@gmail.com',
  'pavithrasam27@gmail.com',
];

/**
 * Authorized Lab Assistant emails.
 * Additional Lab Assistant emails can also be managed dynamically from the HOD Dashboard.
 */
export const LAB_ASSISTANT_EMAILS: readonly string[] = [
  'coderkarthik01@gmail.com',
];

export interface DynamicRoleAllowlist {
  facultyEmails?: readonly string[];
  removedFacultyEmails?: readonly string[];
  labAssistantEmails?: readonly string[];
  roleOverrides?: Record<string, UserRole>;
}

export interface EmailAuthorizationResult {
  allowed: boolean;
  role?: UserRole;
  reason?: string;
}

export function normalizeEmail(rawEmail?: string | null): string {
  return rawEmail?.trim().toLowerCase() ?? '';
}

export function resolveAuthorizedRole(
  rawEmail?: string | null,
  dynamicAllowlist?: DynamicRoleAllowlist,
): EmailAuthorizationResult {
  const email = normalizeEmail(rawEmail);
  if (!email) {
    return {
      allowed: false,
      reason: 'Google account did not return a verified email address.',
    };
  }

  if (email === HOD_EMAIL.toLowerCase()) {
    return { allowed: true, role: 'hod' };
  }

  const overrideRole = dynamicAllowlist?.roleOverrides?.[email];
  if (
    overrideRole === 'student' ||
    overrideRole === 'faculty' ||
    overrideRole === 'hod' ||
    overrideRole === 'lab_assistant'
  ) {
    return { allowed: true, role: overrideRole };
  }

  const removedFaculty = new Set(
    (dynamicAllowlist?.removedFacultyEmails ?? []).map((e) => normalizeEmail(e)).filter(Boolean),
  );
  const allFaculty = new Set(
    [
      ...FACULTY_EMAILS.map((e) => normalizeEmail(e)),
      ...(dynamicAllowlist?.facultyEmails ?? []).map((e) => normalizeEmail(e)),
    ].filter((e) => e && !removedFaculty.has(e)),
  );
  if (allFaculty.has(email)) {
    return { allowed: true, role: 'faculty' };
  }

  const allLabAssistants = new Set([
    ...LAB_ASSISTANT_EMAILS.map((e) => normalizeEmail(e)),
    ...(dynamicAllowlist?.labAssistantEmails ?? []).map((e) => normalizeEmail(e)),
  ]);
  if (allLabAssistants.has(email)) {
    return { allowed: true, role: 'lab_assistant' };
  }

  if (email.endsWith(ALLOWED_STUDENT_DOMAIN)) {
    return { allowed: true, role: 'student' };
  }

  return {
    allowed: false,
    reason: `Only ${ALLOWED_STUDENT_DOMAIN} Google accounts (and authorized staff accounts) can access Digital OD.`,
  };
}

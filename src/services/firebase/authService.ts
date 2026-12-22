import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type Unsubscribe,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  setDoc,
  where,
  type Unsubscribe as FirestoreUnsubscribe,
} from 'firebase/firestore';
import { getFirebaseClients } from './config';
import { BCA_DEPARTMENT, DEFAULT_DEPARTMENTS } from '@/lib/seedData';
import { resolveAuthorizedRole, normalizeEmail, type DynamicRoleAllowlist } from '@/lib/authPolicy';
import { sanitizeFirestoreData } from '@/lib/utils';
import type { CompleteProfileInput, Department, SystemSettings, UserProfile, UserRole } from '@/types/domain';

function requireClients() {
  const clients = getFirebaseClients();
  if (!clients) {
    throw new Error('Firebase credentials are missing. Configure .env before signing in.');
  }
  return clients;
}

export interface PendingGoogleOnboarding {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  role: UserRole;
}

export type GoogleSignInOutcome =
  | { status: 'authenticated'; profile: UserProfile }
  | { status: 'needs_profile'; pending: PendingGoogleOnboarding };

export async function ensureDepartmentsInitialized(): Promise<Department[]> {
  const { db } = requireClients();
  const bcaRef = doc(db, 'departments', BCA_DEPARTMENT.id);
  const bcaSnap = await getDoc(bcaRef);
  if (!bcaSnap.exists()) {
    try {
      await setDoc(bcaRef, BCA_DEPARTMENT);
    } catch {
      // Allow onboarding to continue with default BCA metadata if department seeding is restricted.
    }
    return DEFAULT_DEPARTMENTS;
  }
  return [{ ...(bcaSnap.data() as Omit<Department, 'id'>), id: bcaSnap.id }];
}

export async function fetchFacultyDirectory(departmentId?: string): Promise<UserProfile[]> {
  const clients = getFirebaseClients();
  if (!clients) return [];
  const q = departmentId
    ? query(
        collection(clients.db, 'users'),
        where('role', '==', 'faculty'),
        where('departmentId', '==', departmentId),
      )
    : query(collection(clients.db, 'users'), where('role', '==', 'faculty'));
  const snap = await getDocs(q);
  return snap.docs
    .map((d) => ({ ...(d.data() as Omit<UserProfile, 'uid'>), uid: d.id }))
    .filter((u) => u.isActive);
}

export async function fetchStaffDirectory(departmentId?: string): Promise<UserProfile[]> {
  const clients = getFirebaseClients();
  if (!clients) return [];
  const q = departmentId
    ? query(collection(clients.db, 'users'), where('departmentId', '==', departmentId))
    : query(collection(clients.db, 'users'));
  const snap = await getDocs(q);
  return snap.docs
    .map((d) => ({ ...(d.data() as Omit<UserProfile, 'uid'>), uid: d.id }))
    .filter((u) => u.isActive && (u.role === 'faculty' || u.role === 'hod'))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function subscribeStaffDirectory(
  departmentId: string | undefined,
  onData: (users: UserProfile[]) => void,
  onError?: (err: Error) => void,
): FirestoreUnsubscribe {
  const clients = getFirebaseClients();
  if (!clients) {
    onData([]);
    return () => {};
  }
  const q = departmentId
    ? query(collection(clients.db, 'users'), where('departmentId', '==', departmentId))
    : query(collection(clients.db, 'users'));

  return onSnapshot(
    q,
    (snap) => {
      const staff = snap.docs
        .map((d) => ({ ...(d.data() as Omit<UserProfile, 'uid'>), uid: d.id }))
        .filter((u) => u.isActive && (u.role === 'faculty' || u.role === 'hod'))
        .sort((a, b) => a.name.localeCompare(b.name));
      onData(staff);
    },
    (err) => {
      onError?.(err);
    },
  );
}

export interface DynamicRoleAllowlistWithMeta extends DynamicRoleAllowlist {
  facultyApprovalAccess?: Record<string, boolean>;
}

export async function fetchDynamicRoleAllowlist(): Promise<DynamicRoleAllowlistWithMeta> {
  const clients = getFirebaseClients();
  if (!clients) {
    return {
      facultyEmails: [],
      removedFacultyEmails: [],
      labAssistantEmails: [],
      roleOverrides: {},
      facultyApprovalAccess: {},
    };
  }
  try {
    const snap = await getDoc(doc(clients.db, 'systemSettings', 'global'));
    if (!snap.exists()) {
      return {
        facultyEmails: [],
        removedFacultyEmails: [],
        labAssistantEmails: [],
        roleOverrides: {},
        facultyApprovalAccess: {},
      };
    }
    const data = snap.data() as Partial<SystemSettings>;
    const rawOverrides = data.roleOverrides ?? {};
    const roleOverrides: Record<string, UserRole> = {};
    for (const [k, v] of Object.entries(rawOverrides)) {
      const email = normalizeEmail(k);
      if (email && (v === 'student' || v === 'faculty' || v === 'hod' || v === 'lab_assistant')) {
        roleOverrides[email] = v;
      }
    }
    const rawApproval = data.facultyApprovalAccess ?? {};
    const facultyApprovalAccess: Record<string, boolean> = {};
    for (const [k, v] of Object.entries(rawApproval)) {
      const email = normalizeEmail(k);
      if (email && typeof v === 'boolean') {
        facultyApprovalAccess[email] = v;
      }
    }
    return {
      facultyEmails: Array.isArray(data.facultyEmails)
        ? data.facultyEmails.map((e) => normalizeEmail(e)).filter(Boolean)
        : [],
      removedFacultyEmails: Array.isArray(data.removedFacultyEmails)
        ? data.removedFacultyEmails.map((e) => normalizeEmail(e)).filter(Boolean)
        : [],
      labAssistantEmails: Array.isArray(data.labAssistantEmails)
        ? data.labAssistantEmails.map((e) => normalizeEmail(e)).filter(Boolean)
        : [],
      roleOverrides,
      facultyApprovalAccess,
    };
  } catch {
    return {
      facultyEmails: [],
      removedFacultyEmails: [],
      labAssistantEmails: [],
      roleOverrides: {},
      facultyApprovalAccess: {},
    };
  }
}

export async function firebaseUpdateRoleAllowlist(input: {
  facultyEmails: string[];
  removedFacultyEmails?: string[];
  labAssistantEmails: string[];
  roleOverrides?: Record<string, UserRole>;
  facultyApprovalAccess?: Record<string, boolean>;
}): Promise<{
  facultyEmails: string[];
  removedFacultyEmails: string[];
  labAssistantEmails: string[];
}> {
  const { db } = requireClients();
  const cleanFaculty = Array.from(
    new Set(input.facultyEmails.map((e) => normalizeEmail(e)).filter(Boolean)),
  ).sort();
  const cleanRemovedFaculty = Array.from(
    new Set((input.removedFacultyEmails ?? []).map((e) => normalizeEmail(e)).filter(Boolean)),
  ).sort();
  const cleanLab = Array.from(
    new Set(input.labAssistantEmails.map((e) => normalizeEmail(e)).filter(Boolean)),
  ).sort();

  const payload: Record<string, unknown> = {
    facultyEmails: cleanFaculty,
    removedFacultyEmails: cleanRemovedFaculty,
    labAssistantEmails: cleanLab,
    updatedAt: new Date().toISOString(),
  };
  if (input.roleOverrides !== undefined) {
    payload.roleOverrides = input.roleOverrides;
  }
  if (input.facultyApprovalAccess !== undefined) {
    payload.facultyApprovalAccess = input.facultyApprovalAccess;
  }

  await setDoc(doc(db, 'systemSettings', 'global'), sanitizeFirestoreData(payload), { merge: true });

  return {
    facultyEmails: cleanFaculty,
    removedFacultyEmails: cleanRemovedFaculty,
    labAssistantEmails: cleanLab,
  };
}

export async function firebaseUpdateUserRoleAndPermissions(input: {
  uid?: string;
  email: string;
  role?: UserRole;
  canApprove?: boolean;
}): Promise<void> {
  const { db } = requireClients();
  const email = normalizeEmail(input.email);
  if (!email) throw new Error('A valid user email is required.');

  const current = await fetchDynamicRoleAllowlist();
  const nextRoleOverrides: Record<string, UserRole> = { ...(current.roleOverrides ?? {}) };
  const nextApprovalAccess: Record<string, boolean> = { ...(current.facultyApprovalAccess ?? {}) };

  if (input.role) {
    nextRoleOverrides[email] = input.role;
  }
  if (input.canApprove !== undefined) {
    nextApprovalAccess[email] = input.canApprove;
  }

  const now = new Date().toISOString();
  await setDoc(
    doc(db, 'systemSettings', 'global'),
    sanitizeFirestoreData({
      roleOverrides: nextRoleOverrides,
      facultyApprovalAccess: nextApprovalAccess,
      updatedAt: now,
    }),
    { merge: true },
  );

  if (input.uid) {
    const userPatch: Record<string, unknown> = { updatedAt: now };
    if (input.role) {
      userPatch.role = input.role;
    }
    if (input.canApprove !== undefined) {
      userPatch.canApprove = input.canApprove;
    }
    await setDoc(doc(db, 'users', input.uid), sanitizeFirestoreData(userPatch), { merge: true });
  }
}

export async function fetchAllDepartmentUsers(departmentId?: string): Promise<UserProfile[]> {
  const clients = getFirebaseClients();
  if (!clients) return [];
  const q = departmentId
    ? query(collection(clients.db, 'users'), where('departmentId', '==', departmentId))
    : query(collection(clients.db, 'users'));
  const snap = await getDocs(q);
  return snap.docs
    .map((d) => ({ ...(d.data() as Omit<UserProfile, 'uid'>), uid: d.id }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export async function fetchLabAssistantDirectory(departmentId?: string): Promise<UserProfile[]> {
  const clients = getFirebaseClients();
  if (!clients) return [];
  const q = departmentId
    ? query(
        collection(clients.db, 'users'),
        where('role', '==', 'lab_assistant'),
        where('departmentId', '==', departmentId),
      )
    : query(collection(clients.db, 'users'), where('role', '==', 'lab_assistant'));
  const snap = await getDocs(q);
  return snap.docs
    .map((d) => ({ ...(d.data() as Omit<UserProfile, 'uid'>), uid: d.id }))
    .filter((u) => u.isActive);
}

export async function firebaseSignInWithGoogle(): Promise<GoogleSignInOutcome> {
  const { auth } = requireClients();
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });

  const cred = await signInWithPopup(auth, provider);
  const allowlist = await fetchDynamicRoleAllowlist();
  const authCheck = resolveAuthorizedRole(cred.user.email, allowlist);

  if (!authCheck.allowed || !authCheck.role) {
    await signOut(auth);
    throw new Error(authCheck.reason ?? 'Unauthorized Google account.');
  }

  const existing = await fetchUserProfile(cred.user.uid);
  if (existing) {
    if (!existing.isActive) {
      await signOut(auth);
      throw new Error('This account has been deactivated.');
    }
    const email = normalizeEmail(cred.user.email);
    const configuredCanApprove = allowlist.facultyApprovalAccess?.[email];
    const effectiveCanApprove =
      authCheck.role === 'hod'
        ? true
        : authCheck.role === 'faculty'
          ? configuredCanApprove ?? existing.canApprove ?? true
          : existing.canApprove;

    // Keep role, approval permission, and BCA department aligned with authPolicy
    if (
      existing.role !== authCheck.role ||
      existing.departmentId !== BCA_DEPARTMENT.id ||
      (authCheck.role === 'faculty' && existing.canApprove !== effectiveCanApprove)
    ) {
      const { db } = requireClients();
      const updated: UserProfile = sanitizeFirestoreData({
        ...existing,
        role: authCheck.role,
        departmentId: BCA_DEPARTMENT.id,
        departmentCode: BCA_DEPARTMENT.code,
        departmentName: BCA_DEPARTMENT.name,
        ...(authCheck.role === 'faculty' || authCheck.role === 'hod'
          ? { canApprove: effectiveCanApprove }
          : {}),
        ...(authCheck.role === 'student'
          ? { year: Math.min(3, Math.max(1, Number(existing.year ?? 1))) }
          : {}),
        photoURL: cred.user.photoURL ?? existing.photoURL,
        updatedAt: new Date().toISOString(),
      });
      await setDoc(doc(db, 'users', cred.user.uid), updated, { merge: true });
      return { status: 'authenticated', profile: updated };
    }
    return { status: 'authenticated', profile: existing };
  }

  return {
    status: 'needs_profile',
    pending: {
      uid: cred.user.uid,
      email: cred.user.email!.trim().toLowerCase(),
      displayName: cred.user.displayName?.trim() || cred.user.email!.split('@')[0] || 'User',
      photoURL: cred.user.photoURL ?? undefined,
      role: authCheck.role,
    },
  };
}

export async function firebaseCompleteGoogleProfile(
  pending: PendingGoogleOnboarding,
  input: CompleteProfileInput,
): Promise<UserProfile> {
  const { auth, db } = requireClients();
  const currentUser = auth.currentUser;
  if (!currentUser || currentUser.uid !== pending.uid) {
    throw new Error('Google session expired. Please sign in again.');
  }

  const allowlist = await fetchDynamicRoleAllowlist();
  const authCheck = resolveAuthorizedRole(currentUser.email, allowlist);
  if (!authCheck.allowed || !authCheck.role) {
    await signOut(auth);
    throw new Error(authCheck.reason ?? 'Unauthorized Google account.');
  }

  const departments = await ensureDepartmentsInitialized();
  const dept = departments[0] ?? BCA_DEPARTMENT;

  const normalizedYear =
    authCheck.role === 'student'
      ? Math.min(3, Math.max(1, Number(input.year ?? 1)))
      : undefined;

  const verifiedEmail = normalizeEmail(currentUser.email) || pending.email;
  const now = new Date().toISOString();
  const profile: UserProfile = {
    uid: currentUser.uid,
    name: input.name.trim(),
    email: verifiedEmail,
    registerNumber: input.registerNumber.trim().toUpperCase(),
    role: authCheck.role,
    departmentId: BCA_DEPARTMENT.id,
    departmentCode: dept.code,
    departmentName: dept.name,
    year: normalizedYear,
    section:
      authCheck.role === 'student' || authCheck.role === 'faculty' || authCheck.role === 'lab_assistant'
        ? (input.section?.trim().toUpperCase() || 'A')
        : undefined,
    classAdvisorId: authCheck.role === 'student' ? input.classAdvisorId || undefined : undefined,
    canApprove:
      authCheck.role === 'hod'
        ? true
        : authCheck.role === 'faculty'
          ? allowlist.facultyApprovalAccess?.[verifiedEmail] ?? true
          : undefined,
    photoURL: pending.photoURL,
    isActive: true,
    createdAt: now,
    updatedAt: now,
  };

  try {
    await setDoc(doc(db, 'users', currentUser.uid), sanitizeFirestoreData(profile));
  } catch (err) {
    const code = (err as { code?: string } | null)?.code;
    if (code === 'permission-denied') {
      throw new Error(
        `Missing or insufficient permissions while saving your profile (${verifiedEmail}, role: ${authCheck.role}). ` +
          'Ensure the latest firestore.rules are published to Firebase and try signing in again.',
      );
    }
    throw err;
  }

  if (authCheck.role === 'hod' && dept && !dept.hodId) {
    await setDoc(doc(db, 'departments', dept.id), { hodId: currentUser.uid }, { merge: true });
  }

  return sanitizeFirestoreData(profile);
}

export async function firebaseSignOut(): Promise<void> {
  const clients = getFirebaseClients();
  if (!clients) return;
  await signOut(clients.auth);
}

export async function fetchUserProfile(uid: string): Promise<UserProfile | null> {
  const clients = getFirebaseClients();
  if (!clients) return null;
  const snap = await getDoc(doc(clients.db, 'users', uid));
  if (!snap.exists()) return null;
  return { ...(snap.data() as Omit<UserProfile, 'uid'>), uid: snap.id };
}

export function subscribeFirebaseAuth(callback: (user: User | null) => void): Unsubscribe {
  const clients = getFirebaseClients();
  if (!clients) return () => {};
  return onAuthStateChanged(clients.auth, callback);
}

import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  runTransaction,
  updateDoc,
  where,
} from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { getFirebaseClients, useCloudFunctions } from './config';
import { ensureDepartmentsInitialized, fetchFacultyDirectory } from './authService';
import { BCA_DEPARTMENT, DEFAULT_SYSTEM_SETTINGS } from '@/lib/seedData';
import { assertTransitionAuthorized } from '@/lib/stateMachine';
import { generateApprovalReference, maskStudentName } from '@/lib/utils';
import type {
  AppNotification,
  ApprovalHistoryEntry,
  Department,
  NewOdFormPayload,
  OdRequest,
  OdStatus,
  PublicVerificationResult,
  SystemSettings,
  UserProfile,
} from '@/types/domain';

function assertClients() {
  const clients = getFirebaseClients();
  if (!clients) {
    throw new Error('Firebase is not configured. Add credentials to .env.');
  }
  return clients;
}

function stripUndefined<T extends object>(obj: T): Record<string, unknown> {
  return Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined));
}

export async function firebaseListOdRequests(user: UserProfile): Promise<OdRequest[]> {
  const { db } = assertClients();
  const col = collection(db, 'odRequests');

  let q;
  if (user.role === 'student') {
    q = query(col, where('studentId', '==', user.uid));
  } else if (user.role === 'faculty') {
    // Query department requests so assigned advisees and unassigned dept requests are visible
    q = query(col, where('departmentId', '==', user.departmentId));
  } else {
    q = query(col, where('departmentId', '==', user.departmentId));
  }

  const snap = await getDocs(q);
  const items = snap.docs.map((d) => ({ ...(d.data() as Omit<OdRequest, 'id'>), id: d.id }));

  const filtered =
    user.role === 'faculty'
      ? items.filter(
          (r) =>
            !r.studentSnapshot.classAdvisorId ||
            r.studentSnapshot.classAdvisorId === user.uid,
        )
      : items;

  return filtered.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function firebaseGetOdRequest(id: string): Promise<OdRequest | null> {
  const { db } = assertClients();
  const snap = await getDoc(doc(db, 'odRequests', id));
  if (!snap.exists()) return null;
  return { ...(snap.data() as Omit<OdRequest, 'id'>), id: snap.id };
}

export async function firebaseGetApprovalHistory(requestId: string): Promise<ApprovalHistoryEntry[]> {
  const { db } = assertClients();
  const q = query(collection(db, 'approvalHistory'), where('requestId', '==', requestId));
  const snap = await getDocs(q);
  return snap.docs
    .map((d) => ({ ...(d.data() as Omit<ApprovalHistoryEntry, 'id'>), id: d.id }))
    .sort((a, b) => a.timestamp.localeCompare(b.timestamp));
}

export async function firebaseSubmitOdRequest(
  user: UserProfile,
  payload: NewOdFormPayload,
  draftIdToSubmit?: string,
): Promise<OdRequest> {
  const { db, functions } = assertClients();

  if (useCloudFunctions && !payload.saveAsDraft && !draftIdToSubmit) {
    const callable = httpsCallable<NewOdFormPayload, { request: OdRequest }>(
      functions,
      'submitOdRequest',
    );
    const result = await callable(payload);
    return result.data.request;
  }

  const now = new Date().toISOString();
  const nextStatus: OdStatus = payload.saveAsDraft ? 'draft' : 'pending_faculty';
  const reqRef = draftIdToSubmit
    ? doc(db, 'odRequests', draftIdToSubmit)
    : doc(collection(db, 'odRequests'));

  let advisorName = '';
  if (user.classAdvisorId) {
    const advSnap = await getDoc(doc(db, 'users', user.classAdvisorId));
    if (advSnap.exists()) {
      advisorName = (advSnap.data() as UserProfile).name;
    }
  }

  const requestRecord: OdRequest = {
    id: reqRef.id,
    studentId: user.uid,
    studentSnapshot: {
      uid: user.uid,
      name: user.name,
      registerNumber: user.registerNumber ?? 'UNASSIGNED',
      email: user.email,
      departmentId: BCA_DEPARTMENT.id,
      departmentCode: BCA_DEPARTMENT.code,
      departmentName: BCA_DEPARTMENT.name,
      year: user.year ?? 1,
      section: user.section ?? 'A',
      classAdvisorId: user.classAdvisorId ?? '',
      classAdvisorName: advisorName || undefined,
    },
    departmentId: BCA_DEPARTMENT.id,
    eventName: payload.eventName,
    eventCategory: payload.eventCategory,
    organizer: payload.organizer,
    venue: payload.venue,
    eventStartDate: payload.eventStartDate,
    eventEndDate: payload.eventEndDate,
    startTime: payload.startTime,
    endTime: payload.endTime,
    reason: payload.reason,
    odStartDate: payload.odStartDate,
    odEndDate: payload.odEndDate,
    durationType: payload.durationType,
    description: payload.description,
    remarks: payload.remarks,
    attachments: payload.attachments,
    attachmentPaths: payload.attachments.map((a) => a.storagePath),
    status: nextStatus,
    submittedAt: payload.saveAsDraft ? undefined : now,
    createdAt: now,
    updatedAt: now,
  };

  await runTransaction(db, async (tx) => {
    if (draftIdToSubmit) {
      const existingSnap = await tx.get(reqRef);
      if (existingSnap.exists()) {
        const existing = existingSnap.data() as OdRequest;
        assertTransitionAuthorized({
          request: existing,
          actor: user,
          nextStatus: 'pending_faculty',
        });
        tx.update(
          reqRef,
          stripUndefined({
            ...payload,
            attachmentPaths: payload.attachments.map((a) => a.storagePath),
            status: 'pending_faculty',
            submittedAt: now,
            updatedAt: now,
          }),
        );
      } else {
        tx.set(reqRef, stripUndefined(requestRecord));
      }
    } else {
      tx.set(reqRef, stripUndefined(requestRecord));
    }

    const histRef = doc(collection(db, 'approvalHistory'));
    tx.set(
      histRef,
      stripUndefined({
        requestId: reqRef.id,
        reviewerId: user.uid,
        reviewerName: user.name,
        reviewerRole: user.role,
        action: payload.saveAsDraft ? 'draft_saved' : 'submitted',
        previousStatus: payload.saveAsDraft ? null : 'draft',
        newStatus: nextStatus,
        timestamp: now,
      }),
    );

    if (!payload.saveAsDraft && user.classAdvisorId) {
      const notifRef = doc(collection(db, 'notifications'));
      tx.set(notifRef, {
        userId: user.classAdvisorId,
        requestId: reqRef.id,
        title: 'New OD Request Awaiting Review',
        message: `${user.name} (${requestRecord.studentSnapshot.registerNumber}) submitted ${payload.eventName}.`,
        type: 'warning',
        isRead: false,
        createdAt: now,
      });
    }
  });

  return requestRecord;
}

export async function firebaseReviewOdRequest(
  actor: UserProfile,
  input: {
    requestId: string;
    decision: 'approve' | 'reject';
    comments?: string;
  },
): Promise<OdRequest> {
  const { db, functions } = assertClients();

  if (useCloudFunctions) {
    const callable = httpsCallable<typeof input, { request: OdRequest }>(
      functions,
      'reviewOdRequest',
    );
    const result = await callable(input);
    return result.data.request;
  }

  const reqRef = doc(db, 'odRequests', input.requestId);
  const deptSnap = await getDoc(doc(db, 'departments', actor.departmentId));
  const dept = deptSnap.exists() ? (deptSnap.data() as Department) : null;
  const settings = await firebaseGetSystemSettings();
  const now = new Date().toISOString();

  const updated = await runTransaction(db, async (tx) => {
    const snap = await tx.get(reqRef);
    if (!snap.exists()) {
      throw new Error('OD request not found.');
    }
    const existing = { ...(snap.data() as Omit<OdRequest, 'id'>), id: snap.id };

    let nextStatus: OdStatus;
    if (existing.status === 'pending_faculty') {
      nextStatus = input.decision === 'approve' ? 'pending_hod' : 'rejected_by_faculty';
    } else if (existing.status === 'pending_hod') {
      nextStatus = input.decision === 'approve' ? 'approved' : 'rejected_by_hod';
    } else {
      throw new Error(`Request is in "${existing.status}" state and cannot be reviewed.`);
    }

    assertTransitionAuthorized({
      request: existing,
      actor,
      nextStatus,
      rejectionReason: input.decision === 'reject' ? input.comments : undefined,
    });

    const patch: Partial<OdRequest> = {
      status: nextStatus,
      updatedAt: now,
    };

    if (existing.status === 'pending_faculty') {
      patch.facultyApproverId = actor.uid;
      patch.facultyApproverName = actor.name;
      patch.facultyComments = input.comments?.trim() || undefined;
      patch.facultyReviewedAt = now;
      if (input.decision === 'reject') {
        patch.rejectionReason = input.comments?.trim();
      }
    } else {
      patch.hodApproverId = actor.uid;
      patch.hodApproverName = actor.name;
      patch.hodComments = input.comments?.trim() || undefined;
      patch.hodReviewedAt = now;
      if (input.decision === 'approve') {
        const refCode =
          existing.approvalRef ??
          generateApprovalReference(existing.studentSnapshot.departmentCode || dept?.code || 'BCA');
        patch.approvedAt = now;
        patch.approvalRef = refCode;
        patch.verificationToken = `ver_${Math.random().toString(36).slice(2, 10)}`;

        const verificationDoc: PublicVerificationResult = {
          valid: true,
          requestId: existing.id,
          approvalRef: refCode,
          status: 'approved',
          studentMaskedName: maskStudentName(existing.studentSnapshot.name),
          registerNumber: existing.studentSnapshot.registerNumber,
          departmentCode: existing.studentSnapshot.departmentCode,
          eventName: existing.eventName,
          organizer: existing.organizer,
          odStartDate: existing.odStartDate,
          odEndDate: existing.odEndDate,
          approvedAt: now,
          facultyApprovedBy: existing.facultyApproverName,
          hodApprovedBy: actor.name,
          institutionName: settings.institutionName,
        };
        tx.set(doc(db, 'publicVerifications', refCode), stripUndefined(verificationDoc));
      } else {
        patch.rejectionReason = input.comments?.trim();
      }
    }

    tx.update(reqRef, stripUndefined(patch));

    const histRef = doc(collection(db, 'approvalHistory'));
    tx.set(
      histRef,
      stripUndefined({
        requestId: existing.id,
        reviewerId: actor.uid,
        reviewerName: actor.name,
        reviewerRole: actor.role,
        action: input.decision === 'approve' ? 'approved' : 'rejected',
        previousStatus: existing.status,
        newStatus: nextStatus,
        comments: input.comments?.trim() || undefined,
        timestamp: now,
      }),
    );

    const studentNotifRef = doc(collection(db, 'notifications'));
    tx.set(studentNotifRef, {
      userId: existing.studentId,
      requestId: existing.id,
      title:
        nextStatus === 'approved'
          ? 'OD Approved · Ready to Download'
          : nextStatus === 'pending_hod'
            ? 'Recommended by Class Advisor'
            : `Request Declined (${actor.role === 'hod' ? 'HOD' : 'Faculty'})`,
      message:
        nextStatus === 'approved'
          ? `${actor.name} approved your OD for "${existing.eventName}" (${patch.approvalRef}).`
          : nextStatus === 'pending_hod'
            ? `${actor.name} forwarded "${existing.eventName}" to HOD review.`
            : `"${existing.eventName}" was declined: ${input.comments?.trim() ?? 'No reason provided.'}`,
      type:
        nextStatus === 'approved'
          ? 'success'
          : nextStatus === 'pending_hod'
            ? 'info'
            : 'error',
      isRead: false,
      createdAt: now,
    });

    if (nextStatus === 'pending_hod' && dept?.hodId) {
      const hodNotifRef = doc(collection(db, 'notifications'));
      tx.set(hodNotifRef, {
        userId: dept.hodId,
        requestId: existing.id,
        title: 'Final HOD Sign-Off Pending',
        message: `${existing.studentSnapshot.name} (${existing.eventName}) recommended by ${actor.name}.`,
        type: 'warning',
        isRead: false,
        createdAt: now,
      });
    }

    return { ...existing, ...patch };
  });

  return updated;
}

export function extractApprovalRefFromQr(rawText: string): string {
  const trimmed = rawText.trim();
  if (!trimmed) return '';
  try {
    if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
      const url = new URL(trimmed);
      const parts = url.pathname.split('/').filter(Boolean);
      const verifyIdx = parts.findIndex((p) => p.toLowerCase() === 'verify');
      if (verifyIdx !== -1 && parts[verifyIdx + 1]) {
        return decodeURIComponent(parts[verifyIdx + 1]!).toUpperCase();
      }
      const queryRef = url.searchParams.get('ref');
      if (queryRef) return queryRef.trim().toUpperCase();
    }
  } catch {
    // Fallback to path/code parsing below
  }
  if (trimmed.includes('/verify/')) {
    const after = trimmed.split('/verify/')[1]?.split(/[?#]/)[0] ?? '';
    return decodeURIComponent(after).trim().toUpperCase();
  }
  return trimmed.toUpperCase();
}

export async function firebaseVerifyOdRef(
  rawInput: string,
  staffActor?: UserProfile | null,
): Promise<PublicVerificationResult | null> {
  const refCode = extractApprovalRefFromQr(rawInput);
  if (!refCode) return null;

  const customEndpoint = import.meta.env.VITE_VERIFY_ENDPOINT?.trim();
  if (customEndpoint) {
    const res = await fetch(`${customEndpoint}?ref=${encodeURIComponent(refCode)}`);
    if (res.ok) return (await res.json()) as PublicVerificationResult;
  }

  const { db } = assertClients();
  const snap = await getDoc(doc(db, 'publicVerifications', refCode));
  if (snap.exists()) {
    const pub = snap.data() as PublicVerificationResult;
    if (staffActor && (staffActor.role === 'faculty' || staffActor.role === 'hod')) {
      // Optionally enrich with student full name for authorized department staff
      const reqSnap = await getDocs(
        query(collection(db, 'odRequests'), where('approvalRef', '==', refCode), limit(1)),
      );
      if (!reqSnap.empty) {
        const reqDoc = reqSnap.docs[0]!;
        const data = reqDoc.data() as OdRequest;
        return {
          ...pub,
          requestId: reqDoc.id,
          studentFullName: data.studentSnapshot.name,
        };
      }
    }
    return pub;
  }

  // If authenticated staff/faculty/HOD scans an OD ID or pending/rejected reference directly
  if (staffActor && (staffActor.role === 'faculty' || staffActor.role === 'hod')) {
    const byRef = await getDocs(
      query(collection(db, 'odRequests'), where('approvalRef', '==', refCode), limit(1)),
    );
    const matchedDoc = !byRef.empty
      ? byRef.docs[0]!
      : await getDoc(doc(db, 'odRequests', rawInput.trim()));

    if (matchedDoc.exists()) {
      const od = { ...(matchedDoc.data() as Omit<OdRequest, 'id'>), id: matchedDoc.id };
      const settings = await firebaseGetSystemSettings();
      return {
        valid: od.status === 'approved',
        requestId: od.id,
        approvalRef: od.approvalRef ?? od.id,
        status: od.status,
        studentMaskedName: maskStudentName(od.studentSnapshot.name),
        studentFullName: od.studentSnapshot.name,
        registerNumber: od.studentSnapshot.registerNumber,
        departmentCode: od.studentSnapshot.departmentCode,
        eventName: od.eventName,
        organizer: od.organizer,
        odStartDate: od.odStartDate,
        odEndDate: od.odEndDate,
        approvedAt: od.approvedAt,
        facultyApprovedBy: od.facultyApproverName,
        hodApprovedBy: od.hodApproverName,
        institutionName: settings.institutionName,
      };
    }
  }

  return null;
}

export async function firebaseGenerateOdPdfUrl(
  requestId: string,
): Promise<{ downloadUrl?: string; base64Pdf?: string }> {
  const { functions } = assertClients();
  const callable = httpsCallable<{ requestId: string }, { downloadUrl?: string; base64Pdf?: string }>(
    functions,
    'generateOdDocument',
  );
  const result = await callable({ requestId });
  return result.data;
}

export async function firebaseListNotifications(userId: string): Promise<AppNotification[]> {
  const { db } = assertClients();
  const q = query(collection(db, 'notifications'), where('userId', '==', userId));
  const snap = await getDocs(q);
  return snap.docs
    .map((d) => ({ ...(d.data() as Omit<AppNotification, 'id'>), id: d.id }))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function firebaseMarkNotificationRead(notificationId: string): Promise<void> {
  const { db } = assertClients();
  await updateDoc(doc(db, 'notifications', notificationId), { isRead: true });
}

export async function firebaseListDepartments(): Promise<Department[]> {
  return ensureDepartmentsInitialized();
}

export async function firebaseListFaculty(departmentId?: string): Promise<UserProfile[]> {
  return fetchFacultyDirectory(departmentId);
}

export async function firebaseGetSystemSettings(): Promise<SystemSettings> {
  const clients = getFirebaseClients();
  if (!clients) return DEFAULT_SYSTEM_SETTINGS;
  try {
    const snap = await getDoc(doc(clients.db, 'systemSettings', 'global'));
    if (!snap.exists()) return DEFAULT_SYSTEM_SETTINGS;
    return { ...DEFAULT_SYSTEM_SETTINGS, ...(snap.data() as Partial<SystemSettings>) };
  } catch {
    return DEFAULT_SYSTEM_SETTINGS;
  }
}

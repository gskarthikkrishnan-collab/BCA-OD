import {
  collection,
  deleteField,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  runTransaction,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { getFirebaseClients } from './config';
import {
  ensureDepartmentsInitialized,
  fetchAllDepartmentUsers,
  fetchFacultyDirectory,
  fetchLabAssistantDirectory,
  fetchStaffDirectory,
  firebaseUpdateRoleAllowlist,
  firebaseUpdateUserRoleAndPermissions,
  subscribeStaffDirectory,
} from './authService';
import { BCA_DEPARTMENT, DEFAULT_SYSTEM_SETTINGS } from '@/lib/seedData';
import { assertTransitionAuthorized } from '@/lib/stateMachine';
import {
  fullInternalOdSchema,
  fullOdSchema,
  fullSportsOdSchema,
  resolveSportsProofPolicy,
} from '@/lib/validation';
import { generateApprovalReference, maskStudentName, sanitizeFirestoreData } from '@/lib/utils';
import type {
  AppNotification,
  ApprovalHistoryEntry,
  AttachmentRecord,
  CertificateAvailability,
  CompletionMethod,
  Department,
  EventParticipationFormPayload,
  NewOdFormPayload,
  OdRequest,
  OdStatus,
  PublicVerificationResult,
  SportsFormPayload,
  SportsResultType,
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

function filterOdRequestsForUser(user: UserProfile, items: OdRequest[]): OdRequest[] {
  const filtered =
    user.role === 'faculty'
      ? items.filter((r) => {
          if (r.odType === 'internal_department_work') {
            return !r.assignedFacultyId || r.assignedFacultyId === user.uid;
          }
          if (r.odType === 'sports') {
            return (
              r.sportsCoordinatorId === user.uid ||
              !r.studentSnapshot.classAdvisorId ||
              r.studentSnapshot.classAdvisorId === user.uid
            );
          }
          return !r.studentSnapshot.classAdvisorId || r.studentSnapshot.classAdvisorId === user.uid;
        })
      : items;

  return filtered.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

function buildOdRequestsQuery(db: ReturnType<typeof assertClients>['db'], user: UserProfile) {
  const col = collection(db, 'odRequests');
  return user.role === 'student'
    ? query(col, where('studentId', '==', user.uid))
    : query(col, where('departmentId', '==', BCA_DEPARTMENT.id));
}

export async function firebaseListOdRequests(user: UserProfile): Promise<OdRequest[]> {
  const { db } = assertClients();
  const snap = await getDocs(buildOdRequestsQuery(db, user));
  const items = snap.docs.map((d) => ({ ...(d.data() as Omit<OdRequest, 'id'>), id: d.id }));
  return filterOdRequestsForUser(user, items);
}

export function firebaseSubscribeOdRequests(
  user: UserProfile,
  onData: (items: OdRequest[]) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  const clients = getFirebaseClients();
  if (!clients) return () => {};
  return onSnapshot(
    buildOdRequestsQuery(clients.db, user),
    (snap) => {
      const items = snap.docs.map((d) => ({ ...(d.data() as Omit<OdRequest, 'id'>), id: d.id }));
      onData(filterOdRequestsForUser(user, items));
    },
    (err) => {
      onError?.(err);
    },
  );
}

export async function firebaseGetOdRequest(id: string): Promise<OdRequest | null> {
  const { db } = assertClients();
  const snap = await getDoc(doc(db, 'odRequests', id));
  if (!snap.exists()) return null;
  return { ...(snap.data() as Omit<OdRequest, 'id'>), id: snap.id };
}

export function firebaseSubscribeOdRequest(
  id: string,
  onData: (req: OdRequest | null) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  const clients = getFirebaseClients();
  if (!clients) return () => {};
  return onSnapshot(
    doc(clients.db, 'odRequests', id),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      onData({ ...(snap.data() as Omit<OdRequest, 'id'>), id: snap.id });
    },
    (err) => {
      onError?.(err);
    },
  );
}

export async function firebaseGetApprovalHistory(
  requestId: string,
  user?: UserProfile | null,
): Promise<ApprovalHistoryEntry[]> {
  const { db } = assertClients();
  const col = collection(db, 'approvalHistory');
  const q =
    user?.role === 'student'
      ? query(col, where('requestId', '==', requestId), where('studentId', '==', user.uid))
      : query(col, where('requestId', '==', requestId));
  const snap = await getDocs(q);
  return snap.docs
    .map((d) => ({ ...(d.data() as Omit<ApprovalHistoryEntry, 'id'>), id: d.id }))
    .sort((a, b) => a.timestamp.localeCompare(b.timestamp));
}

export function firebaseSubscribeApprovalHistory(
  requestId: string,
  user: UserProfile | null | undefined,
  onData: (entries: ApprovalHistoryEntry[]) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  const clients = getFirebaseClients();
  if (!clients || !user) return () => {};
  const col = collection(clients.db, 'approvalHistory');
  const q =
    user.role === 'student'
      ? query(col, where('requestId', '==', requestId), where('studentId', '==', user.uid))
      : query(col, where('requestId', '==', requestId));
  return onSnapshot(
    q,
    (snap) => {
      const entries = snap.docs
        .map((d) => ({ ...(d.data() as Omit<ApprovalHistoryEntry, 'id'>), id: d.id }))
        .sort((a, b) => a.timestamp.localeCompare(b.timestamp));
      onData(entries);
    },
    (err) => {
      onError?.(err);
    },
  );
}

export async function firebaseSubmitOdRequest(
  user: UserProfile,
  payload: NewOdFormPayload,
  draftIdToSubmit?: string,
): Promise<OdRequest> {
  const { db } = assertClients();
  const isInternal = payload.odType === 'internal_department_work';
  const isSports = payload.odType === 'sports';

  const now = new Date().toISOString();
  const settings = await firebaseGetSystemSettings();
  const initialActiveStatus: OdStatus =
    isSports && settings.sportsRequireCoordinatorStage
      ? 'pending_coordinator'
      : 'pending_faculty';
  const nextStatus: OdStatus = payload.saveAsDraft ? 'draft' : initialActiveStatus;

  const reqRef = draftIdToSubmit
    ? doc(db, 'odRequests', draftIdToSubmit)
    : doc(collection(db, 'odRequests'));

  let advisorName = '';
  if (user.classAdvisorId) {
    try {
      const advSnap = await getDoc(doc(db, 'users', user.classAdvisorId));
      if (advSnap.exists()) {
        advisorName = ((advSnap.data() as UserProfile).name ?? '').trim();
      }
    } catch {
      // Proceed smoothly even if advisor profile lookup is unavailable
    }
  }

  let verifiedAssignedFaculty: UserProfile | null = null;
  let verifiedSportsCoordinator: UserProfile | null = null;

  if (isInternal) {
    const parsedInternal = fullInternalOdSchema.safeParse(payload);
    if (!parsedInternal.success) {
      throw new Error(
        parsedInternal.error.issues[0]?.message ?? 'Complete all required Internal Work fields.',
      );
    }

    const facultySnap = await getDoc(doc(db, 'users', parsedInternal.data.assignedFacultyId));
    if (!facultySnap.exists()) {
      throw new Error('Selected faculty member does not exist in authorized department accounts.');
    }
    const facultyData = {
      ...(facultySnap.data() as Omit<UserProfile, 'uid'>),
      uid: facultySnap.id,
    };
    if (
      !facultyData.isActive ||
      (facultyData.role !== 'faculty' && facultyData.role !== 'hod') ||
      facultyData.departmentId !== BCA_DEPARTMENT.id
    ) {
      throw new Error('Selected account is not an active authorized BCA faculty or HOD account.');
    }
    verifiedAssignedFaculty = facultyData;
  } else if (isSports) {
    const parsedSports = fullSportsOdSchema.safeParse(payload);
    if (!parsedSports.success) {
      throw new Error(
        parsedSports.error.issues[0]?.message ?? 'Complete all required Sports OD fields.',
      );
    }

    const coordSnap = await getDoc(doc(db, 'users', parsedSports.data.sportsCoordinatorId));
    if (!coordSnap.exists()) {
      throw new Error('Selected PED / Sports Coordinator account does not exist.');
    }
    const coordData = {
      ...(coordSnap.data() as Omit<UserProfile, 'uid'>),
      uid: coordSnap.id,
    };
    if (
      !coordData.isActive ||
      (coordData.role !== 'faculty' && coordData.role !== 'hod') ||
      coordData.departmentId !== BCA_DEPARTMENT.id
    ) {
      throw new Error('Sports Coordinator must be an active authorized staff account.');
    }
    verifiedSportsCoordinator = coordData;
  } else {
    const parsedEvent = fullOdSchema.safeParse(payload);
    if (!parsedEvent.success) {
      throw new Error(
        parsedEvent.error.issues[0]?.message ?? 'Complete all required Event Participation fields.',
      );
    }
  }

  let reviewerRecipientIds: string[] = [];
  if (!payload.saveAsDraft) {
    if (isInternal && verifiedAssignedFaculty) {
      reviewerRecipientIds = [verifiedAssignedFaculty.uid];
    } else if (isSports && verifiedSportsCoordinator) {
      reviewerRecipientIds = [verifiedSportsCoordinator.uid];
      if (user.classAdvisorId && user.classAdvisorId !== verifiedSportsCoordinator.uid) {
        reviewerRecipientIds.push(user.classAdvisorId);
      }
    } else if (user.classAdvisorId) {
      reviewerRecipientIds = [user.classAdvisorId];
    } else {
      try {
        const bcaFaculty = await fetchFacultyDirectory(BCA_DEPARTMENT.id);
        reviewerRecipientIds = bcaFaculty.map((f) => f.uid);
      } catch {
        reviewerRecipientIds = [];
      }
    }

    try {
      const deptSnap = await getDoc(doc(db, 'departments', BCA_DEPARTMENT.id));
      const hodId = deptSnap.exists() ? (deptSnap.data() as Department).hodId : undefined;
      if (hodId && !reviewerRecipientIds.includes(hodId)) {
        reviewerRecipientIds.push(hodId);
      }
    } catch {
      // Proceed even if HOD lookup is unavailable
    }
  }

  const studentSnapshot = {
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
    ...(advisorName ? { classAdvisorName: advisorName } : {}),
  };

  let requestRecord: OdRequest;

  if (isInternal && verifiedAssignedFaculty) {
    const cleanTitle = payload.workTitle.trim();
    const cleanDesc = payload.workDescription.trim();
    const cleanLoc = payload.workLocation.trim();
    requestRecord = sanitizeFirestoreData({
      id: reqRef.id,
      studentId: user.uid,
      studentSnapshot,
      departmentId: BCA_DEPARTMENT.id,
      odType: 'internal_department_work',
      internalWorkType: payload.internalWorkType,
      workTitle: cleanTitle,
      workDescription: cleanDesc,
      assignedFacultyId: verifiedAssignedFaculty.uid,
      assignedFacultyName: verifiedAssignedFaculty.name,
      workLocation: cleanLoc,
      proofRequired: false,
      completionVerificationRequired: false,
      completionStatus: 'not_required',
      eventName: cleanTitle,
      eventCategory: payload.internalWorkType,
      organizer: `Dept Work · ${verifiedAssignedFaculty.name}`,
      venue: cleanLoc,
      eventStartDate: payload.odStartDate,
      eventEndDate: payload.odEndDate,
      startTime: payload.startTime,
      endTime: payload.endTime,
      reason: cleanDesc,
      odStartDate: payload.odStartDate,
      odEndDate: payload.odEndDate,
      durationType: payload.durationType,
      description: cleanDesc,
      ...(payload.remarks?.trim() ? { remarks: payload.remarks.trim() } : {}),
      attachments: [],
      attachmentPaths: [],
      status: nextStatus,
      ...(payload.saveAsDraft ? {} : { submittedAt: now }),
      createdAt: now,
      updatedAt: now,
    });
  } else if (isSports && verifiedSportsCoordinator) {
    const sportsPayload = payload as SportsFormPayload;
    const policy = resolveSportsProofPolicy(sportsPayload.sportsLocationType);
    const cleanActivity = sportsPayload.activityName.trim();
    const cleanSport = sportsPayload.sportName.trim();
    const cleanOrganizer = sportsPayload.organizerName.trim();
    const cleanVenue = sportsPayload.venue.trim();
    const cleanReason = sportsPayload.reason.trim();
    const isTeam = sportsPayload.participationType === 'team';

    // Inside College Practice forbids any attachment or certificate field persistence
    const cleanAttachments =
      policy.preProof === 'not_required'
        ? []
        : sanitizeFirestoreData(sportsPayload.attachments ?? []);

    requestRecord = sanitizeFirestoreData({
      id: reqRef.id,
      studentId: user.uid,
      studentSnapshot,
      departmentId: BCA_DEPARTMENT.id,
      odType: 'sports',
      sportsActivityType: sportsPayload.sportsActivityType,
      sportName: cleanSport,
      activityName: cleanActivity,
      sportsLocationType: sportsPayload.sportsLocationType,
      representationLevel: sportsPayload.representationLevel,
      participationType: sportsPayload.participationType,
      ...(isTeam && sportsPayload.teamName?.trim()
        ? { teamName: sportsPayload.teamName.trim() }
        : {}),
      ...(isTeam && sportsPayload.teamCaptain?.trim()
        ? { teamCaptain: sportsPayload.teamCaptain.trim() }
        : {}),
      ...(isTeam && sportsPayload.teamCategory?.trim()
        ? { teamCategory: sportsPayload.teamCategory.trim() }
        : {}),
      ...(isTeam && sportsPayload.teamMemberIds && sportsPayload.teamMemberIds.length > 0
        ? {
            teamMemberIds: sportsPayload.teamMemberIds
              .map((m) => m.trim())
              .filter(Boolean),
          }
        : {}),
      sportsCoordinatorId: verifiedSportsCoordinator.uid,
      sportsCoordinatorName: verifiedSportsCoordinator.name,
      ...(sportsPayload.coachName?.trim() ? { coachName: sportsPayload.coachName.trim() } : {}),
      organizerName: cleanOrganizer,
      ...(sportsPayload.organizingAuthority?.trim()
        ? { organizingAuthority: sportsPayload.organizingAuthority.trim() }
        : {}),
      ...(policy.showCertificateQuestion && sportsPayload.certificateAvailability
        ? { certificateAvailability: sportsPayload.certificateAvailability }
        : sportsPayload.sportsLocationType === 'outside_practice' &&
            sportsPayload.certificateAvailability
          ? { certificateAvailability: sportsPayload.certificateAvailability }
          : {}),
      proofRequired: policy.proofRequired,
      completionVerificationRequired: policy.completionVerificationRequired,
      completionStatus: policy.defaultCompletionStatus,
      eventName: cleanActivity,
      eventCategory: sportsPayload.sportsActivityType,
      organizer: cleanOrganizer,
      venue: cleanVenue,
      eventStartDate: sportsPayload.eventStartDate,
      eventEndDate: sportsPayload.eventEndDate,
      startTime: sportsPayload.startTime,
      endTime: sportsPayload.endTime,
      reason: cleanReason,
      odStartDate: sportsPayload.odStartDate,
      odEndDate: sportsPayload.odEndDate,
      durationType: sportsPayload.durationType,
      description: `${cleanSport} · ${cleanActivity} (${sportsPayload.representationLevel}) — ${cleanReason}`,
      ...(sportsPayload.remarks?.trim() ? { remarks: sportsPayload.remarks.trim() } : {}),
      attachments: cleanAttachments,
      attachmentPaths: cleanAttachments.map((a) => a.storagePath),
      status: nextStatus,
      ...(sportsPayload.saveAsDraft ? {} : { submittedAt: now }),
      createdAt: now,
      updatedAt: now,
    });
  } else {
    const eventPayload = payload as EventParticipationFormPayload;
    const cleanAttachments = sanitizeFirestoreData(eventPayload.attachments ?? []);
    requestRecord = sanitizeFirestoreData({
      id: reqRef.id,
      studentId: user.uid,
      studentSnapshot,
      departmentId: BCA_DEPARTMENT.id,
      odType: 'event_participation',
      proofRequired: true,
      completionVerificationRequired: true,
      completionStatus: 'pending',
      eventName: eventPayload.eventName.trim(),
      eventCategory: eventPayload.eventCategory,
      organizer: eventPayload.organizer.trim(),
      venue: eventPayload.venue.trim(),
      eventStartDate: eventPayload.eventStartDate,
      eventEndDate: eventPayload.eventEndDate,
      startTime: eventPayload.startTime,
      endTime: eventPayload.endTime,
      reason: eventPayload.reason.trim(),
      odStartDate: eventPayload.odStartDate,
      odEndDate: eventPayload.odEndDate,
      durationType: eventPayload.durationType,
      description: eventPayload.description.trim(),
      ...(eventPayload.remarks?.trim() ? { remarks: eventPayload.remarks.trim() } : {}),
      attachments: cleanAttachments,
      attachmentPaths: cleanAttachments.map((a) => a.storagePath),
      status: nextStatus,
      ...(eventPayload.saveAsDraft ? {} : { submittedAt: now }),
      createdAt: now,
      updatedAt: now,
    });
  }

  const historyEntry = sanitizeFirestoreData({
    requestId: reqRef.id,
    studentId: user.uid,
    reviewerId: user.uid,
    reviewerName: user.name,
    reviewerRole: user.role,
    action: payload.saveAsDraft ? 'draft_saved' : 'submitted',
    previousStatus: payload.saveAsDraft ? null : 'draft',
    newStatus: nextStatus,
    timestamp: now,
  });

  const displayTitle =
    requestRecord.activityName ?? requestRecord.workTitle ?? requestRecord.eventName;

  const notifTitle = isSports
    ? 'New Sports OD Awaiting Verification'
    : isInternal
      ? 'New Internal Department Work OD'
      : 'New OD Request Awaiting Review';

  if (draftIdToSubmit) {
    await runTransaction(db, async (tx) => {
      const existingSnap = await tx.get(reqRef);
      if (existingSnap.exists()) {
        const existing = existingSnap.data() as OdRequest;
        const existingOdType = existing.odType ?? 'event_participation';
        if (existingOdType !== requestRecord.odType) {
          throw new Error('Cannot alter OD type after creation to bypass proof requirements.');
        }
        assertTransitionAuthorized({
          request: existing,
          actor: user,
          nextStatus: initialActiveStatus,
        });

        const {
          id: _ignoredId,
          studentId: _ignoredStudentId,
          createdAt: _ignoredCreatedAt,
          ...updatableFields
        } = requestRecord;
        void _ignoredId;
        void _ignoredStudentId;
        void _ignoredCreatedAt;

        tx.update(
          reqRef,
          sanitizeFirestoreData({
            ...updatableFields,
            status: initialActiveStatus,
            submittedAt: now,
            updatedAt: now,
          }),
        );
      } else {
        tx.set(reqRef, requestRecord);
      }

      const histRef = doc(collection(db, 'approvalHistory'));
      tx.set(histRef, historyEntry);

      if (!payload.saveAsDraft) {
        for (const recipientId of reviewerRecipientIds) {
          const notifRef = doc(collection(db, 'notifications'));
          tx.set(notifRef, {
            userId: recipientId,
            requestId: reqRef.id,
            title: notifTitle,
            message: `${user.name} (${requestRecord.studentSnapshot.registerNumber}) submitted ${displayTitle}.`,
            type: 'warning',
            isRead: false,
            createdAt: now,
          });
        }
      }
    });
  } else {
    const batch = writeBatch(db);
    batch.set(reqRef, requestRecord);

    const histRef = doc(collection(db, 'approvalHistory'));
    batch.set(histRef, historyEntry);

    if (!payload.saveAsDraft) {
      for (const recipientId of reviewerRecipientIds) {
        const notifRef = doc(collection(db, 'notifications'));
        batch.set(notifRef, {
          userId: recipientId,
          requestId: reqRef.id,
          title: notifTitle,
          message: `${user.name} (${requestRecord.studentSnapshot.registerNumber}) submitted ${displayTitle}.`,
          type: 'warning',
          isRead: false,
          createdAt: now,
        });
      }
    }

    await batch.commit();
  }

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
  const { db } = assertClients();

  const reqRef = doc(db, 'odRequests', input.requestId);
  const deptSnap = await getDoc(doc(db, 'departments', BCA_DEPARTMENT.id));
  const dept = deptSnap.exists() ? (deptSnap.data() as Department) : null;
  void dept;
  let labAssistants: UserProfile[] = [];
  try {
    labAssistants = await fetchLabAssistantDirectory(BCA_DEPARTMENT.id);
  } catch {
    labAssistants = [];
  }
  const now = new Date().toISOString();

  const updated = await runTransaction(db, async (tx) => {
    const snap = await tx.get(reqRef);
    if (!snap.exists()) {
      throw new Error('OD request not found.');
    }
    const existing = { ...(snap.data() as Omit<OdRequest, 'id'>), id: snap.id };

    if (
      existing.status !== 'pending_coordinator' &&
      existing.status !== 'pending_faculty' &&
      existing.status !== 'pending_hod'
    ) {
      throw new Error(`Request is in "${existing.status}" state and cannot be reviewed.`);
    }

    let nextStatus: OdStatus;
    if (existing.status === 'pending_coordinator') {
      nextStatus =
        input.decision === 'approve'
          ? 'pending_faculty'
          : actor.role === 'hod'
            ? 'rejected_by_hod'
            : 'rejected_by_faculty';
    } else {
      nextStatus =
        input.decision === 'approve'
          ? 'partially_approved'
          : actor.role === 'hod'
            ? 'rejected_by_hod'
            : 'rejected_by_faculty';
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

    if (existing.status === 'pending_coordinator') {
      patch.coordinatorVerifiedBy = actor.uid;
      patch.coordinatorVerifiedByName = actor.name;
      if (input.comments?.trim()) patch.coordinatorComments = input.comments.trim();
      patch.coordinatorVerifiedAt = now;
      if (input.decision === 'reject' && input.comments?.trim()) {
        patch.rejectionReason = input.comments.trim();
      }
    } else if (actor.role === 'faculty') {
      patch.facultyApproverId = actor.uid;
      patch.facultyApproverName = actor.name;
      if (input.comments?.trim()) patch.facultyComments = input.comments.trim();
      patch.facultyReviewedAt = now;
    } else {
      patch.hodApproverId = actor.uid;
      patch.hodApproverName = actor.name;
      if (input.comments?.trim()) patch.hodComments = input.comments.trim();
      patch.hodReviewedAt = now;
    }

    const displayTitle = existing.activityName ?? existing.workTitle ?? existing.eventName;

    if (nextStatus === 'partially_approved') {
      patch.partiallyApprovedAt = now;
      patch.completionStatus = 'pending';
    } else if (input.decision === 'reject' && input.comments?.trim()) {
      patch.rejectionReason = input.comments.trim();
    }

    tx.update(reqRef, sanitizeFirestoreData(patch));

    const histRef = doc(collection(db, 'approvalHistory'));
    tx.set(
      histRef,
      sanitizeFirestoreData({
        requestId: existing.id,
        studentId: existing.studentId,
        reviewerId: actor.uid,
        reviewerName: actor.name,
        reviewerRole: actor.role,
        action:
          input.decision === 'reject'
            ? 'rejected'
            : existing.status === 'pending_coordinator'
              ? 'coordinator_verified'
              : 'approved',
        previousStatus: existing.status,
        newStatus: nextStatus,
        eventName: displayTitle,
        associatedStudents: [`${existing.studentSnapshot.name} (${existing.studentSnapshot.registerNumber})`],
        ...(input.comments?.trim() ? { comments: input.comments.trim() } : {}),
        timestamp: now,
      }),
    );

    const studentNotifRef = doc(collection(db, 'notifications'));
    tx.set(studentNotifRef, {
      userId: existing.studentId,
      requestId: existing.id,
      title:
        nextStatus === 'partially_approved'
          ? 'OD Partially Approved · Awaiting Event Completion'
          : nextStatus === 'pending_faculty'
            ? 'Sports Coordinator Verified'
            : `Request Declined (${actor.role === 'hod' ? 'HOD' : 'Staff'})`,
      message:
        nextStatus === 'partially_approved'
          ? `${actor.name} granted initial approval for "${displayTitle}". Awaiting Event Completion Confirmation from Lab Assistant or Faculty.`
          : nextStatus === 'pending_faculty'
            ? `${actor.name} verified your Sports OD "${displayTitle}" for initial approval.`
            : `"${displayTitle}" was declined: ${input.comments?.trim() ?? 'No reason provided.'}`,
      type:
        nextStatus === 'partially_approved'
          ? 'info'
          : nextStatus === 'pending_faculty'
            ? 'info'
            : 'error',
      isRead: false,
      createdAt: now,
    });

    if (nextStatus === 'partially_approved') {
      const completionStaffIds = new Set<string>(labAssistants.map((l) => l.uid));
      if (existing.assignedFacultyId) completionStaffIds.add(existing.assignedFacultyId);
      if (existing.sportsCoordinatorId) completionStaffIds.add(existing.sportsCoordinatorId);
      completionStaffIds.forEach((recipientId) => {
        if (recipientId === actor.uid || recipientId === existing.studentId) return;
        tx.set(doc(collection(db, 'notifications')), {
          userId: recipientId,
          requestId: existing.id,
          title: 'Awaiting Event Completion Confirmation',
          message: `${existing.studentSnapshot.name} (${existing.studentSnapshot.registerNumber}) is partially approved for "${displayTitle}". Confirm completion once the event concludes.`,
          type: 'warning',
          isRead: false,
          createdAt: now,
        });
      });
    }

    return { ...existing, ...patch };
  });

  return updated;
}

export async function firebaseSubmitSportsCompletion(
  user: UserProfile,
  input: {
    requestId: string;
    certificateAvailability?: CertificateAvailability;
    sportsResult?: SportsResultType;
    sportsResultDetail?: string;
    completionNotes?: string;
    completionAttachments: AttachmentRecord[];
  },
): Promise<OdRequest> {
  const { db } = assertClients();
  const reqRef = doc(db, 'odRequests', input.requestId);
  const deptRef = doc(db, 'departments', BCA_DEPARTMENT.id);
  const now = new Date().toISOString();

  return runTransaction(db, async (tx) => {
    const [snap, deptSnap] = await Promise.all([tx.get(reqRef), tx.get(deptRef)]);
    if (!snap.exists()) {
      throw new Error('OD request not found.');
    }
    const existing = { ...(snap.data() as Omit<OdRequest, 'id'>), id: snap.id };
    const odType = existing.odType ?? 'event_participation';

    if (existing.studentId !== user.uid) {
      throw new Error('Only the submitting student can upload completion evidence.');
    }
    if (odType === 'internal_department_work') {
      throw new Error('Internal Department Work ODs do not require completion certificates.');
    }
    if (existing.status !== 'approved') {
      throw new Error('Participation certificates can be submitted after OD approval.');
    }
    if (!existing.completionVerificationRequired) {
      throw new Error('Completion verification is not required for this activity.');
    }

    const effectiveAvail = input.certificateAvailability ?? existing.certificateAvailability;
    const cleanAttachments = sanitizeFirestoreData(input.completionAttachments ?? []);

    if (odType === 'event_participation' && cleanAttachments.length === 0) {
      throw new Error('Upload your participation certificate or completion proof before submitting.');
    }
    if (odType === 'sports' && effectiveAvail === 'yes' && cleanAttachments.length === 0) {
      throw new Error('Upload your participation certificate to complete verification.');
    }
    if (
      odType === 'sports' &&
      effectiveAvail === 'no' &&
      cleanAttachments.length === 0 &&
      (!input.completionNotes || input.completionNotes.trim().length < 5)
    ) {
      throw new Error(
        'Provide attendance evidence or an official note for Sports Coordinator verification.',
      );
    }

    const patch: Partial<OdRequest> = {
      completionStatus: 'submitted',
      completionAttachments: cleanAttachments,
      completionSubmittedAt: now,
      updatedAt: now,
      ...(effectiveAvail ? { certificateAvailability: effectiveAvail } : {}),
      ...(input.sportsResult ? { sportsResult: input.sportsResult } : {}),
      ...(input.sportsResultDetail?.trim()
        ? { sportsResultDetail: input.sportsResultDetail.trim() }
        : {}),
      ...(input.completionNotes?.trim() ? { completionNotes: input.completionNotes.trim() } : {}),
    };

    tx.update(reqRef, sanitizeFirestoreData(patch));

    tx.set(
      doc(collection(db, 'approvalHistory')),
      sanitizeFirestoreData({
        requestId: existing.id,
        studentId: existing.studentId,
        reviewerId: user.uid,
        reviewerName: user.name,
        reviewerRole: user.role,
        action: 'completion_submitted',
        previousStatus: existing.status,
        newStatus: existing.status,
        ...(input.completionNotes?.trim() ? { comments: input.completionNotes.trim() } : {}),
        timestamp: now,
      }),
    );

    const recipients = new Set<string>();
    if (existing.sportsCoordinatorId) recipients.add(existing.sportsCoordinatorId);
    if (existing.facultyApproverId) recipients.add(existing.facultyApproverId);
    if (existing.hodApproverId) recipients.add(existing.hodApproverId);
    if (existing.studentSnapshot.classAdvisorId) {
      recipients.add(existing.studentSnapshot.classAdvisorId);
    }
    if (deptSnap.exists()) {
      const hodId = (deptSnap.data() as Department).hodId;
      if (hodId && hodId !== user.uid) recipients.add(hodId);
    }

    const titleText = existing.activityName ?? existing.eventName;
    recipients.forEach((recipientId) => {
      if (recipientId === user.uid) return;
      tx.set(doc(collection(db, 'notifications')), {
        userId: recipientId,
        requestId: existing.id,
        title:
          odType === 'sports'
            ? 'Sports Completion Evidence Submitted'
            : 'Participation Certificate Uploaded',
        message: `${user.name} submitted post-event completion proof for "${titleText}".`,
        type: 'info',
        isRead: false,
        createdAt: now,
      });
    });

    return { ...existing, ...patch };
  });
}

export const firebaseSubmitCompletionEvidence = firebaseSubmitSportsCompletion;

export interface CompleteOdRequestsInput {
  requestIds: string[];
  method: CompletionMethod;
  attachments?: AttachmentRecord[];
  withoutProofReason?: string;
  notes?: string;
  eventGroupKey?: string;
}

export async function firebaseCompleteOdRequests(
  actor: UserProfile,
  input: CompleteOdRequestsInput,
): Promise<OdRequest[]> {
  const { db } = assertClients();

  if (
    !actor.isActive ||
    (actor.role !== 'lab_assistant' && actor.role !== 'faculty' && actor.role !== 'hod')
  ) {
    throw new Error('Only authorized Lab Assistant, Faculty, or HOD may confirm event completion.');
  }

  const uniqueIds = Array.from(new Set(input.requestIds.filter(Boolean)));
  if (uniqueIds.length === 0) {
    throw new Error('Select at least one partially approved OD request to complete.');
  }

  const cleanAttachments = sanitizeFirestoreData(input.attachments ?? []);
  const cleanReason = input.withoutProofReason?.trim() ?? '';
  const cleanNotes = input.notes?.trim() ?? '';

  if (input.method === 'with_documents' && cleanAttachments.length === 0) {
    throw new Error('Upload at least one event completion proof file or choose "No Files – Grant OD".');
  }

  if (input.method === 'without_documents' && cleanReason.length < 5) {
    throw new Error('Provide a clear reason (at least 5 characters) for granting OD without documents.');
  }

  const settings = await firebaseGetSystemSettings();
  const deptSnap = await getDoc(doc(db, 'departments', BCA_DEPARTMENT.id));
  const dept = deptSnap.exists() ? (deptSnap.data() as Department) : null;
  const now = new Date().toISOString();
  const methodLabel =
    input.method === 'with_documents' ? 'Approved With Proof' : 'Approved Without Documents';

  const completedResults = await runTransaction(db, async (tx) => {
    const reqRefs = uniqueIds.map((id) => doc(db, 'odRequests', id));
    const snaps = await Promise.all(reqRefs.map((ref) => tx.get(ref)));

    const existingList: OdRequest[] = [];
    for (const snap of snaps) {
      if (!snap.exists()) {
        throw new Error('One or more selected OD requests were not found.');
      }
      const req = { ...(snap.data() as Omit<OdRequest, 'id'>), id: snap.id };
      const isAttachingProofToApproved =
        req.status === 'approved' && input.method === 'with_documents';

      if (req.status === 'approved' && !isAttachingProofToApproved) {
        throw new Error(
          `OD request for ${req.studentSnapshot.name} is already fully completed (duplicate submission prevented).`,
        );
      }
      if (req.status !== 'partially_approved' && !isAttachingProofToApproved) {
        throw new Error(
          `OD request for ${req.studentSnapshot.name} is "${req.status}" and must be Partially Approved before completion.`,
        );
      }
      if (!isAttachingProofToApproved) {
        assertTransitionAuthorized({
          request: req,
          actor,
          nextStatus: 'approved',
        });
      } else if (actor.uid === req.studentId || actor.departmentId !== req.departmentId) {
        throw new Error(`Not authorized to upload proof for ${req.studentSnapshot.name}.`);
      }
      existingList.push(req);
    }

    const associatedStudents = existingList.map(
      (r) => `${r.studentSnapshot.name} (${r.studentSnapshot.registerNumber})`,
    );
    const attachmentNames = cleanAttachments.map((a) => a.name);
    const updatedList: OdRequest[] = [];

    for (let i = 0; i < existingList.length; i += 1) {
      const existing = existingList[i]!;
      const reqRef = reqRefs[i]!;
      const displayTitle = existing.activityName ?? existing.workTitle ?? existing.eventName;
      const refCode =
        existing.approvalRef ??
        generateApprovalReference(existing.studentSnapshot.departmentCode || dept?.code || 'BCA');

      const mergedCompletionAttachments =
        input.method === 'with_documents'
          ? [...(existing.completionAttachments ?? []), ...cleanAttachments]
          : existing.completionAttachments ?? [];

      const isAlreadyApproved = existing.status === 'approved';
      const patch: Partial<OdRequest> = isAlreadyApproved
        ? {
            completionStatus: 'verified',
            completionMethod: input.method,
            completionMethodLabel: methodLabel,
            completionVerifiedBy: actor.uid,
            completionVerifiedByName: actor.name,
            completionVerifiedByRole: actor.role,
            completionVerifiedAt: now,
            ...(input.eventGroupKey ? { completionEventGroupKey: input.eventGroupKey } : {}),
            ...(input.method === 'with_documents'
              ? { completionAttachments: mergedCompletionAttachments }
              : { completionWithoutProofReason: cleanReason }),
            ...(cleanNotes ? { completionReviewNotes: cleanNotes } : {}),
            updatedAt: now,
          }
        : {
            status: 'approved',
            completionStatus: 'verified',
            completionMethod: input.method,
            completionMethodLabel: methodLabel,
            completionVerifiedBy: actor.uid,
            completionVerifiedByName: actor.name,
            completionVerifiedByRole: actor.role,
            completionVerifiedAt: now,
            approvedAt: now,
            approvalRef: refCode,
            verificationToken:
              existing.verificationToken ?? `ver_${Math.random().toString(36).slice(2, 10)}`,
            ...(input.eventGroupKey ? { completionEventGroupKey: input.eventGroupKey } : {}),
            ...(input.method === 'with_documents'
              ? { completionAttachments: mergedCompletionAttachments }
              : { completionWithoutProofReason: cleanReason }),
            ...(cleanNotes ? { completionReviewNotes: cleanNotes } : {}),
            updatedAt: now,
          };

      tx.update(reqRef, sanitizeFirestoreData(patch));

      if (!isAlreadyApproved) {
        const verificationDoc: PublicVerificationResult = sanitizeFirestoreData({
          valid: true,
          requestId: existing.id,
          approvalRef: refCode,
          status: 'approved',
          odType: existing.odType ?? 'event_participation',
          ...(existing.sportName ? { sportName: existing.sportName } : {}),
          ...(existing.representationLevel
            ? { representationLevel: existing.representationLevel }
            : {}),
          studentMaskedName: maskStudentName(existing.studentSnapshot.name),
          registerNumber: existing.studentSnapshot.registerNumber,
          departmentCode: existing.studentSnapshot.departmentCode,
          eventName: displayTitle,
          organizer:
            existing.odType === 'internal_department_work'
              ? `Internal Work · ${existing.assignedFacultyName ?? 'BCA Faculty'}`
              : existing.odType === 'sports'
                ? `${existing.sportName ?? 'Sports'} · ${existing.organizerName ?? existing.organizer}`
                : existing.organizer,
          odStartDate: existing.odStartDate,
          odEndDate: existing.odEndDate,
          approvedAt: now,
          ...(existing.facultyApproverName
            ? { facultyApprovedBy: existing.facultyApproverName }
            : existing.coordinatorVerifiedByName
              ? { facultyApprovedBy: existing.coordinatorVerifiedByName }
              : {}),
          ...(existing.hodApproverName ? { hodApprovedBy: existing.hodApproverName } : {}),
          institutionName: settings.institutionName,
        });
        tx.set(doc(db, 'publicVerifications', refCode), verificationDoc);
      }

      tx.set(
        doc(collection(db, 'approvalHistory')),
        sanitizeFirestoreData({
          requestId: existing.id,
          studentId: existing.studentId,
          reviewerId: actor.uid,
          reviewerName: actor.name,
          reviewerRole: actor.role,
          action: 'completion_verified',
          previousStatus: existing.status,
          newStatus: 'approved',
          completionMethod: input.method,
          completionMethodLabel: methodLabel,
          ...(input.method === 'without_documents' ? { withoutProofReason: cleanReason } : {}),
          ...(cleanNotes ? { comments: cleanNotes } : {}),
          eventName: displayTitle,
          associatedStudents,
          ...(attachmentNames.length > 0 ? { attachmentNames } : {}),
          timestamp: now,
        }),
      );

      tx.set(doc(collection(db, 'notifications')), {
        userId: existing.studentId,
        requestId: existing.id,
        title: 'OD Fully Approved / Completed',
        message: `${actor.name} confirmed event completion for "${displayTitle}" (${refCode})${
          input.method === 'without_documents' ? ' · Approved Without Documents' : ''
        }. Official OD pass is ready to download.`,
        type: 'success',
        isRead: false,
        createdAt: now,
      });

      updatedList.push({ ...existing, ...patch });
    }

    return updatedList;
  });

  return completedResults;
}

export async function firebaseVerifySportsCompletion(
  actor: UserProfile,
  input: {
    requestId: string;
    decision: 'verify' | 'request_update';
    notes?: string;
  },
): Promise<OdRequest> {
  const { db } = assertClients();
  const reqRef = doc(db, 'odRequests', input.requestId);
  const now = new Date().toISOString();

  return runTransaction(db, async (tx) => {
    const snap = await tx.get(reqRef);
    if (!snap.exists()) {
      throw new Error('OD request not found.');
    }
    const existing = { ...(snap.data() as Omit<OdRequest, 'id'>), id: snap.id };
    const odType = existing.odType ?? 'event_participation';

    if (
      !actor.isActive ||
      (actor.role !== 'faculty' && actor.role !== 'hod' && actor.role !== 'lab_assistant')
    ) {
      throw new Error('Only authorized staff, Lab Assistant, or HOD may verify completion.');
    }
    if (actor.uid === existing.studentId || actor.departmentId !== existing.departmentId) {
      throw new Error('You are not authorized to verify this student request.');
    }
    if (odType === 'internal_department_work' || existing.status !== 'approved') {
      throw new Error('Only approved Event Participation or Sports OD requests can be completion-verified.');
    }
    if (input.decision === 'request_update' && (!input.notes || input.notes.trim().length < 5)) {
      throw new Error('Specify what evidence or correction is needed (min 5 characters).');
    }

    const patch: Partial<OdRequest> = {
      completionStatus: input.decision === 'verify' ? 'verified' : 'pending',
      completionVerifiedBy: actor.uid,
      completionVerifiedByName: actor.name,
      completionVerifiedAt: now,
      ...(input.notes?.trim() ? { completionReviewNotes: input.notes.trim() } : {}),
      updatedAt: now,
    };

    tx.update(reqRef, sanitizeFirestoreData(patch));

    tx.set(
      doc(collection(db, 'approvalHistory')),
      sanitizeFirestoreData({
        requestId: existing.id,
        studentId: existing.studentId,
        reviewerId: actor.uid,
        reviewerName: actor.name,
        reviewerRole: actor.role,
        action: 'completion_verified',
        previousStatus: existing.status,
        newStatus: existing.status,
        ...(input.notes?.trim() ? { comments: input.notes.trim() } : {}),
        timestamp: now,
      }),
    );

    tx.set(doc(collection(db, 'notifications')), {
      userId: existing.studentId,
      requestId: existing.id,
      title:
        input.decision === 'verify'
          ? odType === 'sports'
            ? 'Sports Participation Verified'
            : 'Participation Certificate Verified'
          : 'Completion Certificate Update Requested',
      message:
        input.decision === 'verify'
          ? `${actor.name} verified completion for "${existing.activityName ?? existing.eventName}".`
          : `${actor.name} requested updated proof: ${input.notes?.trim() ?? ''}`,
      type: input.decision === 'verify' ? 'success' : 'warning',
      isRead: false,
      createdAt: now,
    });

    return { ...existing, ...patch };
  });
}

export const firebaseVerifyCompletionEvidence = firebaseVerifySportsCompletion;

export type HodOverrideTargetStatus =
  | 'pending_faculty'
  | 'partially_approved'
  | 'approved'
  | 'rejected_by_hod';

export async function firebaseHodOverrideOdStatus(
  actor: UserProfile,
  input: {
    requestId: string;
    nextStatus: HodOverrideTargetStatus;
    comments?: string;
  },
): Promise<OdRequest> {
  const { db } = assertClients();

  if (!actor.isActive || actor.role !== 'hod') {
    throw new Error('Only an active Head of Department (HOD) can override OD status.');
  }

  const settings = await firebaseGetSystemSettings();
  const reqRef = doc(db, 'odRequests', input.requestId);
  const now = new Date().toISOString();
  const cleanComments = input.comments?.trim() ?? '';

  return runTransaction(db, async (tx) => {
    const snap = await tx.get(reqRef);
    if (!snap.exists()) {
      throw new Error('OD request not found.');
    }
    const existing = { ...(snap.data() as Omit<OdRequest, 'id'>), id: snap.id };

    assertTransitionAuthorized({
      request: existing,
      actor,
      nextStatus: input.nextStatus,
      rejectionReason: input.nextStatus === 'rejected_by_hod' ? cleanComments : undefined,
    });

    const displayTitle = existing.activityName ?? existing.workTitle ?? existing.eventName;

    const patch: Partial<OdRequest> = {
      status: input.nextStatus,
      hodApproverId: actor.uid,
      hodApproverName: actor.name,
      hodReviewedAt: now,
      ...(cleanComments ? { hodComments: cleanComments } : {}),
      updatedAt: now,
    };

    const firestoreUpdate: Record<string, unknown> = {
      ...sanitizeFirestoreData(patch),
    };

    if (input.nextStatus === 'approved') {
      const refCode =
        existing.approvalRef ??
        generateApprovalReference(existing.studentSnapshot.departmentCode || 'BCA');
      const verificationToken =
        existing.verificationToken ?? `ver_${Math.random().toString(36).slice(2, 10)}`;

      patch.approvedAt = now;
      patch.approvalRef = refCode;
      patch.verificationToken = verificationToken;
      patch.completionStatus = 'verified';
      patch.completionVerifiedBy = actor.uid;
      patch.completionVerifiedByName = actor.name;
      patch.completionVerifiedByRole = 'hod';
      patch.completionVerifiedAt = now;
      delete patch.rejectionReason;

      firestoreUpdate.approvedAt = now;
      firestoreUpdate.approvalRef = refCode;
      firestoreUpdate.verificationToken = verificationToken;
      firestoreUpdate.completionStatus = 'verified';
      firestoreUpdate.completionVerifiedBy = actor.uid;
      firestoreUpdate.completionVerifiedByName = actor.name;
      firestoreUpdate.completionVerifiedByRole = 'hod';
      firestoreUpdate.completionVerifiedAt = now;
      firestoreUpdate.rejectionReason = deleteField();

      const verificationDoc: PublicVerificationResult = sanitizeFirestoreData({
        valid: true,
        requestId: existing.id,
        approvalRef: refCode,
        status: 'approved',
        odType: existing.odType ?? 'event_participation',
        ...(existing.sportName ? { sportName: existing.sportName } : {}),
        ...(existing.representationLevel
          ? { representationLevel: existing.representationLevel }
          : {}),
        studentMaskedName: maskStudentName(existing.studentSnapshot.name),
        registerNumber: existing.studentSnapshot.registerNumber,
        departmentCode: existing.studentSnapshot.departmentCode,
        eventName: displayTitle,
        organizer:
          existing.odType === 'internal_department_work'
            ? `Internal Work · ${existing.assignedFacultyName ?? 'BCA Faculty'}`
            : existing.odType === 'sports'
              ? `${existing.sportName ?? 'Sports'} · ${existing.organizerName ?? existing.organizer}`
              : existing.organizer,
        odStartDate: existing.odStartDate,
        odEndDate: existing.odEndDate,
        approvedAt: now,
        ...(existing.facultyApproverName
          ? { facultyApprovedBy: existing.facultyApproverName }
          : existing.coordinatorVerifiedByName
            ? { facultyApprovedBy: existing.coordinatorVerifiedByName }
            : {}),
        hodApprovedBy: actor.name,
        institutionName: settings.institutionName,
      });

      tx.set(doc(db, 'publicVerifications', refCode), verificationDoc);
    } else if (input.nextStatus === 'rejected_by_hod') {
      patch.rejectionReason = cleanComments;
      firestoreUpdate.rejectionReason = cleanComments;

      if (existing.approvalRef) {
        tx.set(
          doc(db, 'publicVerifications', existing.approvalRef),
          {
            valid: false,
            status: 'rejected_by_hod',
          },
          { merge: true },
        );
      }
    } else if (input.nextStatus === 'partially_approved') {
      patch.partiallyApprovedAt = now;
      patch.completionStatus = 'pending';
      delete patch.rejectionReason;

      firestoreUpdate.partiallyApprovedAt = now;
      firestoreUpdate.completionStatus = 'pending';
      firestoreUpdate.rejectionReason = deleteField();

      if (existing.approvalRef) {
        tx.set(
          doc(db, 'publicVerifications', existing.approvalRef),
          {
            valid: false,
            status: 'partially_approved',
          },
          { merge: true },
        );
      }
    } else {
      // pending_faculty
      patch.completionStatus = 'pending';
      delete patch.rejectionReason;

      firestoreUpdate.completionStatus = 'pending';
      firestoreUpdate.rejectionReason = deleteField();

      if (existing.approvalRef) {
        tx.set(
          doc(db, 'publicVerifications', existing.approvalRef),
          {
            valid: false,
            status: 'pending_faculty',
          },
          { merge: true },
        );
      }
    }

    tx.update(reqRef, firestoreUpdate);

    const historyAction =
      input.nextStatus === 'approved'
        ? 'approved'
        : input.nextStatus === 'rejected_by_hod'
          ? 'rejected'
          : 'updated';

    const overrideComment = cleanComments
      ? `[HOD Override] ${cleanComments}`
      : `[HOD Override] Changed status from ${existing.status} to ${input.nextStatus}.`;

    tx.set(
      doc(collection(db, 'approvalHistory')),
      sanitizeFirestoreData({
        requestId: existing.id,
        studentId: existing.studentId,
        reviewerId: actor.uid,
        reviewerName: actor.name,
        reviewerRole: 'hod',
        action: historyAction,
        previousStatus: existing.status,
        newStatus: input.nextStatus,
        eventName: displayTitle,
        associatedStudents: [
          `${existing.studentSnapshot.name} (${existing.studentSnapshot.registerNumber})`,
        ],
        comments: overrideComment,
        timestamp: now,
      }),
    );

    const notifMeta: Record<
      HodOverrideTargetStatus,
      { title: string; message: string; type: AppNotification['type'] }
    > = {
      approved: {
        title: 'OD Approved by HOD',
        message: `${actor.name} (HOD) approved "${displayTitle}"${
          existing.approvalRef || patch.approvalRef
            ? ` (${patch.approvalRef ?? existing.approvalRef})`
            : ''
        }. Official Digital OD pass is ready.`,
        type: 'success',
      },
      rejected_by_hod: {
        title:
          existing.status === 'approved'
            ? 'OD Revoked / Rejected by HOD'
            : 'OD Rejected by HOD',
        message: `"${displayTitle}" was ${
          existing.status === 'approved' ? 'revoked' : 'rejected'
        } by ${actor.name} (HOD): ${cleanComments}`,
        type: 'error',
      },
      partially_approved: {
        title: 'OD Status Updated to Partially Approved (HOD)',
        message: `${actor.name} (HOD) updated "${displayTitle}" to Partially Approved${
          cleanComments ? `: ${cleanComments}` : '.'
        }`,
        type: 'info',
      },
      pending_faculty: {
        title: 'OD Returned to Pending Review (HOD)',
        message: `${actor.name} (HOD) returned "${displayTitle}" to Pending Approval${
          cleanComments ? `: ${cleanComments}` : '.'
        }`,
        type: 'warning',
      },
    };

    const notif = notifMeta[input.nextStatus];
    tx.set(doc(collection(db, 'notifications')), {
      userId: existing.studentId,
      requestId: existing.id,
      title: notif.title,
      message: notif.message,
      type: notif.type,
      isRead: false,
      createdAt: now,
    });

    const merged = { ...existing, ...patch };
    if (input.nextStatus !== 'rejected_by_hod') {
      delete merged.rejectionReason;
    }
    return merged;
  });
}

export async function firebaseDeleteOdRequest(
  actor: UserProfile,
  requestId: string,
): Promise<void> {
  const { db } = assertClients();

  if (!actor.isActive || actor.role !== 'hod') {
    throw new Error('Only an active Head of Department (HOD) can delete OD requests.');
  }

  const reqRef = doc(db, 'odRequests', requestId);

  await runTransaction(db, async (tx) => {
    const snap = await tx.get(reqRef);
    if (!snap.exists()) {
      throw new Error('OD request not found.');
    }
    const existing = snap.data() as OdRequest;
    if (existing.departmentId !== actor.departmentId) {
      throw new Error('Cannot delete an OD request from another department.');
    }

    tx.delete(reqRef);
    if (existing.approvalRef) {
      tx.delete(doc(db, 'publicVerifications', existing.approvalRef));
    }
  });
}

export function extractApprovalRefFromQr(rawText: string): string {
  const trimmed = rawText.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const parsed = JSON.parse(trimmed) as { approvalRef?: string; ref?: string };
      const embedded = parsed.approvalRef ?? parsed.ref;
      if (embedded) return embedded.trim().toUpperCase();
    } catch {
      // ignore invalid JSON
    }
  }
  try {
    if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
      const url = new URL(trimmed);
      const parts = url.pathname.split('/').filter(Boolean);
      const verifyIdx = parts.findIndex((p) => p.toLowerCase() === 'verify');
      if (verifyIdx !== -1 && parts[verifyIdx + 1]) {
        return decodeURIComponent(parts[verifyIdx + 1]!).trim().toUpperCase();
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

  const { db } = assertClients();
  const isStaff = Boolean(
    staffActor &&
      (staffActor.role === 'faculty' ||
        staffActor.role === 'hod' ||
        staffActor.role === 'lab_assistant'),
  );

  const snap = await getDoc(doc(db, 'publicVerifications', refCode));
  if (snap.exists()) {
    const pub = snap.data() as PublicVerificationResult;
    if (isStaff) {
      try {
        // Must include departmentId == BCA_DEPARTMENT.id to satisfy Firestore Security Rules
        const reqSnap = await getDocs(
          query(
            collection(db, 'odRequests'),
            where('departmentId', '==', BCA_DEPARTMENT.id),
            where('approvalRef', '==', refCode),
            limit(1),
          ),
        );
        if (!reqSnap.empty) {
          const reqDoc = reqSnap.docs[0]!;
          const data = reqDoc.data() as OdRequest;
          return {
            ...pub,
            requestId: reqDoc.id,
            odType: data.odType ?? pub.odType ?? 'event_participation',
            sportName: data.sportName ?? pub.sportName,
            representationLevel: data.representationLevel ?? pub.representationLevel,
            studentFullName: data.studentSnapshot.name,
          };
        }
      } catch {
        // Return verified public result even if enrichment lookup is constrained
      }
    }
    return pub;
  }

  if (isStaff) {
    try {
      // Scoped to BCA_DEPARTMENT.id to satisfy Firestore Security Rules for Faculty/HOD
      const byRef = await getDocs(
        query(
          collection(db, 'odRequests'),
          where('departmentId', '==', BCA_DEPARTMENT.id),
          where('approvalRef', '==', refCode),
          limit(1),
        ),
      );
      const rawIdCandidate = rawInput.trim();
      const matchedDoc = !byRef.empty
        ? byRef.docs[0]!
        : rawIdCandidate && !rawIdCandidate.includes('/')
          ? await getDoc(doc(db, 'odRequests', rawIdCandidate))
          : null;

      if (matchedDoc && matchedDoc.exists()) {
        const od = { ...(matchedDoc.data() as Omit<OdRequest, 'id'>), id: matchedDoc.id };
        const settings = await firebaseGetSystemSettings();
        return {
          valid: od.status === 'approved',
          requestId: od.id,
          approvalRef: od.approvalRef ?? od.id,
          status: od.status,
          odType: od.odType ?? 'event_participation',
          ...(od.sportName ? { sportName: od.sportName } : {}),
          ...(od.representationLevel ? { representationLevel: od.representationLevel } : {}),
          studentMaskedName: maskStudentName(od.studentSnapshot.name),
          studentFullName: od.studentSnapshot.name,
          registerNumber: od.studentSnapshot.registerNumber,
          departmentCode: od.studentSnapshot.departmentCode,
          eventName: od.activityName ?? od.workTitle ?? od.eventName,
          organizer:
            od.odType === 'internal_department_work'
              ? `Internal Work · ${od.assignedFacultyName ?? 'BCA Faculty'}`
              : od.odType === 'sports'
                ? `${od.sportName ?? 'Sports'} · ${od.organizerName ?? od.organizer}`
                : od.organizer,
          odStartDate: od.odStartDate,
          odEndDate: od.odEndDate,
          approvedAt: od.approvedAt,
          facultyApprovedBy: od.facultyApproverName,
          hodApprovedBy: od.hodApproverName,
          institutionName: settings.institutionName,
        };
      }
    } catch {
      return null;
    }
  }

  return null;
}

export async function firebaseListNotifications(userId: string): Promise<AppNotification[]> {
  const { db } = assertClients();
  const q = query(collection(db, 'notifications'), where('userId', '==', userId));
  const snap = await getDocs(q);
  return snap.docs
    .map((d) => ({ ...(d.data() as Omit<AppNotification, 'id'>), id: d.id }))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function firebaseSubscribeNotifications(
  userId: string,
  onData: (items: AppNotification[]) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  const clients = getFirebaseClients();
  if (!clients || !userId) return () => {};
  const q = query(collection(clients.db, 'notifications'), where('userId', '==', userId));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => ({ ...(d.data() as Omit<AppNotification, 'id'>), id: d.id }))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      onData(items);
    },
    (err) => {
      onError?.(err);
    },
  );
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

export async function firebaseListStaff(departmentId?: string): Promise<UserProfile[]> {
  return fetchStaffDirectory(departmentId);
}

export function firebaseSubscribeStaff(
  departmentId: string | undefined,
  onData: (users: UserProfile[]) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  return subscribeStaffDirectory(departmentId, onData, onError);
}

export async function firebaseListAllDepartmentUsers(departmentId?: string): Promise<UserProfile[]> {
  return fetchAllDepartmentUsers(departmentId);
}

export { firebaseUpdateRoleAllowlist, firebaseUpdateUserRoleAndPermissions };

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

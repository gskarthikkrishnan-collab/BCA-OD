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
  writeBatch,
} from 'firebase/firestore';
import { getFirebaseClients } from './config';
import {
  ensureDepartmentsInitialized,
  fetchFacultyDirectory,
  fetchStaffDirectory,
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

export async function firebaseListOdRequests(user: UserProfile): Promise<OdRequest[]> {
  const { db } = assertClients();
  const col = collection(db, 'odRequests');

  const q =
    user.role === 'student'
      ? query(col, where('studentId', '==', user.uid))
      : query(col, where('departmentId', '==', BCA_DEPARTMENT.id));

  const snap = await getDocs(q);
  const items = snap.docs.map((d) => ({ ...(d.data() as Omit<OdRequest, 'id'>), id: d.id }));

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

export async function firebaseGetOdRequest(id: string): Promise<OdRequest | null> {
  const { db } = assertClients();
  const snap = await getDoc(doc(db, 'odRequests', id));
  if (!snap.exists()) return null;
  return { ...(snap.data() as Omit<OdRequest, 'id'>), id: snap.id };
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
      completionStatus: cleanAttachments.length > 0 ? 'submitted' : 'pending',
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
  const settings = await firebaseGetSystemSettings();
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
          ? 'approved'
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

    if (nextStatus === 'approved') {
      const refCode =
        existing.approvalRef ??
        generateApprovalReference(existing.studentSnapshot.departmentCode || dept?.code || 'BCA');
      patch.approvedAt = now;
      patch.approvalRef = refCode;
      patch.verificationToken = `ver_${Math.random().toString(36).slice(2, 10)}`;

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
        ...(actor.role === 'faculty'
          ? { facultyApprovedBy: actor.name }
          : existing.facultyApproverName
            ? { facultyApprovedBy: existing.facultyApproverName }
            : existing.coordinatorVerifiedByName
              ? { facultyApprovedBy: existing.coordinatorVerifiedByName }
              : {}),
        ...(actor.role === 'hod' ? { hodApprovedBy: actor.name } : {}),
        institutionName: settings.institutionName,
      });
      tx.set(doc(db, 'publicVerifications', refCode), verificationDoc);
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
        ...(input.comments?.trim() ? { comments: input.comments.trim() } : {}),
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
          : nextStatus === 'pending_faculty'
            ? 'Sports Coordinator Verified'
            : `Request Declined (${actor.role === 'hod' ? 'HOD' : 'Staff'})`,
      message:
        nextStatus === 'approved'
          ? `${actor.name} approved your OD for "${displayTitle}" (${patch.approvalRef}).`
          : nextStatus === 'pending_faculty'
            ? `${actor.name} verified your Sports OD "${displayTitle}" for final approval.`
            : `"${displayTitle}" was declined: ${input.comments?.trim() ?? 'No reason provided.'}`,
      type: nextStatus === 'approved' ? 'success' : nextStatus === 'pending_faculty' ? 'info' : 'error',
      isRead: false,
      createdAt: now,
    });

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
  const now = new Date().toISOString();

  return runTransaction(db, async (tx) => {
    const snap = await tx.get(reqRef);
    if (!snap.exists()) {
      throw new Error('Sports OD request not found.');
    }
    const existing = { ...(snap.data() as Omit<OdRequest, 'id'>), id: snap.id };

    if (existing.studentId !== user.uid) {
      throw new Error('Only the submitting student can upload completion evidence.');
    }
    if (existing.odType !== 'sports' || existing.status !== 'approved') {
      throw new Error('Completion verification applies only to approved Sports OD requests.');
    }
    if (!existing.completionVerificationRequired) {
      throw new Error('Completion verification is not required for internal sports practice.');
    }

    const effectiveAvail = input.certificateAvailability ?? existing.certificateAvailability;
    const cleanAttachments = sanitizeFirestoreData(input.completionAttachments ?? []);

    if (effectiveAvail === 'yes' && cleanAttachments.length === 0) {
      throw new Error('Upload your participation certificate to complete verification.');
    }
    if (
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

    if (existing.sportsCoordinatorId) {
      tx.set(doc(collection(db, 'notifications')), {
        userId: existing.sportsCoordinatorId,
        requestId: existing.id,
        title: 'Sports Completion Evidence Submitted',
        message: `${user.name} submitted post-activity proof for "${existing.activityName ?? existing.eventName}".`,
        type: 'info',
        isRead: false,
        createdAt: now,
      });
    }

    return { ...existing, ...patch };
  });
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

    if (!actor.isActive || (actor.role !== 'faculty' && actor.role !== 'hod')) {
      throw new Error('Only authorized staff or HOD may verify completion.');
    }
    if (actor.uid === existing.studentId || actor.departmentId !== existing.departmentId) {
      throw new Error('You are not authorized to verify this student request.');
    }
    if (existing.odType !== 'sports' || existing.status !== 'approved') {
      throw new Error('Only approved Sports OD requests can be completion-verified.');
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
          ? 'Sports Participation Verified'
          : 'Sports Completion Proof Update Requested',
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

  const { db } = assertClients();
  const snap = await getDoc(doc(db, 'publicVerifications', refCode));
  if (snap.exists()) {
    const pub = snap.data() as PublicVerificationResult;
    if (staffActor && (staffActor.role === 'faculty' || staffActor.role === 'hod')) {
      const reqSnap = await getDocs(
        query(collection(db, 'odRequests'), where('approvalRef', '==', refCode), limit(1)),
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
    }
    return pub;
  }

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

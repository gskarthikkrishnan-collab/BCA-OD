import * as admin from 'firebase-admin';
import { onCall, onRequest, HttpsError } from 'firebase-functions/v2/https';
import { z } from 'zod';
import { assertServerTransitionAuthorized } from './stateMachine';
import { generateOfficialOdPdfBytes } from './pdfGenerator';
import {
  filterServerAuthorizedRecords,
  generateServerReportFile,
  type ServerReportQueryConfig,
  type ServerTemplateConfig,
} from './reportEngine';
import type { OdRequestRecord, OdStatus, UserRecord } from './types';

admin.initializeApp();
const db = admin.firestore();
const storage = admin.storage();

const INTERNAL_WORK_TYPES = [
  'Event Coordination',
  'Technical Work',
  'Lab Work',
  'Department Volunteering',
  'Documentation Work',
  'Event Preparation',
  'Faculty-Assigned Work',
  'Other Department Work',
] as const;

const EVENT_CATEGORIES = [
  'Hackathon',
  'Workshop',
  'Conference',
  'Symposium',
  'Competition',
  'Industrial Visit',
  'Research Seminar',
  'Sports / Cultural Academic',
] as const;

const SPORTS_ACTIVITY_TYPES = [
  'Sports Practice',
  'Sports Training / Coaching',
  'Inter-College Tournament',
  'Intra-College Sports',
  'District / State / National Tournament',
  'Athletics / Sports Meet',
  'Sports Selection / Trials',
  'Other Sports Activity',
] as const;

const SPORTS_LOCATIONS = [
  'inside_practice',
  'inside_event',
  'outside_practice',
  'outside_tournament',
] as const;

const REPRESENTATION_LEVELS = [
  'Department',
  'College',
  'Inter-College',
  'University',
  'District',
  'State',
  'National',
  'Other',
] as const;

const eventSubmitSchema = z.object({
  odType: z.literal('event_participation').optional(),
  eventName: z.string().trim().min(3).max(120),
  eventCategory: z.enum(EVENT_CATEGORIES),
  organizer: z.string().trim().min(2).max(120),
  venue: z.string().trim().min(2).max(120),
  eventStartDate: z.string().min(1),
  eventEndDate: z.string().min(1),
  startTime: z.string().min(1),
  endTime: z.string().min(1),
  description: z.string().trim().min(12).max(800),
  reason: z.string().trim().min(8).max(500),
  odStartDate: z.string().min(1),
  odEndDate: z.string().min(1),
  durationType: z.enum(['full_day', 'half_day_morning', 'half_day_afternoon', 'multi_day']),
  remarks: z.string().trim().max(400).optional(),
  attachments: z.array(z.any()).default([]),
});

const internalSubmitSchema = z.object({
  odType: z.literal('internal_department_work'),
  internalWorkType: z.enum(INTERNAL_WORK_TYPES),
  workTitle: z.string().trim().min(3).max(120),
  workDescription: z.string().trim().min(10).max(800),
  assignedFacultyId: z.string().trim().min(1),
  workLocation: z.string().trim().min(2).max(120),
  odStartDate: z.string().min(1),
  odEndDate: z.string().min(1),
  startTime: z.string().min(1),
  endTime: z.string().min(1),
  durationType: z.enum(['full_day', 'half_day_morning', 'half_day_afternoon', 'multi_day']),
  remarks: z.string().trim().max(400).optional(),
});

const sportsSubmitSchema = z
  .object({
    odType: z.literal('sports'),
    sportsActivityType: z.enum(SPORTS_ACTIVITY_TYPES),
    sportName: z.string().trim().min(2).max(60),
    activityName: z.string().trim().min(3).max(120),
    sportsLocationType: z.enum(SPORTS_LOCATIONS),
    organizerName: z.string().trim().min(2).max(120),
    venue: z.string().trim().min(2).max(120),
    eventStartDate: z.string().min(1),
    eventEndDate: z.string().min(1),
    startTime: z.string().min(1),
    endTime: z.string().min(1),
    odStartDate: z.string().min(1),
    odEndDate: z.string().min(1),
    durationType: z.enum(['full_day', 'half_day_morning', 'half_day_afternoon', 'multi_day']),
    reason: z.string().trim().min(8).max(500),
    participationType: z.enum(['individual', 'team']),
    teamName: z.string().trim().max(100).optional(),
    teamCaptain: z.string().trim().max(80).optional(),
    teamCategory: z.string().trim().max(60).optional(),
    teamMemberIds: z.array(z.string().trim()).max(30).optional(),
    representationLevel: z.enum(REPRESENTATION_LEVELS),
    sportsCoordinatorId: z.string().trim().min(1),
    coachName: z.string().trim().max(80).optional(),
    organizingAuthority: z.string().trim().max(120).optional(),
    certificateAvailability: z.enum(['yes', 'no', 'not_sure']).optional(),
    remarks: z.string().trim().max(400).optional(),
    attachments: z.array(z.any()).default([]),
  })
  .refine(
    (v) => v.participationType !== 'team' || (v.teamName && v.teamName.trim().length >= 2),
    { message: 'Team name is required for team participation.' },
  )
  .refine(
    (v) =>
      v.sportsLocationType !== 'outside_tournament' ||
      Boolean(v.certificateAvailability),
    { message: 'Certificate availability is required for external tournaments.' },
  );

const submitSchema = z.union([internalSubmitSchema, sportsSubmitSchema, eventSubmitSchema]);

async function requireUser(uid?: string): Promise<UserRecord> {
  if (!uid) throw new HttpsError('unauthenticated', 'Authentication is required.');
  const snap = await db.collection('users').doc(uid).get();
  if (!snap.exists) throw new HttpsError('permission-denied', 'Account profile not found.');
  const data = snap.data() as Omit<UserRecord, 'uid'>;
  if (!data.isActive) throw new HttpsError('permission-denied', 'Account is deactivated.');
  return { ...data, uid: snap.id };
}

export const submitOdRequest = onCall(async (request) => {
  const user = await requireUser(request.auth?.uid);
  if (user.role !== 'student') {
    throw new HttpsError('permission-denied', 'Only students can submit OD requests.');
  }

  const parsed = submitSchema.safeParse(request.data);
  if (!parsed.success) {
    throw new HttpsError('invalid-argument', parsed.error.issues[0]?.message ?? 'Invalid OD payload.');
  }

  const now = new Date().toISOString();
  const reqRef = db.collection('odRequests').doc();
  const deptSnap = await db.collection('departments').doc(user.departmentId).get();
  const dept = deptSnap.exists ? (deptSnap.data() as { code: string; name: string }) : null;
  const settingsSnap = await db.collection('systemSettings').doc('global').get();
  const sportsRequireCoord =
    (settingsSnap.data() as { sportsRequireCoordinatorStage?: boolean } | undefined)
      ?.sportsRequireCoordinatorStage ?? false;

  const studentSnapshot = {
    uid: user.uid,
    name: user.name,
    registerNumber: user.registerNumber ?? 'UNASSIGNED',
    email: user.email,
    departmentId: user.departmentId,
    departmentCode: dept?.code ?? user.departmentCode ?? 'BCA',
    departmentName: dept?.name ?? user.departmentName ?? 'Bachelor of Computer Applications',
    year: user.year ?? 1,
    section: user.section ?? 'A',
    classAdvisorId: user.classAdvisorId ?? '',
  };

  let newReq: OdRequestRecord;
  let notifyRecipientIds: string[] = [];

  if (parsed.data.odType === 'internal_department_work') {
    const facSnap = await db.collection('users').doc(parsed.data.assignedFacultyId).get();
    if (!facSnap.exists) {
      throw new HttpsError('invalid-argument', 'Assigned faculty account does not exist.');
    }
    const faculty = facSnap.data() as Omit<UserRecord, 'uid'>;
    if (
      !faculty.isActive ||
      (faculty.role !== 'faculty' && faculty.role !== 'hod') ||
      faculty.departmentId !== user.departmentId
    ) {
      throw new HttpsError(
        'invalid-argument',
        'Assigned member must be an active department faculty or HOD account.',
      );
    }

    const data = parsed.data;
    newReq = {
      id: reqRef.id,
      studentId: user.uid,
      studentSnapshot,
      departmentId: user.departmentId,
      odType: 'internal_department_work',
      internalWorkType: data.internalWorkType,
      workTitle: data.workTitle,
      workDescription: data.workDescription,
      assignedFacultyId: facSnap.id,
      assignedFacultyName: faculty.name,
      workLocation: data.workLocation,
      proofRequired: false,
      completionVerificationRequired: false,
      completionStatus: 'not_required',
      eventName: data.workTitle,
      eventCategory: data.internalWorkType,
      organizer: `Dept Work · ${faculty.name}`,
      venue: data.workLocation,
      eventStartDate: data.odStartDate,
      eventEndDate: data.odEndDate,
      startTime: data.startTime,
      endTime: data.endTime,
      reason: data.workDescription,
      description: data.workDescription,
      odStartDate: data.odStartDate,
      odEndDate: data.odEndDate,
      durationType: data.durationType,
      remarks: data.remarks,
      attachments: [],
      attachmentPaths: [],
      status: 'pending_faculty',
      submittedAt: now,
      createdAt: now,
      updatedAt: now,
    };
    notifyRecipientIds = [facSnap.id];
  } else if (parsed.data.odType === 'sports') {
    const data = parsed.data;
    const coordSnap = await db.collection('users').doc(data.sportsCoordinatorId).get();
    if (!coordSnap.exists) {
      throw new HttpsError('invalid-argument', 'Assigned PED / Sports Coordinator does not exist.');
    }
    const coordinator = coordSnap.data() as Omit<UserRecord, 'uid'>;
    if (
      !coordinator.isActive ||
      (coordinator.role !== 'faculty' && coordinator.role !== 'hod') ||
      coordinator.departmentId !== user.departmentId
    ) {
      throw new HttpsError('invalid-argument', 'Sports Coordinator must be an active staff account.');
    }

    const isPractice = data.sportsLocationType === 'inside_practice';
    const isInternalEvent = data.sportsLocationType === 'inside_event';
    const isOutsideTournament = data.sportsLocationType === 'outside_tournament';
    const proofRequired = isOutsideTournament;
    const completionVerificationRequired = !isPractice && !isInternalEvent;
    const completionStatus = completionVerificationRequired ? 'pending' : 'not_required';
    const atts = isPractice ? [] : data.attachments ?? [];

    newReq = {
      id: reqRef.id,
      studentId: user.uid,
      studentSnapshot,
      departmentId: user.departmentId,
      odType: 'sports',
      sportsActivityType: data.sportsActivityType,
      sportName: data.sportName,
      activityName: data.activityName,
      sportsLocationType: data.sportsLocationType,
      representationLevel: data.representationLevel,
      participationType: data.participationType,
      ...(data.participationType === 'team' && data.teamName ? { teamName: data.teamName } : {}),
      ...(data.participationType === 'team' && data.teamCaptain ? { teamCaptain: data.teamCaptain } : {}),
      ...(data.participationType === 'team' && data.teamCategory ? { teamCategory: data.teamCategory } : {}),
      ...(data.participationType === 'team' && data.teamMemberIds?.length
        ? { teamMemberIds: data.teamMemberIds }
        : {}),
      sportsCoordinatorId: coordSnap.id,
      sportsCoordinatorName: coordinator.name,
      ...(data.coachName ? { coachName: data.coachName } : {}),
      organizerName: data.organizerName,
      ...(data.organizingAuthority ? { organizingAuthority: data.organizingAuthority } : {}),
      ...((isOutsideTournament || data.sportsLocationType === 'outside_practice') && data.certificateAvailability
        ? { certificateAvailability: data.certificateAvailability }
        : {}),
      proofRequired,
      completionVerificationRequired,
      completionStatus,
      eventName: data.activityName,
      eventCategory: data.sportsActivityType,
      organizer: data.organizerName,
      venue: data.venue,
      eventStartDate: data.eventStartDate,
      eventEndDate: data.eventEndDate,
      startTime: data.startTime,
      endTime: data.endTime,
      description: `${data.sportName} · ${data.activityName} (${data.representationLevel})`,
      reason: data.reason,
      odStartDate: data.odStartDate,
      odEndDate: data.odEndDate,
      durationType: data.durationType,
      remarks: data.remarks,
      attachments: atts,
      attachmentPaths: atts.map((a: { storagePath?: string }) => a.storagePath ?? ''),
      status: sportsRequireCoord ? 'pending_coordinator' : 'pending_faculty',
      submittedAt: now,
      createdAt: now,
      updatedAt: now,
    };
    notifyRecipientIds = [coordSnap.id];
    if (user.classAdvisorId && user.classAdvisorId !== coordSnap.id) {
      notifyRecipientIds.push(user.classAdvisorId);
    }
  } else {
    const data = parsed.data;
    const atts = data.attachments ?? [];
    newReq = {
      id: reqRef.id,
      studentId: user.uid,
      studentSnapshot,
      departmentId: user.departmentId,
      odType: 'event_participation',
      proofRequired: true,
      completionVerificationRequired: true,
      completionStatus: 'pending',
      eventName: data.eventName,
      eventCategory: data.eventCategory,
      organizer: data.organizer,
      venue: data.venue,
      eventStartDate: data.eventStartDate,
      eventEndDate: data.eventEndDate,
      startTime: data.startTime,
      endTime: data.endTime,
      description: data.description,
      reason: data.reason,
      odStartDate: data.odStartDate,
      odEndDate: data.odEndDate,
      durationType: data.durationType,
      remarks: data.remarks,
      attachments: atts,
      attachmentPaths: atts.map((a: { storagePath?: string }) => a.storagePath ?? ''),
      status: 'pending_faculty',
      submittedAt: now,
      createdAt: now,
      updatedAt: now,
    };
    if (user.classAdvisorId) notifyRecipientIds = [user.classAdvisorId];
  }

  await db.runTransaction(async (tx) => {
    tx.set(reqRef, newReq);
    tx.set(db.collection('approvalHistory').doc(), {
      requestId: reqRef.id,
      reviewerId: user.uid,
      reviewerName: user.name,
      reviewerRole: 'student',
      action: 'submitted',
      previousStatus: 'draft',
      newStatus: newReq.status,
      timestamp: now,
    });
    for (const recipientId of notifyRecipientIds) {
      tx.set(db.collection('notifications').doc(), {
        userId: recipientId,
        requestId: reqRef.id,
        title:
          newReq.odType === 'sports'
            ? 'New Sports OD Awaiting Verification'
            : newReq.odType === 'internal_department_work'
              ? 'New Internal Department Work OD'
              : 'New OD Request Awaiting Review',
        message: `${user.name} (${newReq.studentSnapshot.registerNumber}) submitted ${newReq.activityName ?? newReq.workTitle ?? newReq.eventName}.`,
        type: 'warning',
        isRead: false,
        createdAt: now,
      });
    }
  });

  return { request: newReq };
});

export const reviewOdRequest = onCall(async (request) => {
  const actor = await requireUser(request.auth?.uid);
  const { requestId, decision, comments } = (request.data ?? {}) as {
    requestId?: string;
    decision?: 'approve' | 'reject';
    comments?: string;
  };

  if (!requestId || (decision !== 'approve' && decision !== 'reject')) {
    throw new HttpsError('invalid-argument', 'requestId and valid decision are required.');
  }

  const reqRef = db.collection('odRequests').doc(requestId);
  const now = new Date().toISOString();

  const updated = await db.runTransaction(async (tx) => {
    const snap = await tx.get(reqRef);
    if (!snap.exists) {
      throw new HttpsError('not-found', 'OD request not found.');
    }
    const existing = { ...(snap.data() as Omit<OdRequestRecord, 'id'>), id: snap.id };

    if (
      existing.status !== 'pending_coordinator' &&
      existing.status !== 'pending_faculty' &&
      existing.status !== 'pending_hod'
    ) {
      throw new HttpsError('failed-precondition', `Request cannot be reviewed in state ${existing.status}.`);
    }

    const nextStatus: OdStatus =
      decision === 'reject'
        ? actor.role === 'hod'
          ? 'rejected_by_hod'
          : 'rejected_by_faculty'
        : existing.status === 'pending_coordinator'
          ? 'pending_faculty'
          : 'partially_approved';

    assertServerTransitionAuthorized(existing, actor, nextStatus, comments);

    const trimmedComments = comments?.trim();
    const patch: Partial<OdRequestRecord> = {
      status: nextStatus,
      updatedAt: now,
    };

    if (existing.status === 'pending_coordinator') {
      patch.coordinatorVerifiedBy = actor.uid;
      patch.coordinatorVerifiedByName = actor.name;
      patch.coordinatorComments = trimmedComments;
      patch.coordinatorVerifiedAt = now;
    } else if (actor.role === 'hod') {
      patch.hodApproverId = actor.uid;
      patch.hodApproverName = actor.name;
      patch.hodComments = trimmedComments;
      patch.hodReviewedAt = now;
    } else {
      patch.facultyApproverId = actor.uid;
      patch.facultyApproverName = actor.name;
      patch.facultyComments = trimmedComments;
      patch.facultyReviewedAt = now;
    }

    const displayTitle = existing.activityName ?? existing.workTitle ?? existing.eventName;

    if (nextStatus === 'partially_approved') {
      patch.partiallyApprovedAt = now;
      patch.completionStatus = 'pending';
    } else if (decision === 'reject') {
      patch.rejectionReason = trimmedComments;
    }

    tx.update(reqRef, patch);
    tx.set(db.collection('approvalHistory').doc(), {
      requestId: existing.id,
      reviewerId: actor.uid,
      reviewerName: actor.name,
      reviewerRole: actor.role,
      action:
        decision === 'reject'
          ? 'rejected'
          : existing.status === 'pending_coordinator'
            ? 'coordinator_verified'
            : 'approved',
      previousStatus: existing.status,
      newStatus: nextStatus,
      comments: trimmedComments,
      timestamp: now,
    });

    tx.set(db.collection('notifications').doc(), {
      userId: existing.studentId,
      requestId: existing.id,
      title:
        nextStatus === 'partially_approved'
          ? 'OD Partially Approved · Awaiting Event Completion'
          : nextStatus === 'pending_faculty'
            ? 'Sports Coordinator Verified'
            : 'OD Request Declined',
      message:
        nextStatus === 'partially_approved'
          ? `${actor.name} granted initial approval for "${displayTitle}". Awaiting Event Completion Confirmation.`
          : nextStatus === 'pending_faculty'
            ? `${actor.name} verified "${displayTitle}" for approval.`
            : `"${displayTitle}" was declined: ${trimmedComments ?? ''}`,
      type:
        nextStatus === 'partially_approved' || nextStatus === 'pending_faculty'
          ? 'info'
          : 'error',
      isRead: false,
      createdAt: now,
    });

    return { ...existing, ...patch };
  });

  return { request: updated };
});

export const generateOdDocument = onCall(async (request) => {
  const actor = await requireUser(request.auth?.uid);
  const { requestId } = (request.data ?? {}) as { requestId?: string };
  if (!requestId) throw new HttpsError('invalid-argument', 'requestId is required.');

  const snap = await db.collection('odRequests').doc(requestId).get();
  if (!snap.exists) throw new HttpsError('not-found', 'OD request not found.');
  const od = { ...(snap.data() as Omit<OdRequestRecord, 'id'>), id: snap.id };

  const authorized =
    actor.uid === od.studentId ||
    actor.uid === od.assignedFacultyId ||
    actor.uid === od.sportsCoordinatorId ||
    actor.uid === od.studentSnapshot.classAdvisorId ||
    (actor.role === 'faculty' && actor.departmentId === od.departmentId) ||
    (actor.role === 'lab_assistant' && actor.departmentId === od.departmentId) ||
    (actor.role === 'hod' && actor.departmentId === od.departmentId);

  if (!authorized) {
    throw new HttpsError('permission-denied', 'Not authorized to download this OD pass.');
  }
  if (od.status !== 'approved' || !od.approvalRef) {
    throw new HttpsError('failed-precondition', 'OD document is available only after approval.');
  }

  const settingsSnap = await db.collection('systemSettings').doc('global').get();
  const institutionName =
    (settingsSnap.data() as { institutionName?: string } | undefined)?.institutionName ??
    'Alpha Group of Institutions';

  const verifyOrigin = process.env.HOSTING_ORIGIN ?? 'https://digital-od.web.app';
  const pdfBytes = await generateOfficialOdPdfBytes(od, institutionName, verifyOrigin);

  const storagePath = `od-documents/${od.id}.pdf`;
  const file = storage.bucket().file(storagePath);
  await file.save(Buffer.from(pdfBytes), {
    contentType: 'application/pdf',
    metadata: { cacheControl: 'private, max-age=3600' },
  });
  await snap.ref.update({ pdfStoragePath: storagePath });

  return {
    base64Pdf: Buffer.from(pdfBytes).toString('base64'),
  };
});

export const verifyOdPublic = onCall(async (request) => {
  const { approvalRef } = (request.data ?? {}) as { approvalRef?: string };
  if (!approvalRef) return null;
  const docSnap = await db.collection('publicVerifications').doc(approvalRef.trim().toUpperCase()).get();
  return docSnap.exists ? docSnap.data() : null;
});

export const verifyOdDocument = onRequest({ cors: true }, async (req, res) => {
  const ref = String(req.query.ref ?? '').trim().toUpperCase();
  if (!ref) {
    res.status(400).json({ error: 'Missing ref parameter' });
    return;
  }
  const snap = await db.collection('publicVerifications').doc(ref).get();
  if (!snap.exists) {
    res.status(404).json({ valid: false });
    return;
  }
  res.json(snap.data());
});

const generateReportInputSchema = z.object({
  config: z.any(),
  template: z.any(),
  isBlank: z.boolean().default(false),
});

export const generateCustomReport = onCall(async (request) => {
  const actor = await requireUser(request.auth?.uid);
  const parsed = generateReportInputSchema.safeParse(request.data);
  if (!parsed.success) {
    throw new HttpsError('invalid-argument', 'Invalid report generation parameters.');
  }

  const config = parsed.data.config as ServerReportQueryConfig;
  const template = parsed.data.template as ServerTemplateConfig;
  const isBlank = parsed.data.isBlank;

  if (actor.role === 'student') {
    if (config.dataset === 'class_department_stats') {
      throw new HttpsError('permission-denied', 'Statistical reports are restricted to staff.');
    }
    if (
      config.scope.mode !== 'self' &&
      !(config.scope.mode === 'single_student' && config.scope.studentId === actor.uid)
    ) {
      throw new HttpsError('permission-denied', 'Students may only export their own OD records.');
    }
    if (!template.studentAllowed) {
      throw new HttpsError('permission-denied', 'Template is restricted to staff and HOD.');
    }
  } else {
    if (config.scope.departmentId && config.scope.departmentId !== actor.departmentId) {
      throw new HttpsError('permission-denied', 'Cross-department reporting is prohibited.');
    }
    if (actor.role === 'faculty' && config.scope.mode === 'entire_department') {
      throw new HttpsError('permission-denied', 'Entire department reports require HOD access.');
    }
  }

  let matched: OdRequestRecord[] = [];
  if (!isBlank) {
    const q =
      actor.role === 'student'
        ? db.collection('odRequests').where('studentId', '==', actor.uid)
        : db.collection('odRequests').where('departmentId', '==', actor.departmentId);
    const snap = await q.get();
    const raw = snap.docs.map((d) => ({ ...(d.data() as Omit<OdRequestRecord, 'id'>), id: d.id }));
    matched = filterServerAuthorizedRecords(actor, raw, config);
  }

  const generated = await generateServerReportFile({
    actor,
    records: matched,
    config,
    template,
    isBlank,
  });

  const exportId = `exp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const now = new Date();
  const expiresAtDate = new Date(now.getTime() + 15 * 60 * 1000);
  let downloadUrl: string | undefined;
  try {
    const file = storage.bucket().file(`report-exports/${actor.uid}/${generated.fileName}`);
    await file.save(Buffer.from(generated.bytes), { contentType: generated.mimeType });
    const [signed] = await file.getSignedUrl({ action: 'read', expires: expiresAtDate });
    downloadUrl = signed;
  } catch {
    downloadUrl = undefined;
  }

  await db.collection('reportExports').doc(exportId).set({
    id: exportId,
    actorId: actor.uid,
    actorName: actor.name,
    actorRole: actor.role,
    departmentId: actor.departmentId,
    dataset: config.dataset,
    scopeMode: config.scope.mode,
    format: config.format,
    exportType: isBlank ? 'blank_template' : 'populated',
    templateId: template.id,
    templateName: template.name,
    recordCount: matched.length,
    fileName: generated.fileName,
    executionMode: 'cloud_function',
    createdAt: now.toISOString(),
    expiresAt: expiresAtDate.toISOString(),
  });

  return {
    downloadUrl,
    base64Data: downloadUrl ? undefined : Buffer.from(generated.bytes).toString('base64'),
    fileName: generated.fileName,
    mimeType: generated.mimeType,
    isZip: generated.isZip,
    rowCount: matched.length,
    groupCount: 1,
    warnings: [],
  };
});

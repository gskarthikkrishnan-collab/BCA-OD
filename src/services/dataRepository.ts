import { isFirebaseConfigured } from './firebase/config';
import {
  firebaseCompleteOdRequests,
  firebaseDeleteOdRequest,
  firebaseGetApprovalHistory,
  firebaseGetOdRequest,
  firebaseGetSystemSettings,
  firebaseHodOverrideOdStatus,
  firebaseListAllDepartmentUsers,
  firebaseListDepartments,
  firebaseListFaculty,
  firebaseListNotifications,
  firebaseListOdRequests,
  firebaseListStaff,
  firebaseMarkNotificationRead,
  firebaseReviewOdRequest,
  firebaseSubmitCompletionEvidence,
  firebaseSubmitOdRequest,
  firebaseSubscribeApprovalHistory,
  firebaseSubscribeNotifications,
  firebaseSubscribeOdRequest,
  firebaseSubscribeOdRequests,
  firebaseSubscribeStaff,
  firebaseUpdateRoleAllowlist,
  firebaseUpdateUserRoleAndPermissions,
  firebaseVerifyCompletionEvidence,
  firebaseVerifyOdRef,
  type CompleteOdRequestsInput,
  type HodOverrideTargetStatus,
} from './firebase/odService';
import { uploadDocumentToCloudinary } from './cloudinary/uploadService';
import { buildClientPreviewOdPdf, triggerPdfDownload } from '@/lib/pdfDocument';
import type {
  AppNotification,
  ApprovalHistoryEntry,
  AttachmentRecord,
  CertificateAvailability,
  Department,
  NewOdFormPayload,
  OdRequest,
  PublicVerificationResult,
  SportsResultType,
  SystemSettings,
  UserProfile,
  UserRole,
} from '@/types/domain';

function assertFirebaseReady() {
  if (!isFirebaseConfigured) {
    throw new Error('Firebase credentials are not configured in .env.');
  }
}

export const dataRepository = {
  async listOdRequests(user: UserProfile): Promise<OdRequest[]> {
    assertFirebaseReady();
    return firebaseListOdRequests(user);
  },

  subscribeOdRequests(
    user: UserProfile,
    onData: (items: OdRequest[]) => void,
    onError?: (err: Error) => void,
  ): () => void {
    if (!isFirebaseConfigured) return () => {};
    return firebaseSubscribeOdRequests(user, onData, onError);
  },

  async getOdRequest(id: string): Promise<OdRequest | null> {
    assertFirebaseReady();
    return firebaseGetOdRequest(id);
  },

  subscribeOdRequest(
    id: string,
    onData: (req: OdRequest | null) => void,
    onError?: (err: Error) => void,
  ): () => void {
    if (!isFirebaseConfigured) return () => {};
    return firebaseSubscribeOdRequest(id, onData, onError);
  },

  async getApprovalHistory(
    requestId: string,
    user?: UserProfile | null,
  ): Promise<ApprovalHistoryEntry[]> {
    assertFirebaseReady();
    return firebaseGetApprovalHistory(requestId, user);
  },

  subscribeApprovalHistory(
    requestId: string,
    user: UserProfile | null | undefined,
    onData: (entries: ApprovalHistoryEntry[]) => void,
    onError?: (err: Error) => void,
  ): () => void {
    if (!isFirebaseConfigured || !user) return () => {};
    return firebaseSubscribeApprovalHistory(requestId, user, onData, onError);
  },

  async uploadAttachment(
    file: File,
    studentId: string,
    draftRequestId: string,
    docType: AttachmentRecord['type'],
    onProgress?: (percent: number) => void,
    maxSizeMb = 5,
  ): Promise<AttachmentRecord> {
    return uploadDocumentToCloudinary(
      file,
      studentId,
      draftRequestId,
      docType,
      onProgress,
      maxSizeMb,
    );
  },

  async submitOdRequest(
    user: UserProfile,
    payload: NewOdFormPayload,
    draftIdToSubmit?: string,
  ): Promise<OdRequest> {
    assertFirebaseReady();
    return firebaseSubmitOdRequest(user, payload, draftIdToSubmit);
  },

  async reviewOdRequest(
    actor: UserProfile,
    requestId: string,
    decision: 'approve' | 'reject',
    comments?: string,
  ): Promise<OdRequest> {
    assertFirebaseReady();
    return firebaseReviewOdRequest(actor, { requestId, decision, comments });
  },

  async hodOverrideOdStatus(
    actor: UserProfile,
    requestId: string,
    nextStatus: HodOverrideTargetStatus,
    comments?: string,
  ): Promise<OdRequest> {
    assertFirebaseReady();
    return firebaseHodOverrideOdStatus(actor, { requestId, nextStatus, comments });
  },

  async deleteOdRequest(actor: UserProfile, requestId: string): Promise<void> {
    assertFirebaseReady();
    return firebaseDeleteOdRequest(actor, requestId);
  },

  async submitSportsCompletion(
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
    assertFirebaseReady();
    return firebaseSubmitCompletionEvidence(user, input);
  },

  async completeOdRequests(
    actor: UserProfile,
    input: CompleteOdRequestsInput,
  ): Promise<OdRequest[]> {
    assertFirebaseReady();
    return firebaseCompleteOdRequests(actor, input);
  },

  async verifySportsCompletion(
    actor: UserProfile,
    input: {
      requestId: string;
      decision: 'verify' | 'request_update';
      notes?: string;
    },
  ): Promise<OdRequest> {
    assertFirebaseReady();
    return firebaseVerifyCompletionEvidence(actor, input);
  },

  async downloadApprovedOdPdf(request: OdRequest): Promise<void> {
    assertFirebaseReady();
    if (request.status !== 'approved') {
      throw new Error('Official OD PDF is only available once HOD approval is complete.');
    }

    const settings = await firebaseGetSystemSettings();
    const pdfBytes = await buildClientPreviewOdPdf(request, settings.institutionName);
    triggerPdfDownload(pdfBytes, `${request.approvalRef ?? request.id}.pdf`);
  },

  async verifyOdDocument(
    refCode: string,
    staffActor?: UserProfile | null,
  ): Promise<PublicVerificationResult | null> {
    assertFirebaseReady();
    return firebaseVerifyOdRef(refCode, staffActor);
  },

  async listNotifications(userId: string): Promise<AppNotification[]> {
    assertFirebaseReady();
    return firebaseListNotifications(userId);
  },

  subscribeNotifications(
    userId: string,
    onData: (items: AppNotification[]) => void,
    onError?: (err: Error) => void,
  ): () => void {
    if (!isFirebaseConfigured || !userId) return () => {};
    return firebaseSubscribeNotifications(userId, onData, onError);
  },

  async markNotificationRead(notificationId: string): Promise<void> {
    assertFirebaseReady();
    return firebaseMarkNotificationRead(notificationId);
  },

  async markAllNotificationsRead(userId: string): Promise<void> {
    assertFirebaseReady();
    const items = await firebaseListNotifications(userId);
    await Promise.all(
      items.filter((i) => !i.isRead).map((i) => firebaseMarkNotificationRead(i.id)),
    );
  },

  async listDepartments(): Promise<Department[]> {
    assertFirebaseReady();
    return firebaseListDepartments();
  },

  async listFaculty(departmentId?: string): Promise<UserProfile[]> {
    assertFirebaseReady();
    return firebaseListFaculty(departmentId);
  },

  async listStaff(departmentId?: string): Promise<UserProfile[]> {
    assertFirebaseReady();
    return firebaseListStaff(departmentId);
  },

  subscribeStaff(
    departmentId: string | undefined,
    onData: (users: UserProfile[]) => void,
    onError?: (err: Error) => void,
  ): () => void {
    if (!isFirebaseConfigured) return () => {};
    return firebaseSubscribeStaff(departmentId, onData, onError);
  },

  async getSystemSettings(): Promise<SystemSettings> {
    return firebaseGetSystemSettings();
  },

  async listAllDepartmentUsers(departmentId?: string): Promise<UserProfile[]> {
    assertFirebaseReady();
    return firebaseListAllDepartmentUsers(departmentId);
  },

  async updateRoleAllowlist(input: {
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
    assertFirebaseReady();
    return firebaseUpdateRoleAllowlist(input);
  },

  async updateUserRoleAndPermissions(input: {
    uid?: string;
    email: string;
    role?: UserRole;
    canApprove?: boolean;
  }): Promise<void> {
    assertFirebaseReady();
    return firebaseUpdateUserRoleAndPermissions(input);
  },
};

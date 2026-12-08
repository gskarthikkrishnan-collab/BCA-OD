import { isFirebaseConfigured } from './firebase/config';
import {
  firebaseGetApprovalHistory,
  firebaseGetOdRequest,
  firebaseGetSystemSettings,
  firebaseListDepartments,
  firebaseListFaculty,
  firebaseListNotifications,
  firebaseListOdRequests,
  firebaseListStaff,
  firebaseMarkNotificationRead,
  firebaseReviewOdRequest,
  firebaseSubmitOdRequest,
  firebaseSubmitSportsCompletion,
  firebaseVerifyOdRef,
  firebaseVerifySportsCompletion,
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

  async getOdRequest(id: string): Promise<OdRequest | null> {
    assertFirebaseReady();
    return firebaseGetOdRequest(id);
  },

  async getApprovalHistory(
    requestId: string,
    user?: UserProfile | null,
  ): Promise<ApprovalHistoryEntry[]> {
    assertFirebaseReady();
    return firebaseGetApprovalHistory(requestId, user);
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
    return firebaseSubmitSportsCompletion(user, input);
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
    return firebaseVerifySportsCompletion(actor, input);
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

  async getSystemSettings(): Promise<SystemSettings> {
    return firebaseGetSystemSettings();
  },
};

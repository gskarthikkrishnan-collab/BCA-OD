export type UserRole = 'student' | 'faculty' | 'hod';

export type OdStatus =
  | 'draft'
  | 'pending_faculty'
  | 'pending_hod'
  | 'approved'
  | 'rejected_by_faculty'
  | 'rejected_by_hod';

export type DurationType = 'full_day' | 'half_day_morning' | 'half_day_afternoon' | 'multi_day';

export type EventCategory =
  | 'Hackathon'
  | 'Workshop'
  | 'Conference'
  | 'Symposium'
  | 'Competition'
  | 'Industrial Visit'
  | 'Research Seminar'
  | 'Sports / Cultural Academic';

export interface Department {
  id: string;
  name: string;
  code: string;
  hodId?: string;
  academicYears: string[];
  sections: string[];
  createdAt: string;
}

export interface UserProfile {
  uid: string;
  name: string;
  email: string;
  registerNumber?: string;
  role: UserRole;
  departmentId: string;
  departmentCode?: string;
  departmentName?: string;
  year?: number;
  section?: string;
  classAdvisorId?: string;
  photoURL?: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CompleteProfileInput {
  name: string;
  departmentId: string;
  registerNumber: string;
  year?: number;
  section?: string;
  classAdvisorId?: string;
}

export interface StudentSnapshot {
  uid: string;
  name: string;
  registerNumber: string;
  email: string;
  departmentId: string;
  departmentCode: string;
  departmentName: string;
  year: number;
  section: string;
  classAdvisorId: string;
  classAdvisorName?: string;
}

export interface AttachmentRecord {
  id: string;
  name: string;
  type: 'invitation' | 'registration' | 'other';
  mimeType: string;
  sizeBytes: number;
  storagePath: string;
  downloadUrl?: string;
  previewDataUrl?: string;
  uploadedAt: string;
}

export interface OdRequest {
  id: string;
  approvalRef?: string;
  verificationToken?: string;
  studentId: string;
  studentSnapshot: StudentSnapshot;
  departmentId: string;
  eventName: string;
  eventCategory: EventCategory;
  organizer: string;
  venue: string;
  eventStartDate: string;
  eventEndDate: string;
  startTime: string;
  endTime: string;
  reason: string;
  odStartDate: string;
  odEndDate: string;
  durationType: DurationType;
  description: string;
  remarks?: string;
  attachments: AttachmentRecord[];
  attachmentPaths: string[];
  status: OdStatus;
  facultyApproverId?: string;
  facultyApproverName?: string;
  hodApproverId?: string;
  hodApproverName?: string;
  facultyComments?: string;
  hodComments?: string;
  submittedAt?: string;
  facultyReviewedAt?: string;
  hodReviewedAt?: string;
  approvedAt?: string;
  rejectionReason?: string;
  pdfStoragePath?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ApprovalHistoryEntry {
  id: string;
  requestId: string;
  reviewerId: string;
  reviewerName: string;
  reviewerRole: UserRole;
  action: 'submitted' | 'approved' | 'rejected' | 'updated' | 'draft_saved';
  previousStatus: OdStatus | null;
  newStatus: OdStatus;
  comments?: string;
  timestamp: string;
}

export interface AppNotification {
  id: string;
  userId: string;
  requestId?: string;
  title: string;
  message: string;
  type: 'info' | 'success' | 'warning' | 'error';
  isRead: boolean;
  createdAt: string;
}

export interface SystemSettings {
  institutionName: string;
  institutionSubtitle: string;
  requireHodApproval: boolean;
  maxUploadSizeMb: number;
  maxOdDaysPerSemester: number;
  permittedCategories: EventCategory[];
  activeAcademicYear: string;
  autoNotifyEmail: boolean;
  updatedAt: string;
}

export interface PublicVerificationResult {
  valid: boolean;
  requestId?: string;
  approvalRef: string;
  status: OdStatus;
  studentMaskedName: string;
  studentFullName?: string;
  registerNumber: string;
  departmentCode: string;
  eventName: string;
  organizer: string;
  odStartDate: string;
  odEndDate: string;
  approvedAt?: string;
  facultyApprovedBy?: string;
  hodApprovedBy?: string;
  institutionName: string;
}

export interface NewOdFormPayload {
  eventName: string;
  eventCategory: EventCategory;
  organizer: string;
  venue: string;
  eventStartDate: string;
  eventEndDate: string;
  startTime: string;
  endTime: string;
  description: string;
  reason: string;
  odStartDate: string;
  odEndDate: string;
  durationType: DurationType;
  remarks?: string;
  attachments: AttachmentRecord[];
  saveAsDraft?: boolean;
}

export type UserRole = 'student' | 'faculty' | 'hod' | 'lab_assistant';

export type OdStatus =
  | 'draft'
  | 'pending_coordinator'
  | 'pending_faculty'
  | 'pending_hod'
  | 'partially_approved'
  | 'approved'
  | 'rejected_by_faculty'
  | 'rejected_by_hod';

export type CompletionMethod = 'with_documents' | 'without_documents';

export type OdType = 'event_participation' | 'internal_department_work' | 'sports';

export type InternalWorkType =
  | 'Event Coordination'
  | 'Technical Work'
  | 'Lab Work'
  | 'Department Volunteering'
  | 'Documentation Work'
  | 'Event Preparation'
  | 'Faculty-Assigned Work'
  | 'Other Department Work';

export type SportsActivityType =
  | 'Sports Practice'
  | 'Sports Training / Coaching'
  | 'Inter-College Tournament'
  | 'Intra-College Sports'
  | 'District / State / National Tournament'
  | 'Athletics / Sports Meet'
  | 'Sports Selection / Trials'
  | 'Other Sports Activity';

export type SportsLocationType =
  | 'inside_practice'
  | 'inside_event'
  | 'outside_practice'
  | 'outside_tournament';

export type RepresentationLevel =
  | 'Department'
  | 'College'
  | 'Inter-College'
  | 'University'
  | 'District'
  | 'State'
  | 'National'
  | 'Other';

export type ParticipationType = 'individual' | 'team';

export type CertificateAvailability = 'yes' | 'no' | 'not_sure';

export type SportsResultType =
  | 'Participated'
  | 'Qualified'
  | 'Winner'
  | 'Runner-up'
  | 'Other result';

export type CompletionStatus = 'not_required' | 'pending' | 'submitted' | 'verified';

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
  canApprove?: boolean;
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
  type: 'invitation' | 'registration' | 'certificate' | 'achievement' | 'evidence' | 'other';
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

  /** Distinguishes Event Participation, Internal Department Work, and Sports OD */
  odType?: OdType;

  /** Internal Department Work OD metadata */
  internalWorkType?: InternalWorkType;
  workTitle?: string;
  workDescription?: string;
  assignedFacultyId?: string;
  assignedFacultyName?: string;
  workLocation?: string;

  /** Sports OD metadata */
  sportsActivityType?: SportsActivityType;
  sportName?: string;
  activityName?: string;
  sportsLocationType?: SportsLocationType;
  representationLevel?: RepresentationLevel;
  participationType?: ParticipationType;
  teamName?: string;
  teamCaptain?: string;
  teamCategory?: string;
  teamMemberIds?: string[];
  sportsCoordinatorId?: string;
  sportsCoordinatorName?: string;
  coachName?: string;
  organizerName?: string;
  organizingAuthority?: string;
  certificateAvailability?: CertificateAvailability;
  sportsResult?: SportsResultType;
  sportsResultDetail?: string;

  /** Completion verification metadata (post-activity for Sports & External Events) */
  proofRequired?: boolean;
  completionVerificationRequired?: boolean;
  completionStatus?: CompletionStatus;
  completionMethod?: CompletionMethod;
  completionMethodLabel?: string;
  completionWithoutProofReason?: string;
  completionEventGroupKey?: string;
  completionAttachments?: AttachmentRecord[];
  completionNotes?: string;
  completionSubmittedAt?: string;
  completionVerifiedBy?: string;
  completionVerifiedByName?: string;
  completionVerifiedByRole?: UserRole;
  completionVerifiedAt?: string;
  completionReviewNotes?: string;
  partiallyApprovedAt?: string;

  /** Shared / Event Participation OD metadata */
  eventName: string;
  eventCategory: EventCategory | InternalWorkType | SportsActivityType;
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
  coordinatorVerifiedBy?: string;
  coordinatorVerifiedByName?: string;
  coordinatorVerifiedAt?: string;
  coordinatorComments?: string;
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
  action:
    | 'submitted'
    | 'approved'
    | 'rejected'
    | 'updated'
    | 'draft_saved'
    | 'coordinator_verified'
    | 'completion_submitted'
    | 'completion_verified';
  previousStatus: OdStatus | null;
  newStatus: OdStatus;
  comments?: string;
  completionMethod?: CompletionMethod;
  completionMethodLabel?: string;
  withoutProofReason?: string;
  eventName?: string;
  associatedStudents?: string[];
  attachmentNames?: string[];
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
  sportsRequireCoordinatorStage?: boolean;
  maxUploadSizeMb: number;
  maxOdDaysPerSemester: number;
  permittedCategories: EventCategory[];
  activeAcademicYear: string;
  autoNotifyEmail: boolean;
  facultyEmails?: string[];
  removedFacultyEmails?: string[];
  facultyApprovalAccess?: Record<string, boolean>;
  roleOverrides?: Record<string, UserRole>;
  labAssistantEmails?: string[];
  updatedAt: string;
}

export interface PublicVerificationResult {
  valid: boolean;
  requestId?: string;
  approvalRef: string;
  status: OdStatus;
  odType?: OdType;
  sportName?: string;
  representationLevel?: RepresentationLevel;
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

export interface EventParticipationFormPayload {
  odType?: 'event_participation';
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

export interface InternalWorkFormPayload {
  odType: 'internal_department_work';
  internalWorkType: InternalWorkType;
  workTitle: string;
  workDescription: string;
  assignedFacultyId: string;
  assignedFacultyName?: string;
  workLocation: string;
  odStartDate: string;
  odEndDate: string;
  startTime: string;
  endTime: string;
  durationType: DurationType;
  remarks?: string;
  saveAsDraft?: boolean;
}

export interface SportsFormPayload {
  odType: 'sports';
  sportsActivityType: SportsActivityType;
  sportName: string;
  activityName: string;
  sportsLocationType: SportsLocationType;
  organizerName: string;
  venue: string;
  eventStartDate: string;
  eventEndDate: string;
  startTime: string;
  endTime: string;
  odStartDate: string;
  odEndDate: string;
  durationType: DurationType;
  reason: string;
  participationType: ParticipationType;
  teamName?: string;
  teamCaptain?: string;
  teamCategory?: string;
  teamMemberIds?: string[];
  representationLevel: RepresentationLevel;
  sportsCoordinatorId: string;
  sportsCoordinatorName?: string;
  coachName?: string;
  organizingAuthority?: string;
  certificateAvailability?: CertificateAvailability;
  remarks?: string;
  attachments: AttachmentRecord[];
  saveAsDraft?: boolean;
}

export type NewOdFormPayload =
  | EventParticipationFormPayload
  | InternalWorkFormPayload
  | SportsFormPayload;

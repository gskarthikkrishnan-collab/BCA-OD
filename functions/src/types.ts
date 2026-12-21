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

export type CompletionStatus = 'not_required' | 'pending' | 'submitted' | 'verified';

export interface UserRecord {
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
  isActive: boolean;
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

export interface OdRequestRecord {
  id: string;
  approvalRef?: string;
  verificationToken?: string;
  studentId: string;
  studentSnapshot: StudentSnapshot;
  departmentId: string;
  odType?: OdType;
  internalWorkType?: string;
  workTitle?: string;
  workDescription?: string;
  assignedFacultyId?: string;
  assignedFacultyName?: string;
  workLocation?: string;
  sportsActivityType?: string;
  sportName?: string;
  activityName?: string;
  sportsLocationType?: 'inside_practice' | 'inside_event' | 'outside_practice' | 'outside_tournament';
  representationLevel?: string;
  participationType?: 'individual' | 'team';
  teamName?: string;
  teamCaptain?: string;
  teamCategory?: string;
  teamMemberIds?: string[];
  sportsCoordinatorId?: string;
  sportsCoordinatorName?: string;
  coachName?: string;
  organizerName?: string;
  organizingAuthority?: string;
  certificateAvailability?: 'yes' | 'no' | 'not_sure';
  sportsResult?: string;
  sportsResultDetail?: string;
  proofRequired?: boolean;
  completionVerificationRequired?: boolean;
  completionStatus?: CompletionStatus;
  completionMethod?: CompletionMethod;
  completionMethodLabel?: string;
  completionWithoutProofReason?: string;
  completionEventGroupKey?: string;
  completionVerifiedBy?: string;
  completionVerifiedByName?: string;
  completionVerifiedByRole?: UserRole;
  completionVerifiedAt?: string;
  completionReviewNotes?: string;
  partiallyApprovedAt?: string;
  eventName: string;
  eventCategory: string;
  organizer: string;
  venue: string;
  eventStartDate: string;
  eventEndDate: string;
  startTime: string;
  endTime: string;
  reason: string;
  odStartDate: string;
  odEndDate: string;
  durationType: string;
  description: string;
  remarks?: string;
  attachments: Array<{
    id: string;
    name: string;
    type: string;
    mimeType: string;
    sizeBytes: number;
    storagePath: string;
    downloadUrl?: string;
    uploadedAt: string;
  }>;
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

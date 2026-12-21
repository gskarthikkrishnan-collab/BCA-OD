import { z } from 'zod';
import type {
  CompletionStatus,
  OdRequest,
  OdType,
  SportsLocationType,
} from '@/types/domain';

export const OD_TYPES = ['event_participation', 'internal_department_work', 'sports'] as const;

export const EVENT_CATEGORIES = [
  'Hackathon',
  'Workshop',
  'Conference',
  'Symposium',
  'Competition',
  'Industrial Visit',
  'Research Seminar',
  'Sports / Cultural Academic',
] as const;

export const INTERNAL_WORK_TYPES = [
  'Event Coordination',
  'Technical Work',
  'Lab Work',
  'Department Volunteering',
  'Documentation Work',
  'Event Preparation',
  'Faculty-Assigned Work',
  'Other Department Work',
] as const;

export const SPORTS_ACTIVITY_TYPES = [
  'Sports Practice',
  'Sports Training / Coaching',
  'Inter-College Tournament',
  'Intra-College Sports',
  'District / State / National Tournament',
  'Athletics / Sports Meet',
  'Sports Selection / Trials',
  'Other Sports Activity',
] as const;

export const SPORTS_LOCATION_TYPES = [
  'inside_practice',
  'inside_event',
  'outside_practice',
  'outside_tournament',
] as const;

export const COMMON_SPORTS = [
  'Cricket',
  'Football',
  'Volleyball',
  'Basketball',
  'Badminton',
  'Athletics',
  'Chess',
  'Kabaddi',
] as const;

export const REPRESENTATION_LEVELS = [
  'Department',
  'College',
  'Inter-College',
  'University',
  'District',
  'State',
  'National',
  'Other',
] as const;

export const PARTICIPATION_TYPES = ['individual', 'team'] as const;

export const CERTIFICATE_AVAILABILITY_OPTIONS = ['yes', 'no', 'not_sure'] as const;

export const SPORTS_RESULTS = [
  'Participated',
  'Qualified',
  'Winner',
  'Runner-up',
  'Other result',
] as const;

export const DURATION_TYPES = [
  'full_day',
  'half_day_morning',
  'half_day_afternoon',
  'multi_day',
] as const;

export const completeProfileSchema = z.object({
  name: z.string().trim().min(2, 'Enter your full name').max(80),
  departmentId: z.literal('dept_bca'),
  registerNumber: z.string().trim().min(3, 'Enter your Register / Staff ID').max(30),
  year: z
    .number()
    .int()
    .min(1, 'Select Year 1, 2, or 3')
    .max(3, 'BCA only supports Years 1, 2, and 3')
    .optional(),
  section: z.string().trim().max(6).optional(),
  classAdvisorId: z.string().optional(),
});

function isEndTimeAfterStartTime(startTime: string, endTime: string): boolean {
  if (!startTime || !endTime) return true;
  return endTime > startTime;
}

export const stepOneEventSchema = z
  .object({
    eventName: z.string().trim().min(3, 'Event name must be at least 3 characters').max(120),
    eventCategory: z.enum(EVENT_CATEGORIES),
    organizer: z.string().trim().min(2, 'Enter organizing institution or body').max(120),
    venue: z.string().trim().min(2, 'Enter event venue or city').max(120),
    eventStartDate: z.string().min(1, 'Select event start date'),
    eventEndDate: z.string().min(1, 'Select event end date'),
    startTime: z.string().min(1, 'Select start time'),
    endTime: z.string().min(1, 'Select end time'),
    description: z.string().trim().min(12, 'Provide a concise overview (min 12 characters)').max(800),
  })
  .refine((v) => v.eventEndDate >= v.eventStartDate, {
    message: 'Event end date cannot be before start date',
    path: ['eventEndDate'],
  })
  .refine(
    (v) =>
      v.eventEndDate !== v.eventStartDate || isEndTimeAfterStartTime(v.startTime, v.endTime),
    {
      message: 'End time must be after start time on the same day',
      path: ['endTime'],
    },
  );

export const stepTwoOdSchema = z
  .object({
    reason: z.string().trim().min(8, 'Explain why you are requesting OD (min 8 chars)').max(500),
    odStartDate: z.string().min(1, 'Select OD start date'),
    odEndDate: z.string().min(1, 'Select OD end date'),
    durationType: z.enum(DURATION_TYPES),
    remarks: z.string().trim().max(400).optional(),
  })
  .refine((v) => v.odEndDate >= v.odStartDate, {
    message: 'OD end date cannot be before start date',
    path: ['odEndDate'],
  });

export const internalStepOneWorkSchema = z.object({
  internalWorkType: z.enum(INTERNAL_WORK_TYPES, {
    errorMap: () => ({ message: 'Select a department work type' }),
  }),
  workTitle: z.string().trim().min(3, 'Work title must be at least 3 characters').max(120),
  workLocation: z.string().trim().min(2, 'Enter work location inside campus').max(120),
  workDescription: z
    .string()
    .trim()
    .min(10, 'Provide a brief work description (min 10 characters)')
    .max(800),
});

export const internalStepTwoScheduleSchema = z
  .object({
    assignedFacultyId: z.string().trim().min(1, 'Select the assigning BCA faculty member'),
    odStartDate: z.string().min(1, 'Select OD start date'),
    odEndDate: z.string().min(1, 'Select OD end date'),
    startTime: z.string().min(1, 'Select start time'),
    endTime: z.string().min(1, 'Select end time'),
    durationType: z.enum(DURATION_TYPES),
    remarks: z.string().trim().max(400).optional(),
  })
  .refine((v) => v.odEndDate >= v.odStartDate, {
    message: 'OD end date cannot be before start date',
    path: ['odEndDate'],
  })
  .refine(
    (v) => v.odEndDate !== v.odStartDate || isEndTimeAfterStartTime(v.startTime, v.endTime),
    {
      message: 'End time must be after start time on the same day',
      path: ['endTime'],
    },
  );

export const fullInternalOdSchema = internalStepOneWorkSchema.and(internalStepTwoScheduleSchema);

export const sportsStepOneBasicsSchema = z.object({
  sportsActivityType: z.enum(SPORTS_ACTIVITY_TYPES, {
    errorMap: () => ({ message: 'Select a sports activity type' }),
  }),
  sportName: z.string().trim().min(2, 'Select or enter the sport name').max(60),
  activityName: z.string().trim().min(3, 'Enter activity or tournament name').max(120),
  sportsLocationType: z.enum(SPORTS_LOCATION_TYPES),
  organizerName: z.string().trim().min(2, 'Enter organizing college or sports association').max(120),
  venue: z.string().trim().min(2, 'Enter sports venue / ground').max(120),
});

export const sportsStepTwoParticipationSchema = z
  .object({
    participationType: z.enum(PARTICIPATION_TYPES),
    teamName: z.string().trim().max(100).optional(),
    teamCaptain: z.string().trim().max(80).optional(),
    teamCategory: z.string().trim().max(60).optional(),
    teamMemberIds: z.array(z.string().trim().min(1)).max(30).optional(),
    representationLevel: z.enum(REPRESENTATION_LEVELS),
    eventStartDate: z.string().min(1, 'Select activity start date'),
    eventEndDate: z.string().min(1, 'Select activity end date'),
    startTime: z.string().min(1, 'Select start time'),
    endTime: z.string().min(1, 'Select end time'),
    odStartDate: z.string().min(1, 'Select OD start date'),
    odEndDate: z.string().min(1, 'Select OD end date'),
    durationType: z.enum(DURATION_TYPES),
    reason: z.string().trim().min(8, 'State purpose of the Sports OD (min 8 chars)').max(500),
  })
  .refine((v) => v.eventEndDate >= v.eventStartDate, {
    message: 'Activity end date cannot be before start date',
    path: ['eventEndDate'],
  })
  .refine((v) => v.odEndDate >= v.odStartDate, {
    message: 'OD end date cannot be before start date',
    path: ['odEndDate'],
  })
  .refine(
    (v) =>
      (v.eventEndDate !== v.eventStartDate && v.odEndDate !== v.odStartDate) ||
      isEndTimeAfterStartTime(v.startTime, v.endTime),
    {
      message: 'End time must be after start time on the same day',
      path: ['endTime'],
    },
  )
  .refine(
    (v) => v.participationType !== 'team' || (v.teamName && v.teamName.trim().length >= 2),
    {
      message: 'Enter team name for team participation',
      path: ['teamName'],
    },
  )
  .refine(
    (v) => v.participationType !== 'team' || (v.teamCaptain && v.teamCaptain.trim().length >= 2),
    {
      message: 'Enter team captain name for team participation',
      path: ['teamCaptain'],
    },
  );

export const sportsStepThreeAuthoritySchema = z
  .object({
    sportsLocationType: z.enum(SPORTS_LOCATION_TYPES),
    sportsCoordinatorId: z.string().trim().min(1, 'Select a PED or authorized Sports Coordinator'),
    coachName: z.string().trim().max(80).optional(),
    organizingAuthority: z.string().trim().max(120).optional(),
    certificateAvailability: z.enum(CERTIFICATE_AVAILABILITY_OPTIONS).optional(),
    remarks: z.string().trim().max(400).optional(),
  })
  .refine(
    (v) =>
      v.sportsLocationType !== 'outside_tournament' ||
      Boolean(v.certificateAvailability),
    {
      message: 'Indicate whether the tournament organizer provides a participation certificate',
      path: ['certificateAvailability'],
    },
  );

export const fullSportsOdSchema = sportsStepOneBasicsSchema
  .and(sportsStepTwoParticipationSchema)
  .and(
    z.object({
      sportsCoordinatorId: z.string().trim().min(1, 'Select a PED or authorized Sports Coordinator'),
      coachName: z.string().trim().max(80).optional(),
      organizingAuthority: z.string().trim().max(120).optional(),
      certificateAvailability: z.enum(CERTIFICATE_AVAILABILITY_OPTIONS).optional(),
      remarks: z.string().trim().max(400).optional(),
    }),
  )
  .refine(
    (v) =>
      v.sportsLocationType !== 'outside_tournament' ||
      Boolean(v.certificateAvailability),
    {
      message: 'Certificate availability selection is required for external tournaments',
      path: ['certificateAvailability'],
    },
  );

export interface SportsProofPolicy {
  preProof: 'not_required' | 'optional';
  proofRequired: boolean;
  completionVerificationRequired: boolean;
  defaultCompletionStatus: CompletionStatus;
  showCertificateQuestion: boolean;
  label: string;
}

export function resolveSportsProofPolicy(locationType: SportsLocationType): SportsProofPolicy {
  switch (locationType) {
    case 'inside_practice':
      return {
        preProof: 'not_required',
        proofRequired: false,
        completionVerificationRequired: false,
        defaultCompletionStatus: 'not_required',
        showCertificateQuestion: false,
        label: 'Inside College Practice · No proof or certificate required',
      };
    case 'inside_event':
      return {
        preProof: 'optional',
        proofRequired: false,
        completionVerificationRequired: false,
        defaultCompletionStatus: 'not_required',
        showCertificateQuestion: false,
        label: 'Inside College Event · Coordinator attendance confirmation',
      };
    case 'outside_practice':
      return {
        preProof: 'optional',
        proofRequired: false,
        completionVerificationRequired: true,
        defaultCompletionStatus: 'pending',
        showCertificateQuestion: false,
        label: 'Outside Practice · Coach / coordinator completion verification',
      };
    case 'outside_tournament':
      return {
        preProof: 'optional',
        proofRequired: true,
        completionVerificationRequired: true,
        defaultCompletionStatus: 'pending',
        showCertificateQuestion: true,
        label: 'Outside Tournament · Post-event verification required',
      };
  }
}

export function getOdType(request: Pick<OdRequest, 'odType'>): OdType {
  if (request.odType === 'internal_department_work') return 'internal_department_work';
  if (request.odType === 'sports') return 'sports';
  return 'event_participation';
}

export function isInternalDepartmentWork(request: Pick<OdRequest, 'odType'>): boolean {
  return getOdType(request) === 'internal_department_work';
}

export function isSportsOd(request: Pick<OdRequest, 'odType'>): boolean {
  return getOdType(request) === 'sports';
}

export const ALLOWED_UPLOAD_MIME_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/png',
] as const;

export const DEFAULT_MAX_UPLOAD_MB = 5;

export function validateUploadFile(file: File, maxSizeMb = DEFAULT_MAX_UPLOAD_MB): string | null {
  if (!ALLOWED_UPLOAD_MIME_TYPES.includes(file.type as (typeof ALLOWED_UPLOAD_MIME_TYPES)[number])) {
    return `"${file.name}" is unsupported. Upload PDF, JPG, or PNG files only.`;
  }
  if (file.size > maxSizeMb * 1024 * 1024) {
    return `"${file.name}" exceeds the ${maxSizeMb} MB limit.`;
  }
  return null;
}

export const fullOdSchema = stepOneEventSchema.and(stepTwoOdSchema);

export type CompleteProfileFormValues = z.infer<typeof completeProfileSchema>;
export type StepOneEventValues = z.infer<typeof stepOneEventSchema>;
export type StepTwoOdValues = z.infer<typeof stepTwoOdSchema>;
export type InternalStepOneWorkValues = z.infer<typeof internalStepOneWorkSchema>;
export type InternalStepTwoScheduleValues = z.infer<typeof internalStepTwoScheduleSchema>;

import { z } from 'zod';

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
  });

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

import type { Department, SystemSettings } from '@/types/domain';

export const BCA_DEPARTMENT_ID = 'dept_bca' as const;

export const BCA_DEPARTMENT: Department = {
  id: BCA_DEPARTMENT_ID,
  name: 'Bachelor of Computer Applications',
  code: 'BCA',
  academicYears: ['1', '2', '3'],
  sections: ['A', 'B', 'C'],
  createdAt: '2026-06-01T08:00:00.000Z',
};

export const BCA_YEARS = [1, 2, 3] as const;

export const DEFAULT_DEPARTMENTS: Department[] = [BCA_DEPARTMENT];

export const DEFAULT_SYSTEM_SETTINGS: SystemSettings = {
  institutionName: 'Alpha Group of Institutions',
  institutionSubtitle: 'Department of BCA · Digital OD Cell',
  requireHodApproval: true,
  sportsRequireCoordinatorStage: false,
  maxUploadSizeMb: 5,
  maxOdDaysPerSemester: 12,
  permittedCategories: [
    'Hackathon',
    'Workshop',
    'Conference',
    'Symposium',
    'Competition',
    'Industrial Visit',
    'Research Seminar',
    'Sports / Cultural Academic',
  ],
  activeAcademicYear: '2026–2027',
  autoNotifyEmail: true,
  updatedAt: '2026-12-01T10:00:00.000Z',
};

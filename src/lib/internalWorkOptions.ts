import {
  Briefcase,
  ClipboardList,
  Code2,
  FileText,
  HandHeart,
  Monitor,
  UserCheck,
  Users,
  type LucideIcon,
} from 'lucide-react';
import type { InternalWorkType } from '@/types/domain';

export interface InternalWorkOption {
  type: InternalWorkType;
  shortDesc: string;
  icon: LucideIcon;
}

export const INTERNAL_WORK_OPTIONS: InternalWorkOption[] = [
  {
    type: 'Event Coordination',
    shortDesc: 'Organizing or coordinating department events',
    icon: Users,
  },
  {
    type: 'Technical Work',
    shortDesc: 'Web, software, tech support & dept projects',
    icon: Code2,
  },
  {
    type: 'Lab Work',
    shortDesc: 'Lab setup, maintenance & practical prep',
    icon: Monitor,
  },
  {
    type: 'Department Volunteering',
    shortDesc: 'Helping faculty & department activities',
    icon: HandHeart,
  },
  {
    type: 'Documentation Work',
    shortDesc: 'Reports, records, certificates & data entry',
    icon: FileText,
  },
  {
    type: 'Event Preparation',
    shortDesc: 'Posters, venues & technical arrangements',
    icon: ClipboardList,
  },
  {
    type: 'Faculty-Assigned Work',
    shortDesc: 'Official task assigned by faculty member',
    icon: UserCheck,
  },
  {
    type: 'Other Department Work',
    shortDesc: 'Custom internal department assignment',
    icon: Briefcase,
  },
];

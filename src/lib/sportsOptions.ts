import {
  Activity,
  Award,
  Dumbbell,
  Flag,
  Footprints,
  Medal,
  Target,
  Trophy,
  Users,
  type LucideIcon,
} from 'lucide-react';
import type { SportsActivityType, SportsLocationType } from '@/types/domain';

export interface SportsActivityOption {
  type: SportsActivityType;
  shortDesc: string;
  icon: LucideIcon;
  defaultLocation: SportsLocationType;
}

export const SPORTS_ACTIVITY_OPTIONS: SportsActivityOption[] = [
  {
    type: 'Sports Practice',
    shortDesc: 'College-authorized practice sessions',
    icon: Activity,
    defaultLocation: 'inside_practice',
  },
  {
    type: 'Sports Training / Coaching',
    shortDesc: 'Official training sessions or coaching camps',
    icon: Dumbbell,
    defaultLocation: 'inside_practice',
  },
  {
    type: 'Inter-College Tournament',
    shortDesc: 'Competitions conducted by other colleges',
    icon: Trophy,
    defaultLocation: 'outside_tournament',
  },
  {
    type: 'Intra-College Sports',
    shortDesc: 'Sports competitions within our college',
    icon: Users,
    defaultLocation: 'inside_event',
  },
  {
    type: 'District / State / National Tournament',
    shortDesc: 'District, state, or national championships',
    icon: Medal,
    defaultLocation: 'outside_tournament',
  },
  {
    type: 'Athletics / Sports Meet',
    shortDesc: 'Track, field events & organized meets',
    icon: Footprints,
    defaultLocation: 'outside_tournament',
  },
  {
    type: 'Sports Selection / Trials',
    shortDesc: 'Player selections, trials & team assessments',
    icon: Target,
    defaultLocation: 'outside_tournament',
  },
  {
    type: 'Other Sports Activity',
    shortDesc: 'Custom authorized sports activity',
    icon: Flag,
    defaultLocation: 'inside_event',
  },
];

export const SPORTS_LOCATION_OPTIONS: {
  id: SportsLocationType;
  title: string;
  examples: string;
  proofSummary: string;
  icon: LucideIcon;
}[] = [
  {
    id: 'inside_practice',
    title: 'Inside College — Practice or Training',
    examples: 'College ground practice, volleyball training, athletics prep',
    proofSummary: 'No pre-proof or certificate upload required',
    icon: Activity,
  },
  {
    id: 'inside_event',
    title: 'Inside College — Sports Event',
    examples: 'Department tournament, College Sports Day, intramurals',
    proofSummary: 'Optional documents · Coordinator confirms attendance',
    icon: Users,
  },
  {
    id: 'outside_practice',
    title: 'Outside College — Practice / Training',
    examples: 'External sports ground training or coaching camps',
    proofSummary: 'Optional pre-proof · Coach/coordinator completion check',
    icon: Dumbbell,
  },
  {
    id: 'outside_tournament',
    title: 'Outside College — Tournament / Competition',
    examples: 'Inter-college cup, university meet, district/state championship',
    proofSummary: 'Optional pre-proof · Post-event verification mandatory',
    icon: Award,
  },
];

export function sportsLocationLabel(type?: SportsLocationType): string {
  switch (type) {
    case 'inside_practice':
      return 'Inside College · Practice / Training';
    case 'inside_event':
      return 'Inside College · Sports Event';
    case 'outside_practice':
      return 'Outside College · Practice / Training';
    case 'outside_tournament':
      return 'Outside College · Tournament';
    default:
      return 'Sports Venue';
  }
}

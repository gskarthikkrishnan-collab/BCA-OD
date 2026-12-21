import { useState, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  Bell,
  CheckSquare,
  FileSpreadsheet,
  FileText,
  Home,
  QrCode,
  ShieldCheck,
  User,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useNotifications } from '@/hooks/useNotifications';
import { FloatingNavbar, type FloatingNavItem } from './FloatingNavbar';
import { ExpandableActionButton } from './ExpandableActionButton';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { BrandLogo } from '@/components/ui/BrandLogo';
import { NewOdWizard } from '@/components/od/NewOdWizard';
import { QuickOdLauncher } from '@/components/od/QuickOdLauncher';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { cn } from '@/lib/utils';
import type {
  EventCategory,
  InternalWorkType,
  OdType,
  SportsActivityType,
} from '@/types/domain';

export function AppShell({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const { data: notifications = [] } = useNotifications();
  const [launcherOpen, setLauncherOpen] = useState(false);
  const [wizardOpen, setWizardOpen] = useState(false);
  const [selectedOdType, setSelectedOdType] = useState<OdType>('event_participation');
  const [selectedCategory, setSelectedCategory] = useState<EventCategory | undefined>(undefined);
  const [selectedInternalWorkType, setSelectedInternalWorkType] = useState<
    InternalWorkType | undefined
  >(undefined);
  const [selectedSportsActivityType, setSelectedSportsActivityType] = useState<
    SportsActivityType | undefined
  >(undefined);
  const location = useLocation();

  if (!user) return <>{children}</>;

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  const navItems: FloatingNavItem[] = (() => {
    switch (user.role) {
      case 'student':
        return [
          { to: '/student', label: 'Home', icon: Home, end: true },
          { to: '/student/requests', label: 'Requests', icon: FileText },
          {
            to: '/student/notifications',
            label: 'Alerts',
            icon: Bell,
            badgeCount: unreadCount,
          },
          { to: '/profile', label: 'Profile', icon: User },
        ];
      case 'faculty':
        return [
          { to: '/faculty', label: 'Review', icon: CheckSquare, end: true },
          { to: '/scan', label: 'Scan', icon: QrCode },
          { to: '/reports', label: 'Reports', icon: FileSpreadsheet },
          {
            to: '/notifications',
            label: 'Alerts',
            icon: Bell,
            badgeCount: unreadCount,
          },
          { to: '/profile', label: 'Profile', icon: User },
        ];
      case 'lab_assistant':
        return [
          { to: '/lab-assistant', label: 'Events', icon: CheckSquare, end: true },
          { to: '/scan', label: 'Scan', icon: QrCode },
          { to: '/reports', label: 'Reports', icon: FileSpreadsheet },
          {
            to: '/notifications',
            label: 'Alerts',
            icon: Bell,
            badgeCount: unreadCount,
          },
          { to: '/profile', label: 'Profile', icon: User },
        ];
      case 'hod':
        return [
          { to: '/hod', label: 'Approvals', icon: ShieldCheck, end: true },
          { to: '/scan', label: 'Scan', icon: QrCode },
          { to: '/reports', label: 'Reports', icon: FileSpreadsheet },
          {
            to: '/notifications',
            label: 'Alerts',
            icon: Bell,
            badgeCount: unreadCount,
          },
          { to: '/profile', label: 'Profile', icon: User },
        ];
    }
  })();

  const isStudent = user.role === 'student';

  const handleTogglePlus = () => {
    if (wizardOpen) {
      setWizardOpen(false);
      return;
    }
    setLauncherOpen((prev) => !prev);
  };

  const handleSelectCategory = (category?: EventCategory) => {
    setSelectedOdType('event_participation');
    setSelectedCategory(category);
    setSelectedInternalWorkType(undefined);
    setSelectedSportsActivityType(undefined);
    setLauncherOpen(false);
    setWizardOpen(true);
  };

  const handleSelectInternalWork = (workType: InternalWorkType) => {
    setSelectedOdType('internal_department_work');
    setSelectedInternalWorkType(workType);
    setSelectedCategory(undefined);
    setSelectedSportsActivityType(undefined);
    setLauncherOpen(false);
    setWizardOpen(true);
  };

  const handleSelectSportsActivity = (activityType: SportsActivityType) => {
    setSelectedOdType('sports');
    setSelectedSportsActivityType(activityType);
    setSelectedCategory(undefined);
    setSelectedInternalWorkType(undefined);
    setLauncherOpen(false);
    setWizardOpen(true);
  };

  return (
    <div className="min-h-[100dvh] overflow-x-clip bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Subtle minimalist top header */}
      <header className="sticky top-0 z-30 border-b border-[var(--border-hairline)]/70 bg-[var(--bg-canvas)]/85 backdrop-blur-md">
        <div className="mx-auto flex h-14 sm:h-16 max-w-5xl items-center justify-between gap-3 px-3.5 sm:px-6">
          <Link to={navItems[0]?.to ?? '/'} className="flex items-center gap-2.5 group min-w-0">
            <BrandLogo className="h-9 w-9 transition-transform group-hover:scale-105 group-hover:-rotate-2" />
            <div className="leading-none truncate">
              <span className="text-sm font-semibold tracking-tight text-[var(--text-primary)]">
                Digital OD
              </span>
              <span className="hidden sm:inline-block ml-2 text-[11px] font-medium text-[var(--text-secondary)]">
                {user.departmentCode ?? 'Academic'}
              </span>
            </div>
          </Link>

          {/* Desktop centered liquid-glass floating pill navigation */}
          <div className="hidden md:flex items-center gap-2.5">
            <FloatingNavbar items={navItems} dimmed={launcherOpen} />
            {isStudent && (
              <ExpandableActionButton
                isOpen={launcherOpen || wizardOpen}
                onClick={handleTogglePlus}
                showLabelOnDesktop
                label="New OD"
              />
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <ThemeToggle compact />
          </div>
        </div>
      </header>

      {/* Main content container */}
      <main
        key={location.pathname.split('/').slice(0, 3).join('/')}
        className={cn(
          'mx-auto max-w-4xl px-3.5 pt-4 sm:px-6 sm:pt-7 md:pb-14',
          'pb-safe-dock',
        )}
      >
        {children}
      </main>

      {/* Subtle canvas fade behind mobile floating dock */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 bottom-0 z-30 h-20 bg-gradient-to-t from-[var(--bg-canvas)]/90 via-[var(--bg-canvas)]/45 to-transparent md:hidden"
      />

      {/* Mobile Liquid-Glass Floating Dock + Detached Morphing '+' Button */}
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex items-center justify-center gap-2 px-2.5 pb-[calc(env(safe-area-inset-bottom,0px)+0.75rem)] md:hidden">
        <div className="pointer-events-auto min-w-0 flex-1 max-w-[350px]">
          <FloatingNavbar items={navItems} dimmed={launcherOpen} compactMobile />
        </div>
        {isStudent && (
          <div className="pointer-events-auto shrink-0 relative z-50">
            <ExpandableActionButton
              isOpen={launcherOpen || wizardOpen}
              onClick={handleTogglePlus}
            />
          </div>
        )}
      </div>

      {/* Liquid-Glass Quick Launcher Menu blooming from '+' */}
      {isStudent && (
        <QuickOdLauncher
          open={launcherOpen}
          onClose={() => setLauncherOpen(false)}
          onSelectCategory={handleSelectCategory}
          onSelectInternalWork={handleSelectInternalWork}
          onSelectSportsActivity={handleSelectSportsActivity}
        />
      )}

      {/* Expandable Liquid-Glass Bottom Sheet for New OD Request */}
      {isStudent && (
        <BottomSheet
          open={wizardOpen}
          onClose={() => setWizardOpen(false)}
          title={
            selectedOdType === 'sports'
              ? 'Sports On-Duty Request'
              : selectedOdType === 'internal_department_work'
                ? 'Internal Department Work OD'
                : 'New Event Participation OD'
          }
          subtitle={
            selectedOdType === 'sports'
              ? 'Sports practice, trials, meets & inter-college tournaments.'
              : selectedOdType === 'internal_department_work'
                ? 'Departmental work assigned by faculty · No proof required.'
                : 'Complete event details, OD dates, and attach supporting proof.'
          }
        >
          <NewOdWizard
            key={`${selectedOdType}_${selectedCategory ?? selectedInternalWorkType ?? selectedSportsActivityType ?? 'default'}`}
            initialOdType={selectedOdType}
            initialCategory={selectedCategory}
            initialInternalWorkType={selectedInternalWorkType}
            initialSportsActivityType={selectedSportsActivityType}
            onClose={() => setWizardOpen(false)}
          />
        </BottomSheet>
      )}
    </div>
  );
}

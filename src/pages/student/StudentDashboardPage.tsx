import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import { Award, Bell, Building2, Plus, ArrowRight, FileCheck2, FileSpreadsheet, Clock, Sparkles, Trophy } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { useOdRequests } from '@/hooks/useOdRequests';
import { useNotifications } from '@/hooks/useNotifications';
import { dataRepository } from '@/services/dataRepository';
import { calculateOdDays } from '@/lib/utils';
import { staggerContainer, staggerItem } from '@/lib/motion';
import { PageTransition } from '@/components/layout/PageTransition';
import { SurfaceGlowCard } from '@/components/ui/SurfaceGlowCard';
import { AnimatedButton } from '@/components/ui/AnimatedButton';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { DashboardSkeleton } from '@/components/ui/LoadingSkeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import { RequestCard } from '@/components/od/RequestCard';
import { NewOdWizard } from '@/components/od/NewOdWizard';
import type { OdRequest, OdType } from '@/types/domain';

function greetingForHour(): string {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

export function StudentDashboardPage() {
  const { user } = useAuth();
  const { showToast, updateToast } = useToast();
  const navigate = useNavigate();
  const { data: requests = [], isLoading } = useOdRequests();
  const { data: notifications = [] } = useNotifications();
  const [wizardOpen, setWizardOpen] = useState(false);
  const [quickOdType, setQuickOdType] = useState<OdType | undefined>(undefined);

  const openWizardForType = (type?: OdType) => {
    setQuickOdType(type);
    setWizardOpen(true);
  };

  if (isLoading || !user) {
    return <DashboardSkeleton />;
  }

  const pendingRequests = requests.filter(
    (r) =>
      r.status === 'pending_coordinator' ||
      r.status === 'pending_faculty' ||
      r.status === 'pending_hod',
  );
  const approvedRequests = requests.filter((r) => r.status === 'approved');
  const recentRequests = requests.slice(0, 4);
  const unreadAlerts = notifications.filter((n) => !n.isRead).length;
  const approvedDays = approvedRequests.reduce(
    (acc, r) => acc + calculateOdDays(r.odStartDate, r.odEndDate, r.durationType),
    0,
  );

  const initials = user.name
    .split(' ')
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  const handleDownload = async (req: OdRequest) => {
    const toastId = showToast({
      variant: 'pending',
      title: 'Generating OD Document...',
      description: req.approvalRef ?? req.eventName,
    });
    try {
      await dataRepository.downloadApprovedOdPdf(req);
      updateToast(toastId, {
        variant: 'success',
        title: 'OD PDF downloaded',
        description: req.approvalRef ?? req.eventName,
      });
    } catch (err) {
      updateToast(toastId, {
        variant: 'error',
        title: 'Download failed',
        description: err instanceof Error ? err.message : 'Unable to generate PDF.',
      });
    }
  };

  return (
    <PageTransition className="space-y-4 sm:space-y-6">
      {/* Top Personalized Header */}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium text-[var(--text-secondary)]">
            {greetingForHour()},
          </p>
          <h1 className="mt-0.5 truncate text-xl sm:text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
            {user.name}
          </h1>
          <p className="mt-1 truncate text-xs text-[var(--text-secondary)]">
            {user.departmentCode} · Year {user.year ?? 1} Sec {user.section ?? 'A'} ·{' '}
            <span className="font-mono">{user.registerNumber}</span>
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <Link
            to="/student/notifications"
            aria-label="Notifications"
            className="relative flex h-10 w-10 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-primary)] transition-colors hover:border-[var(--border-strong)]"
          >
            <Bell className="h-4 w-4" />
            {unreadAlerts > 0 && (
              <span className="absolute right-2.5 top-2.5 h-2 w-2 rounded-full bg-[var(--status-pending)] ring-2 ring-[var(--bg-card)]" />
            )}
          </Link>

          <Link
            to="/profile"
            aria-label="Profile"
            className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-full border border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-xs font-semibold text-[var(--text-primary)] transition-transform hover:scale-105"
          >
            {user.photoURL ? (
              <img
                src={user.photoURL}
                alt={user.name}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            ) : (
              initials
            )}
          </Link>
        </div>
      </div>

      {/* Compact Purposeful Summary + Primary Action */}
      <div className="grid gap-4 md:grid-cols-12">
        <SurfaceGlowCard className="p-5 md:col-span-7 flex flex-col justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--bg-elevated)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)]">
              <Sparkles className="h-3 w-3" />
              <span>Academic OD Pass</span>
            </span>
            <h2 className="mt-3 text-lg font-semibold tracking-tight text-[var(--text-primary)]">
              Request On-Duty Permission
            </h2>
            <p className="mt-1 max-w-md text-xs leading-relaxed text-[var(--text-secondary)]">
              Submit event details and registration proof for instant digital routing through your Class Advisor and HOD.
            </p>
          </div>
          <div className="space-y-2.5">
            <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:gap-2.5">
              <AnimatedButton
                variant="primary"
                onClick={() => openWizardForType(undefined)}
                className="w-full sm:w-auto"
              >
                <Plus className="h-4 w-4" />
                <span>New OD Request</span>
              </AnimatedButton>
              <AnimatedButton
                variant="secondary"
                onClick={() => navigate('/student/requests')}
                className="w-full sm:w-auto"
              >
                <span>All Requests</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </AnimatedButton>
              <AnimatedButton
                variant="secondary"
                onClick={() => navigate('/reports')}
                className="w-full sm:w-auto"
              >
                <FileSpreadsheet className="h-3.5 w-3.5" />
                <span>My Reports</span>
              </AnimatedButton>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
              <span className="text-[11px] text-[var(--text-tertiary)]">Quick start:</span>
              <button
                type="button"
                onClick={() => openWizardForType('event_participation')}
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3 py-1.5 sm:px-2.5 sm:py-1 text-xs sm:text-[11px] font-medium text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] cursor-pointer transition-colors"
              >
                <Award className="h-3 w-3" />
                <span>Event OD</span>
              </button>
              <button
                type="button"
                onClick={() => openWizardForType('internal_department_work')}
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--status-pending-border)] bg-[var(--status-pending-bg)]/70 px-3 py-1.5 sm:px-2.5 sm:py-1 text-xs sm:text-[11px] font-medium text-[var(--status-pending)] hover:bg-[var(--status-pending-bg)] cursor-pointer transition-colors"
              >
                <Building2 className="h-3 w-3" />
                <span>Internal Work</span>
              </button>
              <button
                type="button"
                onClick={() => openWizardForType('sports')}
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--status-approved-border)] bg-[var(--status-approved-bg)]/70 px-3 py-1.5 sm:px-2.5 sm:py-1 text-xs sm:text-[11px] font-medium text-[var(--status-approved)] hover:bg-[var(--status-approved-bg)] cursor-pointer transition-colors"
              >
                <Trophy className="h-3 w-3" />
                <span>Sports OD</span>
              </button>
            </div>
          </div>
        </SurfaceGlowCard>

        <div className="grid grid-cols-3 gap-2 sm:gap-3 md:col-span-5 md:grid-cols-1">
          <SurfaceGlowCard className="p-3 sm:p-4 flex flex-col justify-between sm:flex-row sm:items-center">
            <div>
              <p className="text-[11px] font-medium text-[var(--text-secondary)]">Pending</p>
              <p className="mt-0.5 sm:mt-1 text-lg sm:text-xl font-semibold tabular-nums text-[var(--text-primary)]">
                {pendingRequests.length}
              </p>
            </div>
            <div className="hidden sm:flex h-9 w-9 items-center justify-center rounded-full bg-[var(--status-pending-bg)] text-[var(--status-pending)]">
              <Clock className="h-4 w-4" />
            </div>
          </SurfaceGlowCard>

          <SurfaceGlowCard tone={approvedRequests.length > 0 ? 'approved' : 'neutral'} className="p-3 sm:p-4 flex flex-col justify-between sm:flex-row sm:items-center">
            <div>
              <p className="text-[11px] font-medium text-[var(--text-secondary)]">Approved</p>
              <p className="mt-0.5 sm:mt-1 text-lg sm:text-xl font-semibold tabular-nums text-[var(--text-primary)]">
                {approvedRequests.length}
              </p>
            </div>
            <div className="hidden sm:flex h-9 w-9 items-center justify-center rounded-full bg-[var(--status-approved-bg)] text-[var(--status-approved)]">
              <FileCheck2 className="h-4 w-4" />
            </div>
          </SurfaceGlowCard>

          <SurfaceGlowCard className="p-3 sm:p-4 flex flex-col justify-between sm:flex-row sm:items-center">
            <div>
              <p className="text-[11px] font-medium text-[var(--text-secondary)]">OD Days</p>
              <p className="mt-0.5 sm:mt-1 text-lg sm:text-xl font-semibold tabular-nums text-[var(--text-primary)]">
                {approvedDays}
              </p>
            </div>
            <span className="hidden sm:inline text-[11px] font-medium text-[var(--text-tertiary)]">
              This sem
            </span>
          </SurfaceGlowCard>
        </div>
      </div>

      {/* Pending Approvals Section */}
      {pendingRequests.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold tracking-tight text-[var(--text-primary)]">
              Active Approvals ({pendingRequests.length})
            </h2>
            <Link
              to="/student/requests"
              className="text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              View all
            </Link>
          </div>
          <motion.div
            variants={staggerContainer}
            initial="hidden"
            animate="visible"
            className="grid gap-3 md:grid-cols-2"
          >
            {pendingRequests.slice(0, 2).map((req) => (
              <motion.div key={req.id} variants={staggerItem}>
                <RequestCard
                  request={req}
                  onTrack={(r) => navigate(`/student/requests/${r.id}`)}
                  onSubmitCertificate={(r) => navigate(`/student/requests/${r.id}#completion`)}
                />
              </motion.div>
            ))}
          </motion.div>
        </section>
      )}

      {/* Recent Requests */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold tracking-tight text-[var(--text-primary)]">
            Recent Applications
          </h2>
          {requests.length > 0 && (
            <Link
              to="/student/requests"
              className="inline-flex items-center gap-1 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <span>Manage all</span>
              <ArrowRight className="h-3 w-3" />
            </Link>
          )}
        </div>

        {recentRequests.length === 0 ? (
          <EmptyState
            icon={FileCheck2}
            title="No OD applications yet"
            description="Create your first On-Duty request for upcoming hackathons, workshops, or academic conferences."
            action={
              <AnimatedButton variant="primary" onClick={() => setWizardOpen(true)}>
                <Plus className="h-4 w-4" />
                <span>Submit OD Request</span>
              </AnimatedButton>
            }
          />
        ) : (
          <motion.div
            variants={staggerContainer}
            initial="hidden"
            animate="visible"
            className="space-y-3"
          >
            {recentRequests.map((req) => (
              <motion.div key={req.id} variants={staggerItem}>
                <RequestCard
                  request={req}
                  onTrack={(r) => navigate(`/student/requests/${r.id}`)}
                  onSubmitCertificate={(r) => navigate(`/student/requests/${r.id}#completion`)}
                  onDownload={handleDownload}
                />
              </motion.div>
            ))}
          </motion.div>
        )}
      </section>

      <BottomSheet
        open={wizardOpen}
        onClose={() => setWizardOpen(false)}
        title="New On-Duty Request"
        subtitle="Select OD category, complete details, and submit for approval."
      >
        <NewOdWizard
          key={quickOdType ?? 'picker'}
          initialOdType={quickOdType}
          onClose={() => setWizardOpen(false)}
        />
      </BottomSheet>
    </PageTransition>
  );
}

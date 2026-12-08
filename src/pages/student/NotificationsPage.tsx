import { useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import { Bell, CheckCheck, CheckCircle2, Info, AlertTriangle } from 'lucide-react';
import { useAuth, getHomePathForRole } from '@/contexts/AuthContext';
import {
  useMarkAllNotificationsRead,
  useMarkNotificationRead,
  useNotifications,
} from '@/hooks/useNotifications';
import { formatRelativeTime } from '@/lib/utils';
import { staggerContainer, staggerItem } from '@/lib/motion';
import { cn } from '@/lib/utils';
import { PageTransition } from '@/components/layout/PageTransition';
import { SurfaceGlowCard } from '@/components/ui/SurfaceGlowCard';
import { AnimatedButton } from '@/components/ui/AnimatedButton';
import { EmptyState } from '@/components/ui/EmptyState';
import { RequestListSkeleton } from '@/components/ui/LoadingSkeleton';

export function NotificationsPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { data: notifications = [], isLoading } = useNotifications();
  const markRead = useMarkNotificationRead();
  const markAllRead = useMarkAllNotificationsRead();

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  const handleOpen = (notifId: string, requestId?: string) => {
    markRead.mutate(notifId);
    if (requestId && user) {
      if (user.role === 'student') {
        navigate(`/student/requests/${requestId}`);
      } else {
        navigate(getHomePathForRole(user.role));
      }
    }
  };

  return (
    <PageTransition className="space-y-5">
      <div className="flex flex-col items-start gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
            Notifications
          </h1>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
            Real-time status alerts across faculty and HOD approvals.
          </p>
        </div>

        {unreadCount > 0 && (
          <AnimatedButton
            variant="secondary"
            size="sm"
            onClick={() => markAllRead.mutate()}
            isLoading={markAllRead.isPending}
            className="w-full sm:w-auto"
          >
            <CheckCheck className="h-3.5 w-3.5" />
            <span>Mark all read</span>
          </AnimatedButton>
        )}
      </div>

      {isLoading ? (
        <RequestListSkeleton count={3} />
      ) : notifications.length === 0 ? (
        <EmptyState
          icon={Bell}
          title="All caught up"
          description="You will receive updates here whenever an OD application changes status."
        />
      ) : (
        <motion.div
          variants={staggerContainer}
          initial="hidden"
          animate="visible"
          className="space-y-2.5"
        >
          {notifications.map((n) => {
            const Icon =
              n.type === 'success'
                ? CheckCircle2
                : n.type === 'error' || n.type === 'warning'
                  ? AlertTriangle
                  : Info;

            return (
              <motion.div key={n.id} variants={staggerItem}>
                <SurfaceGlowCard
                  interactive
                  tone={!n.isRead && n.type === 'success' ? 'approved' : 'neutral'}
                  onClick={() => handleOpen(n.id, n.requestId)}
                  className={cn('p-4', !n.isRead && 'border-[var(--border-strong)]')}
                >
                  <div className="flex items-start gap-3">
                    <div
                      className={cn(
                        'mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full',
                        n.type === 'success' &&
                          'bg-[var(--status-approved-bg)] text-[var(--status-approved)]',
                        n.type === 'warning' &&
                          'bg-[var(--status-pending-bg)] text-[var(--status-pending)]',
                        n.type === 'error' &&
                          'bg-[var(--status-rejected-bg)] text-[var(--status-rejected)]',
                        n.type === 'info' && 'bg-[var(--bg-elevated)] text-[var(--text-secondary)]',
                      )}
                    >
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-semibold text-[var(--text-primary)]">{n.title}</p>
                        <span className="text-[11px] text-[var(--text-tertiary)] whitespace-nowrap">
                          {formatRelativeTime(n.createdAt)}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                        {n.message}
                      </p>
                    </div>
                    {!n.isRead && (
                      <span
                        aria-label="Unread"
                        className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[var(--status-pending)]"
                      />
                    )}
                  </div>
                </SurfaceGlowCard>
              </motion.div>
            );
          })}
        </motion.div>
      )}
    </PageTransition>
  );
}

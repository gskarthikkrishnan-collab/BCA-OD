import { useNavigate } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { useAuth, getHomePathForRole } from '@/contexts/AuthContext';
import { SurfaceGlowCard } from '@/components/ui/SurfaceGlowCard';
import { AnimatedButton } from '@/components/ui/AnimatedButton';
import { PageTransition } from '@/components/layout/PageTransition';

export function UnauthorizedPage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const homePath = user ? getHomePathForRole(user.role) : '/login';

  return (
    <PageTransition className="min-h-screen flex items-center justify-center bg-[var(--bg-canvas)] px-4">
      <SurfaceGlowCard tone="rejected" className="w-full max-w-md p-7 text-center">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--status-rejected-bg)] text-[var(--status-rejected)]">
          <ShieldAlert className="h-6 w-6" />
        </div>
        <h1 className="text-lg font-semibold text-[var(--text-primary)]">Access Restricted</h1>
        <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
          Your verified role ({user?.role ?? 'guest'}) does not have permission to view this portal screen.
        </p>
        <div className="mt-6 flex justify-center">
          <AnimatedButton variant="primary" onClick={() => navigate(homePath, { replace: true })}>
            Return to Your Workspace
          </AnimatedButton>
        </div>
      </SurfaceGlowCard>
    </PageTransition>
  );
}

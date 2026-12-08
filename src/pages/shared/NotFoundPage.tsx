import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, Compass, Home, QrCode } from 'lucide-react';
import { useAuth, getHomePathForRole } from '@/contexts/AuthContext';
import { PageTransition } from '@/components/layout/PageTransition';
import { SurfaceGlowCard } from '@/components/ui/SurfaceGlowCard';
import { AnimatedButton } from '@/components/ui/AnimatedButton';
import { BrandLogo } from '@/components/ui/BrandLogo';
import { ThemeToggle } from '@/components/ui/ThemeToggle';

export function NotFoundPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const homePath = user ? getHomePathForRole(user.role) : '/login';

  return (
    <PageTransition className="min-h-[100dvh] flex flex-col justify-between bg-[var(--bg-canvas)] px-4 py-4 sm:py-6">
      <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-3">
        <Link to={homePath} className="flex items-center gap-2.5 min-w-0">
          <BrandLogo className="h-9 w-9" />
          <div className="leading-none truncate">
            <span className="text-sm font-semibold tracking-tight text-[var(--text-primary)]">
              Digital OD
            </span>
          </div>
        </Link>
        <ThemeToggle compact />
      </div>

      <div className="mx-auto my-8 w-full max-w-md">
        <SurfaceGlowCard tone="neutral" className="p-6 sm:p-8 text-center">
          <div className="mx-auto mb-3 inline-flex items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3 py-1 font-mono text-[11px] font-semibold text-[var(--text-secondary)]">
            <Compass className="h-3.5 w-3.5" />
            <span>ERROR 404</span>
          </div>

          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
            Page Not Found
          </h1>
          <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
            The route{' '}
            <code className="rounded bg-[var(--bg-inset)] px-1.5 py-0.5 font-mono text-[11px] text-[var(--text-primary)] break-all">
              {location.pathname}
            </code>{' '}
            does not exist or may have been moved.
          </p>

          <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
            <AnimatedButton
              variant="primary"
              onClick={() => navigate(homePath, { replace: true })}
              className="w-full sm:w-auto"
            >
              <Home className="h-4 w-4" />
              <span>{user ? 'Go to Workspace' : 'Sign In Portal'}</span>
            </AnimatedButton>
            <AnimatedButton
              variant="secondary"
              onClick={() => navigate(-1)}
              className="w-full sm:w-auto"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Go Back</span>
            </AnimatedButton>
          </div>

          <div className="mt-5 border-t border-[var(--border-hairline)] pt-4">
            <Link
              to="/verify"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
            >
              <QrCode className="h-3.5 w-3.5" />
              <span>Verify an Approved OD QR Pass</span>
            </Link>
          </div>
        </SurfaceGlowCard>
      </div>

      <p className="text-center text-[11px] text-[var(--text-tertiary)]">
        Digital OD · BCA Department Portal
      </p>
    </PageTransition>
  );
}

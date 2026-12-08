import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth, getHomePathForRole } from '@/contexts/AuthContext';
import { DashboardSkeleton } from '@/components/ui/LoadingSkeleton';
import type { UserRole } from '@/types/domain';

interface ProtectedRouteProps {
  allowedRoles?: UserRole[];
}

export function ProtectedRoute({ allowedRoles }: ProtectedRouteProps) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12">
        <DashboardSkeleton />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return (
      <Navigate
        to="/unauthorized"
        state={{
          expected: allowedRoles,
          fallbackHome: getHomePathForRole(user.role),
        }}
        replace
      />
    );
  }

  return <Outlet />;
}

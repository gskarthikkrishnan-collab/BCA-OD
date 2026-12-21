import { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Outlet, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AnimatePresence, MotionConfig } from 'motion/react';
import { ThemeProvider } from '@/contexts/ThemeContext';
import { AuthProvider, getHomePathForRole, useAuth } from '@/contexts/AuthContext';
import { ToastProvider } from '@/contexts/ToastContext';
import { ToastNotification } from '@/components/ui/ToastNotification';
import { ProtectedRoute } from '@/components/layout/ProtectedRoute';
import { AppShell } from '@/components/layout/AppShell';
import { LoginPage } from '@/pages/auth/LoginPage';
import { UnauthorizedPage } from '@/pages/auth/UnauthorizedPage';
import { StudentDashboardPage } from '@/pages/student/StudentDashboardPage';
import { MyRequestsPage } from '@/pages/student/MyRequestsPage';
import { OdTrackingPage } from '@/pages/student/OdTrackingPage';
import { NotificationsPage } from '@/pages/student/NotificationsPage';
import { FacultyDashboardPage } from '@/pages/faculty/FacultyDashboardPage';
import { LabAssistantDashboardPage } from '@/pages/lab-assistant/LabAssistantDashboardPage';
import { HodDashboardPage } from '@/pages/hod/HodDashboardPage';
import { ProfilePage } from '@/pages/shared/ProfilePage';
import { VerifyOdPage } from '@/pages/shared/VerifyOdPage';
import { NotFoundPage } from '@/pages/shared/NotFoundPage';
import { DashboardSkeleton } from '@/components/ui/LoadingSkeleton';

const ReportsPage = lazy(() =>
  import('@/pages/shared/ReportsPage').then((m) => ({ default: m.ReportsPage })),
);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 25_000,
      retry: 1,
    },
  },
});

function RootRedirect() {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-8">
        <DashboardSkeleton />
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  return <Navigate to={getHomePathForRole(user.role)} replace />;
}

function ShellOutlet() {
  return (
    <AppShell>
      <Outlet />
    </AppShell>
  );
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <MotionConfig reducedMotion="user">
          <ToastProvider>
            <AuthProvider>
              <BrowserRouter>
                <ToastNotification />
                <AnimatePresence mode="wait">
                  <Routes>
                    <Route path="/" element={<RootRedirect />} />
                    <Route path="/login" element={<LoginPage />} />
                    <Route path="/unauthorized" element={<UnauthorizedPage />} />

                    {/* Public QR verification portal */}
                    <Route path="/verify" element={<VerifyOdPage />} />
                    <Route path="/verify/:refCode" element={<VerifyOdPage />} />

                    {/* Student Portal */}
                    <Route element={<ProtectedRoute allowedRoles={['student']} />}>
                      <Route element={<ShellOutlet />}>
                        <Route path="/student" element={<StudentDashboardPage />} />
                        <Route path="/student/requests" element={<MyRequestsPage />} />
                        <Route path="/student/requests/:id" element={<OdTrackingPage />} />
                        <Route path="/student/notifications" element={<NotificationsPage />} />
                      </Route>
                    </Route>

                    {/* Faculty / Staff Portal */}
                    <Route element={<ProtectedRoute allowedRoles={['faculty']} />}>
                      <Route element={<ShellOutlet />}>
                        <Route path="/faculty" element={<FacultyDashboardPage />} />
                      </Route>
                    </Route>

                    {/* Lab Assistant Portal */}
                    <Route element={<ProtectedRoute allowedRoles={['lab_assistant']} />}>
                      <Route element={<ShellOutlet />}>
                        <Route path="/lab-assistant" element={<LabAssistantDashboardPage />} />
                      </Route>
                    </Route>

                    {/* HOD Portal */}
                    <Route element={<ProtectedRoute allowedRoles={['hod']} />}>
                      <Route element={<ShellOutlet />}>
                        <Route path="/hod" element={<HodDashboardPage />} />
                      </Route>
                    </Route>

                    {/* Staff, Lab Assistant & Faculty QR Scanner & Reports */}
                    <Route element={<ProtectedRoute allowedRoles={['faculty', 'lab_assistant', 'hod']} />}>
                      <Route element={<ShellOutlet />}>
                        <Route path="/scan" element={<VerifyOdPage />} />
                        <Route
                          path="/reports"
                          element={
                            <Suspense fallback={<DashboardSkeleton />}>
                              <ReportsPage />
                            </Suspense>
                          }
                        />
                      </Route>
                    </Route>

                    {/* Shared authenticated routes */}
                    <Route element={<ProtectedRoute />}>
                      <Route element={<ShellOutlet />}>
                        <Route path="/profile" element={<ProfilePage />} />
                        <Route path="/notifications" element={<NotificationsPage />} />
                        <Route path="/requests/:id" element={<OdTrackingPage />} />
                      </Route>
                    </Route>

                    <Route path="*" element={<NotFoundPage />} />
                  </Routes>
                </AnimatePresence>
              </BrowserRouter>
            </AuthProvider>
          </ToastProvider>
        </MotionConfig>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

export default App;

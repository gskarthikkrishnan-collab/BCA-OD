import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { AlertTriangle, LogOut, QrCode, ShieldCheck } from 'lucide-react';
import { useAuth, getHomePathForRole } from '@/contexts/AuthContext';
import { useStaffList } from '@/hooks/useAdminData';
import { BCA_DEPARTMENT, BCA_DEPARTMENT_ID, BCA_YEARS } from '@/lib/seedData';
import { ALLOWED_STUDENT_DOMAIN } from '@/lib/authPolicy';
import { completeProfileSchema, type CompleteProfileFormValues } from '@/lib/validation';
import { SurfaceGlowCard } from '@/components/ui/SurfaceGlowCard';
import { FormInput, FormSelect } from '@/components/ui/FormInput';
import { MorphingButton, type MorphButtonStatus } from '@/components/ui/MorphingButton';
import { AnimatedButton } from '@/components/ui/AnimatedButton';
import { BrandLogo } from '@/components/ui/BrandLogo';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { PageTransition } from '@/components/layout/PageTransition';
import type { UserRole } from '@/types/domain';

function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M12 10.2v3.9h5.45c-.24 1.25-.96 2.31-2.04 3.02l3.3 2.56c1.92-1.77 3.04-4.38 3.04-7.48 0-.72-.06-1.41-.19-2H12Z"
      />
      <path
        fill="#34A853"
        d="M12 22c2.75 0 5.06-.91 6.75-2.47l-3.3-2.56c-.91.61-2.08.98-3.45.98-2.65 0-4.9-1.79-5.7-4.2H2.89v2.64C4.57 19.72 8.01 22 12 22Z"
      />
      <path
        fill="#4A90E2"
        d="M6.3 13.75A5.95 5.95 0 0 1 5.98 12c0-.61.11-1.2.32-1.75V7.61H2.89A9.98 9.98 0 0 0 2 12c0 1.61.39 3.13 1.07 4.39l3.23-2.64Z"
      />
      <path
        fill="#FBBC05"
        d="M12 6.05c1.5 0 2.84.52 3.9 1.53l2.92-2.92C17.05 3.01 14.74 2 12 2 8.01 2 4.57 4.28 2.89 7.61l3.41 2.64c.8-2.41 3.05-4.2 5.7-4.2Z"
      />
    </svg>
  );
}

export function LoginPage() {
  const {
    user,
    pendingOnboarding,
    isConfigured,
    missingEnvKeys,
    signInWithGoogle,
    completeOnboarding,
    cancelOnboarding,
  } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [status, setStatus] = useState<MorphButtonStatus>('idle');
  const [authError, setAuthError] = useState<string | null>(null);

  const profileForm = useForm<CompleteProfileFormValues>({
    resolver: zodResolver(completeProfileSchema),
    defaultValues: {
      name: '',
      departmentId: BCA_DEPARTMENT_ID,
      registerNumber: '',
      year: 1,
      section: 'A',
      classAdvisorId: '',
    },
  });

  const { data: facultyOptions = [] } = useStaffList(BCA_DEPARTMENT_ID);

  useEffect(() => {
    if (user) {
      const from = (location.state as { from?: string } | null)?.from;
      const target = from && from !== '/login' ? from : getHomePathForRole(user.role);
      navigate(target, { replace: true });
    }
  }, [user, location.state, navigate]);

  useEffect(() => {
    if (pendingOnboarding) {
      profileForm.reset({
        name: pendingOnboarding.displayName,
        departmentId: BCA_DEPARTMENT_ID,
        registerNumber:
          pendingOnboarding.role === 'hod'
            ? 'HOD-BCA-001'
            : pendingOnboarding.role === 'faculty'
              ? 'FAC-BCA-001'
              : pendingOnboarding.role === 'lab_assistant'
                ? 'LAB-BCA-001'
                : '',
        year: 1,
        section: 'A',
        classAdvisorId: '',
      });
    }
  }, [pendingOnboarding, profileForm]);

  const redirectAfterAuth = (role: UserRole) => {
    const from = (location.state as { from?: string } | null)?.from;
    const target = from && from !== '/login' ? from : getHomePathForRole(role);
    navigate(target, { replace: true });
  };

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    setStatus('loading');
    try {
      const outcome = await signInWithGoogle();
      if (outcome.status === 'authenticated') {
        setStatus('success');
        setTimeout(() => redirectAfterAuth(outcome.profile.role), 420);
      } else {
        setStatus('idle');
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Google Sign-In failed.');
      setStatus('error');
      setTimeout(() => setStatus('idle'), 1500);
    }
  };

  const handleCompleteOnboarding = async (values: CompleteProfileFormValues) => {
    setAuthError(null);
    setStatus('loading');
    try {
      const profile = await completeOnboarding(values);
      setStatus('success');
      setTimeout(() => redirectAfterAuth(profile.role), 420);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to save profile.');
      setStatus('error');
      setTimeout(() => setStatus('idle'), 1500);
    }
  };

  return (
    <PageTransition className="min-h-[100dvh] flex flex-col justify-between bg-[var(--bg-canvas)] px-4 py-4 sm:py-6">
      <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <BrandLogo className="h-10 w-10" />
          <div className="min-w-0">
            <p className="text-sm font-semibold tracking-tight text-[var(--text-primary)] truncate">
              Digital OD
            </p>
            <p className="text-[11px] text-[var(--text-secondary)] truncate">
              <span className="sm:hidden">Alpha Group</span>
              <span className="hidden sm:inline">Alpha Group Institutional Portal</span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Link
            to="/verify"
            className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
          >
            <QrCode className="h-3.5 w-3.5 shrink-0" />
            <span className="sm:hidden">Verify</span>
            <span className="hidden sm:inline">Scan / Verify</span>
          </Link>
          <ThemeToggle compact />
        </div>
      </div>

      <div className="mx-auto my-6 w-full max-w-[430px] space-y-4">
        {!isConfigured && (
          <SurfaceGlowCard tone="pending" className="p-4 sm:p-5 space-y-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-[var(--status-pending)]">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>Firebase Configuration Required</span>
            </div>
            <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
              Copy <code className="font-mono">.env.example</code> to <code className="font-mono">.env</code>, fill in your Firebase project keys, and enable <strong>Google Sign-In</strong> in Firebase Auth:
            </p>
            <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-inset)] p-2.5 font-mono text-[11px] text-[var(--text-primary)] space-y-0.5">
              {missingEnvKeys.map((k) => (
                <div key={k}>{k}=</div>
              ))}
            </div>
          </SurfaceGlowCard>
        )}

        {pendingOnboarding ? (
          <SurfaceGlowCard
            tone={status === 'loading' ? 'processing' : status === 'success' ? 'approved' : 'neutral'}
            className="p-5 sm:p-7"
          >
            <div className="mb-5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--status-approved-border)] bg-[var(--status-approved-bg)] px-2.5 py-1 text-[11px] font-medium capitalize text-[var(--status-approved)]">
                  Verified Role:{' '}
                  {pendingOnboarding.role === 'faculty'
                    ? 'Faculty / Staff'
                    : pendingOnboarding.role === 'lab_assistant'
                      ? 'Lab Assistant'
                      : pendingOnboarding.role}
                </span>
                <button
                  type="button"
                  onClick={() => void cancelOnboarding()}
                  className="inline-flex items-center gap-1 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <LogOut className="h-3.5 w-3.5" /> Switch account
                </button>
              </div>
              <h1 className="text-lg font-semibold tracking-tight text-[var(--text-primary)]">
                Complete Your Institutional Profile
              </h1>
              <p className="text-xs text-[var(--text-secondary)]">
                Signed in as <strong className="text-[var(--text-primary)]">{pendingOnboarding.email}</strong>
              </p>
            </div>

            <form onSubmit={profileForm.handleSubmit(handleCompleteOnboarding)} className="space-y-3.5">
              <FormInput
                label="Full Name"
                error={profileForm.formState.errors.name?.message}
                {...profileForm.register('name')}
              />

              <div className="space-y-3.5">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-[var(--text-secondary)]">
                    Department
                  </label>
                  <div className="flex min-h-[42px] items-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3.5 py-2 text-sm font-medium leading-snug text-[var(--text-primary)]">
                    {BCA_DEPARTMENT.code} — {BCA_DEPARTMENT.name}
                  </div>
                  <input type="hidden" {...profileForm.register('departmentId')} />
                </div>

                <FormInput
                  label={pendingOnboarding.role === 'student' ? 'Register Number' : 'Staff / Faculty ID'}
                  placeholder={pendingOnboarding.role === 'student' ? 'e.g. 24BCA041' : 'e.g. FAC-BCA-001'}
                  error={profileForm.formState.errors.registerNumber?.message}
                  {...profileForm.register('registerNumber')}
                />
              </div>

              {pendingOnboarding.role === 'student' && (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <FormSelect
                      label="Year"
                      error={profileForm.formState.errors.year?.message}
                      {...profileForm.register('year', { valueAsNumber: true })}
                    >
                      {BCA_YEARS.map((yr) => (
                        <option key={yr} value={yr}>
                          {yr === 1 ? '1st Year' : yr === 2 ? '2nd Year' : '3rd Year'}
                        </option>
                      ))}
                    </FormSelect>
                    <FormInput
                      label="Section"
                      placeholder="A"
                      error={profileForm.formState.errors.section?.message}
                      {...profileForm.register('section')}
                    />
                  </div>

                  <FormSelect
                    label="Class Advisor / Mentor"
                    hint="Optional (Faculty or HOD)"
                    {...profileForm.register('classAdvisorId')}
                  >
                    <option value="">Any Department Faculty / HOD</option>
                    {facultyOptions.map((fac) => (
                      <option key={fac.uid} value={fac.uid}>
                        {fac.name} · {fac.role === 'hod' ? 'HOD' : 'Faculty'} ({fac.registerNumber ?? fac.email})
                      </option>
                    ))}
                  </FormSelect>
                </>
              )}

              {authError && (
                <div className="rounded-xl border border-[var(--status-rejected-border)] bg-[var(--status-rejected-bg)] px-3.5 py-2.5 text-xs text-[var(--status-rejected)]">
                  {authError}
                </div>
              )}

              <MorphingButton
                type="submit"
                status={status}
                idleLabel="Continue to Workspace"
                loadingLabel="Saving Profile..."
                successLabel="Profile Saved"
              />
            </form>
          </SurfaceGlowCard>
        ) : (
          <SurfaceGlowCard
            tone={status === 'loading' ? 'processing' : status === 'success' ? 'approved' : 'neutral'}
            className="p-5 sm:p-8 flex flex-col gap-5 sm:gap-6"
          >
            <div className="space-y-2 text-center">
              <div className="mx-auto inline-flex items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3 py-1 text-[11px] font-medium text-[var(--text-secondary)]">
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>Restricted to {ALLOWED_STUDENT_DOMAIN}</span>
              </div>
              <h1 className="pt-1 text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
                Sign in to Digital OD
              </h1>
              <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                Use your official <span className="font-medium text-[var(--text-primary)]">{ALLOWED_STUDENT_DOMAIN}</span> Google account (or authorized Faculty / HOD email) to continue.
              </p>
            </div>

            <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-inset)] p-4 text-xs space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[var(--text-secondary)]">Students</span>
                <span className="font-mono text-[11px] text-[var(--text-primary)]">
                  *{ALLOWED_STUDENT_DOMAIN}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[var(--text-secondary)]">Role Routing</span>
                <span className="text-[11px] text-[var(--text-primary)]">
                  Verified automatically via Google
                </span>
              </div>
            </div>

            {authError && (
              <div className="rounded-xl border border-[var(--status-rejected-border)] bg-[var(--status-rejected-bg)] px-3.5 py-2.5 text-xs text-[var(--status-rejected)]">
                {authError}
              </div>
            )}

            <AnimatedButton
              variant="primary"
              size="lg"
              fullWidth
              disabled={!isConfigured || status === 'loading'}
              isLoading={status === 'loading'}
              onClick={() => void handleGoogleSignIn()}
              className="h-12 text-sm font-semibold"
            >
              <GoogleMark />
              <span>
                {status === 'loading'
                  ? 'Connecting to Google...'
                  : status === 'success'
                    ? 'Signed In'
                    : 'Sign in with Google'}
              </span>
            </AnimatedButton>
          </SurfaceGlowCard>
        )}
      </div>

      <p className="text-center text-[11px] text-[var(--text-tertiary)]">
        Only authorized {ALLOWED_STUDENT_DOMAIN} and designated staff Google accounts are permitted.
      </p>
    </PageTransition>
  );
}

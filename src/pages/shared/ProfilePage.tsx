import { useNavigate } from 'react-router-dom';
import { LogOut, Shield, SunMoon } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from '@/contexts/ThemeContext';
import { PageTransition } from '@/components/layout/PageTransition';
import { SurfaceGlowCard } from '@/components/ui/SurfaceGlowCard';
import { AnimatedButton } from '@/components/ui/AnimatedButton';
import type { ThemeMode } from '@/types/theme';
import { cn } from '@/lib/utils';

export function ProfilePage() {
  const { user, signOut } = useAuth();
  const { mode, setMode } = useTheme();
  const navigate = useNavigate();

  if (!user) return null;

  const initials = user.name
    .split(' ')
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  const handleLogout = async () => {
    await signOut();
    navigate('/login', { replace: true });
  };

  return (
    <PageTransition className="space-y-5 max-w-2xl mx-auto">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
          Account Profile
        </h1>
        <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
          Verified academic identity and workspace preferences.
        </p>
      </div>

      <SurfaceGlowCard className="p-5 sm:p-6">
        <div className="flex items-center gap-4">
          {user.photoURL ? (
            <img
              src={user.photoURL}
              alt={user.name}
              referrerPolicy="no-referrer"
              className="h-14 w-14 shrink-0 rounded-full border border-[var(--border-hairline)] object-cover"
            />
          ) : (
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-base font-semibold text-[var(--text-primary)]">
              {initials}
            </div>
          )}
          <div className="min-w-0">
            <h2 className="truncate text-base font-semibold text-[var(--text-primary)]">{user.name}</h2>
            <p className="truncate text-xs text-[var(--text-secondary)]">{user.email}</p>
            <span className="mt-1.5 inline-flex items-center gap-1 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-2.5 py-0.5 text-[11px] font-medium capitalize text-[var(--text-primary)]">
              <Shield className="h-3 w-3" />
              {user.role === 'faculty'
                ? 'Faculty / Staff'
                : user.role === 'lab_assistant'
                  ? 'Lab Assistant'
                  : user.role}
            </span>
          </div>
        </div>

        <div className="mt-6 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-inset)] p-4 text-xs space-y-2.5">
          <div className="flex justify-between gap-4">
            <span className="shrink-0 text-[var(--text-secondary)]">Register / Staff ID</span>
            <span className="min-w-0 break-words font-mono font-medium text-[var(--text-primary)]">
              {user.registerNumber ?? '—'}
            </span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="shrink-0 text-[var(--text-secondary)]">Department</span>
            <span className="min-w-0 break-words text-right font-medium text-[var(--text-primary)]">
              {user.departmentName ?? user.departmentCode ?? user.departmentId}
            </span>
          </div>
          {user.role === 'student' && (
            <div className="flex justify-between gap-4">
              <span className="shrink-0 text-[var(--text-secondary)]">Year &amp; Section</span>
              <span className="text-right font-medium text-[var(--text-primary)]">
                Year {user.year ?? 1} · Section {user.section ?? 'A'}
              </span>
            </div>
          )}
          <div className="flex justify-between gap-4">
            <span className="shrink-0 text-[var(--text-secondary)]">Account Status</span>
            <span className="font-medium text-[var(--status-approved)]">
              {user.isActive ? 'Active' : 'Inactive'}
            </span>
          </div>
        </div>
      </SurfaceGlowCard>

      <SurfaceGlowCard className="p-5 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--bg-elevated)] text-[var(--text-primary)]">
            <SunMoon className="h-4 w-4" />
          </div>
          <div>
            <p className="text-xs font-semibold text-[var(--text-primary)]">Appearance</p>
            <p className="text-[11px] text-[var(--text-secondary)]">
              Switch between dark obsidian and crisp light mode.
            </p>
          </div>
        </div>

        <div className="grid w-full grid-cols-3 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-inset)] p-1 sm:inline-flex sm:w-auto">
          {(['light', 'dark', 'system'] as ThemeMode[]).map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => setMode(option)}
              className={cn(
                'rounded-full px-3 py-1.5 sm:py-1 text-xs font-medium capitalize transition-colors cursor-pointer text-center',
                mode === option
                  ? 'bg-[var(--bg-card)] text-[var(--text-primary)] shadow-xs'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
              )}
            >
              {option}
            </button>
          ))}
        </div>
      </SurfaceGlowCard>

      <div className="flex justify-end pt-1">
        <AnimatedButton variant="danger" onClick={handleLogout} className="w-full sm:w-auto">
          <LogOut className="h-4 w-4" />
          <span>Sign Out</span>
        </AnimatedButton>
      </div>
    </PageTransition>
  );
}

import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import { Check, CheckCircle2, FileSpreadsheet, Plus, QrCode, RotateCcw, Search, ShieldCheck, Trash2, Users, X } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import {
  useDeleteOdMutation,
  useHodOverrideOdMutation,
  useOdRequests,
  useReviewOdMutation,
} from '@/hooks/useOdRequests';
import {
  useDepartmentUsers,
  useSystemSettings,
  useUpdateRoleAllowlistMutation,
  useUpdateUserRoleAndPermissionsMutation,
} from '@/hooks/useAdminData';
import { FACULTY_EMAILS, HOD_EMAIL, LAB_ASSISTANT_EMAILS, normalizeEmail } from '@/lib/authPolicy';
import { calculateOdDays } from '@/lib/utils';
import { SPRING_SNAPPY, staggerContainer, staggerItem } from '@/lib/motion';
import { cn } from '@/lib/utils';
import { PageTransition } from '@/components/layout/PageTransition';
import { SurfaceGlowCard } from '@/components/ui/SurfaceGlowCard';
import { RequestCard } from '@/components/od/RequestCard';
import { CompletionModal } from '@/components/od/CompletionModal';
import { AnimatedButton } from '@/components/ui/AnimatedButton';
import { ConfirmationDialog } from '@/components/ui/ConfirmationDialog';
import { DashboardSkeleton } from '@/components/ui/LoadingSkeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import type { HodOverrideTargetStatus } from '@/services/firebase/odService';
import type { OdRequest, UserRole } from '@/types/domain';

type HodTab = 'pending_hod' | 'partially_approved' | 'approved' | 'rejected' | 'all' | 'staff';

export function HodDashboardPage() {
  const { user } = useAuth();
  const { showToast, updateToast } = useToast();
  const navigate = useNavigate();
  const { data: requests = [], isLoading } = useOdRequests();
  const { data: settings } = useSystemSettings();
  const { data: deptUsers = [] } = useDepartmentUsers(user?.departmentId);
  const updateAllowlistMutation = useUpdateRoleAllowlistMutation();
  const updateUserPermissionsMutation = useUpdateUserRoleAndPermissionsMutation();
  const reviewMutation = useReviewOdMutation();
  const hodOverrideMutation = useHodOverrideOdMutation();
  const deleteOdMutation = useDeleteOdMutation();

  const [tab, setTab] = useState<HodTab>('pending_hod');
  const [search, setSearch] = useState('');
  const [dialogTarget, setDialogTarget] = useState<{
    request: OdRequest;
    decision: 'approve' | 'reject';
  } | null>(null);
  const [overrideTarget, setOverrideTarget] = useState<{
    request: OdRequest;
    nextStatus: HodOverrideTargetStatus;
    title: string;
    description: string;
    confirmLabel: string;
    tone: 'approve' | 'reject' | 'neutral';
    requireReason?: boolean;
  } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<OdRequest | null>(null);
  const [completionTarget, setCompletionTarget] = useState<OdRequest | null>(null);
  const [newFacultyEmail, setNewFacultyEmail] = useState('');
  const [newLabEmail, setNewLabEmail] = useState('');
  const [userSearch, setUserSearch] = useState('');

  const dynamicFacultyEmails = useMemo(
    () => (settings?.facultyEmails ?? []).map((e) => normalizeEmail(e)).filter(Boolean),
    [settings?.facultyEmails],
  );
  const removedFacultyEmails = useMemo(
    () => (settings?.removedFacultyEmails ?? []).map((e) => normalizeEmail(e)).filter(Boolean),
    [settings?.removedFacultyEmails],
  );
  const dynamicLabEmails = useMemo(
    () => (settings?.labAssistantEmails ?? []).map((e) => normalizeEmail(e)).filter(Boolean),
    [settings?.labAssistantEmails],
  );
  const builtInFacultySet = useMemo(
    () => new Set(FACULTY_EMAILS.map((e) => normalizeEmail(e))),
    [],
  );
  const removedFacultySet = useMemo(
    () => new Set(removedFacultyEmails),
    [removedFacultyEmails],
  );
  const allFacultyEmails = useMemo(() => {
    const fromAllowlist = [...FACULTY_EMAILS.map((e) => normalizeEmail(e)), ...dynamicFacultyEmails].filter(
      (e) => e && !removedFacultySet.has(e),
    );
    const fromAssignedUsers = deptUsers
      .filter((u) => u.role === 'faculty')
      .map((u) => normalizeEmail(u.email));
    return Array.from(new Set([...fromAllowlist, ...fromAssignedUsers])).sort();
  }, [dynamicFacultyEmails, removedFacultySet, deptUsers]);
  const allLabEmails = useMemo(
    () => Array.from(new Set([...LAB_ASSISTANT_EMAILS.map((e) => normalizeEmail(e)), ...dynamicLabEmails])).sort(),
    [dynamicLabEmails],
  );
  const filteredDeptUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return deptUsers;
    return deptUsers.filter(
      (u) =>
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.registerNumber ?? '').toLowerCase().includes(q),
    );
  }, [deptUsers, userSearch]);

  const pendingHod = useMemo(
    () =>
      requests.filter(
        (r) =>
          r.status === 'pending_coordinator' ||
          r.status === 'pending_faculty' ||
          r.status === 'pending_hod',
      ),
    [requests],
  );
  const partiallyApprovedDept = useMemo(
    () => requests.filter((r) => r.status === 'partially_approved'),
    [requests],
  );
  const approvedDept = useMemo(
    () => requests.filter((r) => r.status === 'approved'),
    [requests],
  );
  const rejectedDept = useMemo(
    () =>
      requests.filter(
        (r) => r.status === 'rejected_by_faculty' || r.status === 'rejected_by_hod',
      ),
    [requests],
  );
  const totalApprovedDays = useMemo(
    () =>
      approvedDept.reduce(
        (sum, r) => sum + calculateOdDays(r.odStartDate, r.odEndDate, r.durationType),
        0,
      ),
    [approvedDept],
  );

  const filteredList = useMemo(() => {
    const base =
      tab === 'pending_hod'
        ? pendingHod
        : tab === 'partially_approved'
          ? partiallyApprovedDept
          : tab === 'approved'
            ? approvedDept
            : tab === 'rejected'
              ? rejectedDept
              : requests.filter((r) => r.status !== 'draft');
    const q = search.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (r) =>
        r.eventName.toLowerCase().includes(q) ||
        (r.workTitle ?? '').toLowerCase().includes(q) ||
        (r.activityName ?? '').toLowerCase().includes(q) ||
        (r.sportName ?? '').toLowerCase().includes(q) ||
        (r.representationLevel ?? '').toLowerCase().includes(q) ||
        (r.internalWorkType ?? '').toLowerCase().includes(q) ||
        (r.assignedFacultyName ?? '').toLowerCase().includes(q) ||
        (r.sportsCoordinatorName ?? '').toLowerCase().includes(q) ||
        r.studentSnapshot.name.toLowerCase().includes(q) ||
        r.studentSnapshot.registerNumber.toLowerCase().includes(q),
    );
  }, [tab, pendingHod, partiallyApprovedDept, approvedDept, rejectedDept, requests, search]);

  if (isLoading || !user) return <DashboardSkeleton />;

  const isValidEmail = (email: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

  const handleAddFacultyEmail = async () => {
    const email = normalizeEmail(newFacultyEmail);
    if (!isValidEmail(email)) {
      showToast({ variant: 'error', title: 'Invalid email', description: 'Enter a valid faculty email address.' });
      return;
    }
    if (email === normalizeEmail(HOD_EMAIL)) {
      showToast({ variant: 'info', title: 'Already HOD', description: 'This email already has HOD access.' });
      return;
    }
    if (allFacultyEmails.includes(email)) {
      showToast({ variant: 'info', title: 'Already added', description: `${email} already has Faculty access.` });
      return;
    }
    try {
      const nextFacultyEmails = builtInFacultySet.has(email)
        ? dynamicFacultyEmails
        : Array.from(new Set([...dynamicFacultyEmails, email]));
      const nextRemovedFaculty = removedFacultyEmails.filter((e) => e !== email);
      await updateAllowlistMutation.mutateAsync({
        facultyEmails: nextFacultyEmails,
        removedFacultyEmails: nextRemovedFaculty,
        labAssistantEmails: dynamicLabEmails,
        facultyApprovalAccess: {
          ...(settings?.facultyApprovalAccess ?? {}),
          [email]: settings?.facultyApprovalAccess?.[email] ?? true,
        },
      });
      setNewFacultyEmail('');
      showToast({ variant: 'success', title: 'Faculty access granted', description: email });
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Could not add faculty',
        description: err instanceof Error ? err.message : 'Update failed.',
      });
    }
  };

  const handleRemoveFacultyEmail = async (email: string) => {
    try {
      const nextRemoved = builtInFacultySet.has(email)
        ? Array.from(new Set([...removedFacultyEmails, email]))
        : removedFacultyEmails.filter((e) => e !== email);
      await updateAllowlistMutation.mutateAsync({
        facultyEmails: dynamicFacultyEmails.filter((e) => e !== email),
        removedFacultyEmails: nextRemoved,
        labAssistantEmails: dynamicLabEmails,
      });
      showToast({ variant: 'success', title: 'Faculty access removed', description: email });
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Could not remove faculty',
        description: err instanceof Error ? err.message : 'Update failed.',
      });
    }
  };

  const handleToggleApprovalAccess = async (email: string, nextCanApprove: boolean) => {
    const profile = deptUsers.find((u) => normalizeEmail(u.email) === email);
    try {
      await updateUserPermissionsMutation.mutateAsync({
        uid: profile?.uid,
        email,
        canApprove: nextCanApprove,
      });
      showToast({
        variant: 'success',
        title: nextCanApprove ? 'Approval access granted' : 'Approval access revoked',
        description: profile?.name ? `${profile.name} (${email})` : email,
      });
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Could not update approval access',
        description: err instanceof Error ? err.message : 'Update failed.',
      });
    }
  };

  const handleAssignRole = async (
    targetUser: { uid: string; name: string; email: string; canApprove?: boolean },
    nextRole: UserRole,
  ) => {
    if (normalizeEmail(targetUser.email) === normalizeEmail(HOD_EMAIL) || targetUser.uid === user?.uid) {
      showToast({
        variant: 'info',
        title: 'Primary HOD protected',
        description: 'Cannot reassign the primary HOD account role.',
      });
      return;
    }
    try {
      await updateUserPermissionsMutation.mutateAsync({
        uid: targetUser.uid,
        email: targetUser.email,
        role: nextRole,
        ...(nextRole === 'faculty' && targetUser.canApprove === undefined ? { canApprove: true } : {}),
      });
      showToast({
        variant: 'success',
        title: 'Role updated',
        description: `${targetUser.name} is now ${nextRole.replace('_', ' ').toUpperCase()}.`,
      });
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Could not assign role',
        description: err instanceof Error ? err.message : 'Update failed.',
      });
    }
  };

  const handleAddLabEmail = async () => {
    const email = normalizeEmail(newLabEmail);
    if (!isValidEmail(email)) {
      showToast({ variant: 'error', title: 'Invalid email', description: 'Enter a valid Lab Assistant email address.' });
      return;
    }
    if (allLabEmails.includes(email)) {
      showToast({ variant: 'info', title: 'Already added', description: `${email} already has Lab Assistant access.` });
      return;
    }
    try {
      await updateAllowlistMutation.mutateAsync({
        facultyEmails: dynamicFacultyEmails,
        removedFacultyEmails,
        labAssistantEmails: [...dynamicLabEmails, email],
      });
      setNewLabEmail('');
      showToast({ variant: 'success', title: 'Lab Assistant added', description: email });
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Could not add Lab Assistant',
        description: err instanceof Error ? err.message : 'Update failed.',
      });
    }
  };

  const handleRemoveLabEmail = async (email: string) => {
    try {
      await updateAllowlistMutation.mutateAsync({
        facultyEmails: dynamicFacultyEmails,
        removedFacultyEmails,
        labAssistantEmails: dynamicLabEmails.filter((e) => e !== email),
      });
      showToast({ variant: 'success', title: 'Lab Assistant removed', description: email });
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Could not remove Lab Assistant',
        description: err instanceof Error ? err.message : 'Update failed.',
      });
    }
  };

  const handleConfirmDecision = async (comments?: string) => {
    if (!dialogTarget) return;
    const { request, decision } = dialogTarget;
    const toastId = showToast({
      variant: 'pending',
      title: decision === 'approve' ? 'Granting initial approval...' : 'Declining request...',
      description: request.studentSnapshot.name,
    });
    try {
      const updated = await reviewMutation.mutateAsync({
        requestId: request.id,
        decision,
        comments,
      });
      updateToast(toastId, {
        variant: 'success',
        title:
          decision === 'approve'
            ? updated.status === 'partially_approved'
              ? 'Partially Approved · Awaiting Event Completion'
              : 'Stage Verified'
            : 'OD Declined by HOD',
        description: `${request.studentSnapshot.name} · ${request.eventName}`,
      });
    } catch (err) {
      updateToast(toastId, {
        variant: 'error',
        title: 'Approval error',
        description: err instanceof Error ? err.message : 'Could not update request.',
      });
      throw err;
    }
  };

  const handleConfirmOverride = async (comments?: string) => {
    if (!overrideTarget) return;
    const { request, nextStatus } = overrideTarget;
    const actionLabel =
      nextStatus === 'approved'
        ? 'Direct approving OD...'
        : nextStatus === 'rejected_by_hod'
          ? 'Revoking / rejecting OD...'
          : nextStatus === 'pending_faculty'
            ? 'Reopening request...'
            : 'Updating status...';
    const toastId = showToast({
      variant: 'pending',
      title: actionLabel,
      description: request.studentSnapshot.name,
    });
    try {
      await hodOverrideMutation.mutateAsync({
        requestId: request.id,
        nextStatus,
        comments,
      });
      updateToast(toastId, {
        variant: 'success',
        title:
          nextStatus === 'approved'
            ? 'OD Approved (HOD Override)'
            : nextStatus === 'rejected_by_hod'
              ? 'OD Revoked / Rejected by HOD'
              : nextStatus === 'pending_faculty'
                ? 'OD Reopened to Pending'
                : 'OD Status Updated',
        description: `${request.studentSnapshot.name} · ${request.eventName}`,
      });
    } catch (err) {
      updateToast(toastId, {
        variant: 'error',
        title: 'Override failed',
        description: err instanceof Error ? err.message : 'Could not update request status.',
      });
      throw err;
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    const req = deleteTarget;
    const toastId = showToast({
      variant: 'pending',
      title: 'Deleting OD record...',
      description: req.studentSnapshot.name,
    });
    try {
      await deleteOdMutation.mutateAsync(req.id);
      updateToast(toastId, {
        variant: 'success',
        title: 'OD Record Deleted',
        description: `${req.studentSnapshot.name} · ${req.eventName}`,
      });
    } catch (err) {
      updateToast(toastId, {
        variant: 'error',
        title: 'Delete failed',
        description: err instanceof Error ? err.message : 'Could not delete OD record.',
      });
      throw err;
    }
  };

  const openDirectApprove = (req: OdRequest, isFromRejected = false) =>
    setOverrideTarget({
      request: req,
      nextStatus: 'approved',
      title: isFromRejected ? 'Override & Approve OD' : 'Direct Final Approval',
      description: `${req.studentSnapshot.name} (${req.studentSnapshot.registerNumber}) · ${req.eventName}. This will immediately finalize the OD as Approved and issue its QR verification record.`,
      confirmLabel: isFromRejected ? 'Override & Approve' : 'Direct Approve',
      tone: 'approve',
      requireReason: false,
    });

  const openRevokeReject = (req: OdRequest) =>
    setOverrideTarget({
      request: req,
      nextStatus: 'rejected_by_hod',
      title: req.status === 'approved' ? 'Revoke Approved OD' : 'Reject / Revoke OD',
      description: `${req.studentSnapshot.name} (${req.studentSnapshot.registerNumber}) · ${req.eventName}. This will mark the OD as Rejected by HOD and invalidate any issued QR pass.`,
      confirmLabel: 'Confirm Revoke / Reject',
      tone: 'reject',
      requireReason: true,
    });

  const openReopen = (req: OdRequest) =>
    setOverrideTarget({
      request: req,
      nextStatus: 'pending_faculty',
      title: 'Reopen OD Request',
      description: `${req.studentSnapshot.name} (${req.studentSnapshot.registerNumber}) · ${req.eventName}. Status will be moved back to Pending Review.`,
      confirmLabel: 'Reopen to Pending',
      tone: 'neutral',
      requireReason: false,
    });

  return (
    <PageTransition className="space-y-5 sm:space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="text-xs font-medium text-[var(--text-secondary)]">
            Head of Department Portal · {user.departmentCode}
          </p>
          <h1 className="mt-0.5 text-xl sm:text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
            {user.name}
          </h1>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            {user.departmentName ?? user.departmentCode}
          </p>
        </div>

        <div className="flex flex-wrap gap-2 w-full sm:w-auto">
          <AnimatedButton
            variant="secondary"
            size="sm"
            onClick={() => navigate('/scan')}
            className="flex-1 sm:flex-none"
          >
            <QrCode className="h-3.5 w-3.5" />
            <span>Scan QR</span>
          </AnimatedButton>
          <AnimatedButton
            variant="primary"
            size="sm"
            onClick={() => navigate('/reports')}
            className="flex-1 sm:flex-none"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            <span>Department Reports</span>
          </AnimatedButton>
        </div>
      </div>

      {/* Department Compact Summary */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 sm:gap-3">
        <SurfaceGlowCard tone={pendingHod.length > 0 ? 'pending' : 'neutral'} className="p-3 sm:p-4">
          <p className="text-[11px] font-medium text-[var(--text-secondary)]">Pending</p>
          <p className="mt-0.5 sm:mt-1 text-lg sm:text-xl font-semibold tabular-nums text-[var(--text-primary)]">
            {pendingHod.length}
          </p>
        </SurfaceGlowCard>
        <SurfaceGlowCard tone={partiallyApprovedDept.length > 0 ? 'pending' : 'neutral'} className="p-3 sm:p-4">
          <p className="text-[11px] font-medium text-[var(--text-secondary)]">Partial</p>
          <p className="mt-0.5 sm:mt-1 text-lg sm:text-xl font-semibold tabular-nums text-[var(--text-primary)]">
            {partiallyApprovedDept.length}
          </p>
        </SurfaceGlowCard>
        <SurfaceGlowCard tone={approvedDept.length > 0 ? 'approved' : 'neutral'} className="p-3 sm:p-4">
          <p className="text-[11px] font-medium text-[var(--text-secondary)]">Completed</p>
          <p className="mt-0.5 sm:mt-1 text-lg sm:text-xl font-semibold tabular-nums text-[var(--text-primary)]">
            {approvedDept.length}
          </p>
        </SurfaceGlowCard>
        <SurfaceGlowCard tone={rejectedDept.length > 0 ? 'rejected' : 'neutral'} className="p-3 sm:p-4">
          <p className="text-[11px] font-medium text-[var(--text-secondary)]">Rejected</p>
          <p className="mt-0.5 sm:mt-1 text-lg sm:text-xl font-semibold tabular-nums text-[var(--text-primary)]">
            {rejectedDept.length}
          </p>
        </SurfaceGlowCard>
        <SurfaceGlowCard className="col-span-2 sm:col-span-1 p-3 sm:p-4">
          <p className="text-[11px] font-medium text-[var(--text-secondary)]">OD Days</p>
          <p className="mt-0.5 sm:mt-1 text-lg sm:text-xl font-semibold tabular-nums text-[var(--text-primary)]">
            {totalApprovedDays}
          </p>
        </SurfaceGlowCard>
      </div>

      {/* Tabs + Search */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="inline-flex max-w-full overflow-x-auto no-scrollbar rounded-full border border-[var(--border-hairline)] bg-[var(--bg-card)] p-1">
          {(
            [
              { id: 'pending_hod', label: `Pending (${pendingHod.length})` },
              { id: 'partially_approved', label: `Partial (${partiallyApprovedDept.length})` },
              { id: 'approved', label: `Completed (${approvedDept.length})` },
              { id: 'rejected', label: `Rejected (${rejectedDept.length})` },
              { id: 'all', label: 'All' },
              { id: 'staff', label: 'Staff & Roles' },
            ] as const
          ).map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={cn(
                  'relative shrink-0 whitespace-nowrap rounded-full px-3 sm:px-3.5 py-1.5 text-xs font-medium cursor-pointer text-center',
                  active ? 'text-[var(--text-primary)]' : 'text-[var(--text-secondary)]',
                )}
              >
                {active && (
                  <motion.span
                    layoutId="hod-tab-pill"
                    transition={SPRING_SNAPPY}
                    className="absolute inset-0 rounded-full bg-[var(--bg-elevated)] border border-[var(--border-hairline)]"
                  />
                )}
                <span className="relative z-10">{item.label}</span>
              </button>
            );
          })}
        </div>

        {tab !== 'staff' && (
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-tertiary)]" />
            <input
              type="search"
              placeholder="Filter student, reg no, event..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-10 sm:h-9 w-full rounded-full border border-[var(--border-hairline)] bg-[var(--bg-card)] pl-8 pr-3 text-base sm:text-xs text-[var(--text-primary)] focus:border-[var(--border-strong)] focus:outline-none"
            />
          </div>
        )}
      </div>

      {tab === 'staff' ? (
        <div className="space-y-4">
          {/* Faculty Management */}
          <SurfaceGlowCard className="p-4 sm:p-5 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5">
                  <Users className="h-4 w-4" />
                  <span>Faculty Management</span>
                </h2>
                <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                  Add, manage, and remove authorized Faculty members using their Google email addresses.
                </p>
              </div>
              <span className="rounded-full bg-[var(--bg-elevated)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]">
                {allFacultyEmails.length} Faculty
              </span>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="email"
                placeholder="faculty@college.edu or gmail address..."
                value={newFacultyEmail}
                onChange={(e) => setNewFacultyEmail(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void handleAddFacultyEmail();
                }}
                className="h-10 flex-1 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-4 text-xs text-[var(--text-primary)] focus:border-[var(--border-strong)] focus:outline-none"
              />
              <AnimatedButton
                variant="primary"
                size="sm"
                onClick={() => void handleAddFacultyEmail()}
                disabled={updateAllowlistMutation.isPending}
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Faculty</span>
              </AnimatedButton>
            </div>

            <div className="divide-y divide-[var(--border-hairline)]/60 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-inset)]">
              {allFacultyEmails.map((email) => {
                const isCore = builtInFacultySet.has(email);
                const profile = deptUsers.find((u) => normalizeEmail(u.email) === email);
                const canApprove =
                  settings?.facultyApprovalAccess?.[email] ?? profile?.canApprove ?? true;
                return (
                  <div
                    key={email}
                    className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-[var(--text-primary)] truncate">
                        {profile?.name ? `${profile.name} · ` : ''}
                        <span className="font-mono text-[11px]">{email}</span>
                      </p>
                      <p className="text-[11px] text-[var(--text-secondary)]">
                        {profile ? 'Registered Faculty Account' : 'Authorized · Awaiting first sign-in'}
                        {isCore ? ' · Core Allowlist' : ' · Added by HOD'}
                        {' · '}
                        <span className={canApprove ? 'text-emerald-600 font-medium' : 'text-amber-600 font-medium'}>
                          {canApprove ? 'Approval Access: Granted' : 'Approval Access: Revoked'}
                        </span>
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <AnimatedButton
                        variant={canApprove ? 'secondary' : 'primary'}
                        size="sm"
                        onClick={() => void handleToggleApprovalAccess(email, !canApprove)}
                        disabled={updateUserPermissionsMutation.isPending}
                      >
                        <ShieldCheck className="h-3 w-3" />
                        <span>{canApprove ? 'Revoke Approval' : 'Grant Approval'}</span>
                      </AnimatedButton>
                      <AnimatedButton
                        variant="danger"
                        size="sm"
                        onClick={() => void handleRemoveFacultyEmail(email)}
                        disabled={updateAllowlistMutation.isPending}
                      >
                        <Trash2 className="h-3 w-3" />
                        <span>Remove</span>
                      </AnimatedButton>
                    </div>
                  </div>
                );
              })}
            </div>
          </SurfaceGlowCard>

          {/* Lab Assistant Management */}
          <SurfaceGlowCard className="p-4 sm:p-5 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5">
                  <ShieldCheck className="h-4 w-4" />
                  <span>Lab Assistant Access</span>
                </h2>
                <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                  Authorized Lab Assistants can view partially approved ODs, upload shared event proofs, and confirm final OD completion.
                </p>
              </div>
              <span className="rounded-full bg-[var(--bg-elevated)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]">
                {allLabEmails.length} Assigned
              </span>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="email"
                placeholder="labassistant@college.edu or gmail address..."
                value={newLabEmail}
                onChange={(e) => setNewLabEmail(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void handleAddLabEmail();
                }}
                className="h-10 flex-1 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-4 text-xs text-[var(--text-primary)] focus:border-[var(--border-strong)] focus:outline-none"
              />
              <AnimatedButton
                variant="primary"
                size="sm"
                onClick={() => void handleAddLabEmail()}
                disabled={updateAllowlistMutation.isPending}
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Lab Assistant</span>
              </AnimatedButton>
            </div>

            {allLabEmails.length === 0 ? (
              <p className="rounded-xl border border-[var(--status-pending-border)] bg-[var(--status-pending-bg)]/60 p-3 text-xs text-[var(--text-secondary)]">
                No Lab Assistant email configured yet. Add the authorized email above to enable the dedicated Lab Assistant dashboard.
              </p>
            ) : (
              <div className="divide-y divide-[var(--border-hairline)]/60 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-inset)]">
                {allLabEmails.map((email) => {
                  const profile = deptUsers.find((u) => normalizeEmail(u.email) === email);
                  return (
                    <div
                      key={email}
                      className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-medium text-[var(--text-primary)] truncate">
                          {profile?.name ? `${profile.name} · ` : ''}
                          <span className="font-mono text-[11px]">{email}</span>
                        </p>
                        <p className="text-[11px] text-[var(--text-secondary)]">
                          {profile ? 'Registered Lab Assistant Account' : 'Authorized · Awaiting first sign-in'}
                        </p>
                      </div>
                      <AnimatedButton
                        variant="danger"
                        size="sm"
                        onClick={() => void handleRemoveLabEmail(email)}
                        disabled={updateAllowlistMutation.isPending}
                      >
                        <Trash2 className="h-3 w-3" />
                        <span>Remove</span>
                      </AnimatedButton>
                    </div>
                  );
                })}
              </div>
            )}
          </SurfaceGlowCard>

          {/* Department Users & Role Assignment */}
          <SurfaceGlowCard className="p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5">
                  <Users className="h-4 w-4" />
                  <span>Department Users &amp; Role Assignment</span>
                </h2>
                <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                  Assign roles (Student, Faculty, Lab Assistant, or HOD) to registered department users.
                </p>
              </div>
              <span className="rounded-full bg-[var(--bg-elevated)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]">
                {deptUsers.length} Users
              </span>
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-tertiary)]" />
              <input
                type="search"
                placeholder="Search user by name, email, or register number..."
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                className="h-10 w-full rounded-full border border-[var(--border-hairline)] bg-[var(--bg-inset)] pl-9 pr-4 text-xs text-[var(--text-primary)] focus:border-[var(--border-strong)] focus:outline-none"
              />
            </div>

            {filteredDeptUsers.length === 0 ? (
              <p className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-inset)] p-3 text-xs text-[var(--text-secondary)]">
                No department users match your search.
              </p>
            ) : (
              <div className="divide-y divide-[var(--border-hairline)]/60 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-inset)]">
                {filteredDeptUsers.map((deptUser) => {
                  const isProtectedHod =
                    normalizeEmail(deptUser.email) === normalizeEmail(HOD_EMAIL) ||
                    deptUser.uid === user?.uid;
                  return (
                    <div
                      key={deptUser.uid}
                      className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-medium text-[var(--text-primary)] truncate">
                          {deptUser.name}
                          {deptUser.registerNumber ? ` (${deptUser.registerNumber})` : ''}
                        </p>
                        <p className="text-[11px] text-[var(--text-secondary)] font-mono truncate">
                          {deptUser.email}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <select
                          aria-label={`Assign role for ${deptUser.name}`}
                          value={deptUser.role}
                          disabled={isProtectedHod || updateUserPermissionsMutation.isPending}
                          onChange={(e) =>
                            void handleAssignRole(deptUser, e.target.value as UserRole)
                          }
                          className="h-8 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 text-xs font-medium text-[var(--text-primary)] disabled:opacity-60 cursor-pointer"
                        >
                          <option value="student">Student</option>
                          <option value="faculty">Faculty</option>
                          <option value="lab_assistant">Lab Assistant</option>
                          <option value="hod">HOD</option>
                        </select>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </SurfaceGlowCard>
        </div>
      ) : filteredList.length === 0 ? (
        <EmptyState
          icon={ShieldCheck}
          title={search.trim() ? 'No matching applications' : 'No applications in this queue'}
          description={
            search.trim()
              ? `No applications match "${search.trim()}". Try clearing the search filter.`
              : 'Student On-Duty requests appear here based on their current workflow status.'
          }
        />
      ) : (
        <motion.div
          variants={staggerContainer}
          initial="hidden"
          animate="visible"
          className="space-y-3"
        >
          {filteredList.map((req) => (
            <motion.div key={req.id} variants={staggerItem}>
              <RequestCard
                request={req}
                showStudent
                onTrack={(r) => navigate(`/requests/${r.id}`)}
                footerActions={
                  <>
                    {req.status === 'pending_coordinator' ||
                    req.status === 'pending_faculty' ||
                    req.status === 'pending_hod' ? (
                      <>
                        <AnimatedButton
                          variant="danger"
                          size="sm"
                          className="h-9 sm:h-8"
                          onClick={() => setDialogTarget({ request: req, decision: 'reject' })}
                        >
                          <X className="h-3.5 w-3.5" />
                          <span>Reject</span>
                        </AnimatedButton>
                        <AnimatedButton
                          variant="secondary"
                          size="sm"
                          className="h-9 sm:h-8"
                          onClick={() => setDialogTarget({ request: req, decision: 'approve' })}
                        >
                          <Check className="h-3.5 w-3.5" />
                          <span>
                            {req.status === 'pending_coordinator' ? 'Verify Activity' : 'Approve (Initial)'}
                          </span>
                        </AnimatedButton>
                        <AnimatedButton
                          variant="primary"
                          size="sm"
                          className="h-9 sm:h-8"
                          onClick={() => openDirectApprove(req)}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>Direct Approve</span>
                        </AnimatedButton>
                      </>
                    ) : req.status === 'partially_approved' ? (
                      <>
                        <AnimatedButton
                          variant="danger"
                          size="sm"
                          className="h-9 sm:h-8"
                          onClick={() => openRevokeReject(req)}
                        >
                          <X className="h-3.5 w-3.5" />
                          <span>Reject / Revoke</span>
                        </AnimatedButton>
                        <AnimatedButton
                          variant="primary"
                          size="sm"
                          className="h-9 sm:h-8"
                          onClick={() => setCompletionTarget(req)}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>Complete OD</span>
                        </AnimatedButton>
                      </>
                    ) : req.status === 'approved' ? (
                      <>
                        <AnimatedButton
                          variant="secondary"
                          size="sm"
                          className="h-9 sm:h-8"
                          onClick={() => openReopen(req)}
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          <span>Reopen</span>
                        </AnimatedButton>
                        <AnimatedButton
                          variant="danger"
                          size="sm"
                          className="h-9 sm:h-8"
                          onClick={() => openRevokeReject(req)}
                        >
                          <X className="h-3.5 w-3.5" />
                          <span>Revoke / Reject</span>
                        </AnimatedButton>
                      </>
                    ) : req.status === 'rejected_by_faculty' || req.status === 'rejected_by_hod' ? (
                      <>
                        <AnimatedButton
                          variant="secondary"
                          size="sm"
                          className="h-9 sm:h-8"
                          onClick={() => openReopen(req)}
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          <span>Reopen</span>
                        </AnimatedButton>
                        <AnimatedButton
                          variant="primary"
                          size="sm"
                          className="h-9 sm:h-8"
                          onClick={() => openDirectApprove(req, true)}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>Override &amp; Approve</span>
                        </AnimatedButton>
                      </>
                    ) : null}
                    <AnimatedButton
                      variant="danger"
                      size="sm"
                      className="h-9 sm:h-8 px-2.5"
                      title="Delete OD record"
                      aria-label="Delete OD record"
                      onClick={() => setDeleteTarget(req)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Delete</span>
                    </AnimatedButton>
                  </>
                }
              />
            </motion.div>
          ))}
        </motion.div>
      )}

      <CompletionModal
        open={Boolean(completionTarget)}
        onClose={() => setCompletionTarget(null)}
        requests={completionTarget ? [completionTarget] : []}
      />

      <ConfirmationDialog
        open={Boolean(dialogTarget)}
        onClose={() => setDialogTarget(null)}
        title={
          dialogTarget?.decision === 'approve'
            ? 'Grant Initial Approval'
            : 'Decline Application'
        }
        description={
          dialogTarget
            ? dialogTarget.request.odType === 'internal_department_work'
              ? `${dialogTarget.request.studentSnapshot.name} (${dialogTarget.request.studentSnapshot.registerNumber}) · ${dialogTarget.request.workTitle ?? dialogTarget.request.eventName} (${dialogTarget.request.assignedFacultyName ?? 'BCA Faculty'})`
              : `${dialogTarget.request.studentSnapshot.name} (${dialogTarget.request.studentSnapshot.registerNumber}) · ${dialogTarget.request.eventName}. Status will become Partially Approved (Awaiting Event Completion Confirmation).`
            : ''
        }
        confirmLabel={
          dialogTarget?.decision === 'approve' ? 'Approve (Partially)' : 'Confirm Rejection'
        }
        tone={dialogTarget?.decision === 'approve' ? 'approve' : 'reject'}
        requireReason={dialogTarget?.decision === 'reject'}
        reasonLabel={dialogTarget?.decision === 'approve' ? 'HOD Remarks' : 'Rejection Reason'}
        reasonPlaceholder={
          dialogTarget?.decision === 'approve'
            ? 'Optional remark before moving to Awaiting Event Completion Confirmation...'
            : 'State departmental reason for declining...'
        }
        onConfirm={handleConfirmDecision}
      />

      <ConfirmationDialog
        open={Boolean(overrideTarget)}
        onClose={() => setOverrideTarget(null)}
        title={overrideTarget?.title ?? 'HOD Override'}
        description={overrideTarget?.description ?? ''}
        confirmLabel={overrideTarget?.confirmLabel ?? 'Confirm'}
        tone={overrideTarget?.tone ?? 'neutral'}
        requireReason={Boolean(overrideTarget?.requireReason)}
        reasonLabel={overrideTarget?.requireReason ? 'Override Reason' : 'HOD Remarks'}
        reasonPlaceholder={
          overrideTarget?.requireReason
            ? 'State reason for rejecting/revoking this OD...'
            : 'Optional remark recorded in the audit trail...'
        }
        onConfirm={handleConfirmOverride}
      />

      <ConfirmationDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete OD Record Permanently"
        description={
          deleteTarget
            ? `Are you sure you want to permanently delete ${deleteTarget.studentSnapshot.name} (${deleteTarget.studentSnapshot.registerNumber}) · ${deleteTarget.eventName}? This will also remove its public QR verification record and cannot be undone.`
            : ''
        }
        confirmLabel="Delete Permanently"
        tone="reject"
        requireReason={false}
        reasonLabel="Audit Note"
        reasonPlaceholder="Optional note about why this record is being deleted..."
        onConfirm={handleConfirmDelete}
      />
    </PageTransition>
  );
}

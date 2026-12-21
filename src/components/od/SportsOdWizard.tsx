import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowLeft, ArrowRight, Check, Edit3, ShieldCheck, Trophy, Users } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { useStaffList, useSystemSettings } from '@/hooks/useAdminData';
import { useSubmitOdMutation } from '@/hooks/useOdRequests';
import { BCA_DEPARTMENT_ID } from '@/lib/seedData';
import {
  SPORTS_ACTIVITY_OPTIONS,
  SPORTS_LOCATION_OPTIONS,
  sportsLocationLabel,
} from '@/lib/sportsOptions';
import {
  CERTIFICATE_AVAILABILITY_OPTIONS,
  COMMON_SPORTS,
  DURATION_TYPES,
  REPRESENTATION_LEVELS,
  resolveSportsProofPolicy,
  sportsStepOneBasicsSchema,
  sportsStepThreeAuthoritySchema,
  sportsStepTwoParticipationSchema,
} from '@/lib/validation';
import { calculateOdDays, cn, durationLabel, formatDateRange } from '@/lib/utils';
import { EASE_REFINED, SPRING_SNAPPY } from '@/lib/motion';
import { AnimatedStepper } from './AnimatedStepper';
import { FormInput, FormSelect, FormTextarea } from '@/components/ui/FormInput';
import { FileUpload } from '@/components/ui/FileUpload';
import { QuickScheduleBar } from '@/components/ui/QuickScheduleBar';
import { StaffSelectorCards } from '@/components/ui/StaffSelectorCards';
import { AnimatedButton } from '@/components/ui/AnimatedButton';
import { MorphingButton, type MorphButtonStatus } from '@/components/ui/MorphingButton';
import { SurfaceGlowCard } from '@/components/ui/SurfaceGlowCard';
import type {
  AttachmentRecord,
  CertificateAvailability,
  DurationType,
  OdRequest,
  ParticipationType,
  RepresentationLevel,
  SportsActivityType,
  SportsLocationType,
} from '@/types/domain';

const SPORTS_STEPS = [
  { id: 0, title: 'Sport & Venue' },
  { id: 1, title: 'Participation' },
  { id: 2, title: 'Authority & Rules' },
  { id: 3, title: 'Review' },
];

interface SportsWizardFormState {
  sportsActivityType: SportsActivityType;
  sportName: string;
  activityName: string;
  sportsLocationType: SportsLocationType;
  organizerName: string;
  venue: string;
  participationType: ParticipationType;
  teamName: string;
  teamCaptain: string;
  teamCategory: string;
  teamMembersRaw: string;
  representationLevel: RepresentationLevel;
  eventStartDate: string;
  eventEndDate: string;
  startTime: string;
  endTime: string;
  odStartDate: string;
  odEndDate: string;
  durationType: DurationType;
  reason: string;
  sportsCoordinatorId: string;
  coachName: string;
  organizingAuthority: string;
  certificateAvailability?: CertificateAvailability;
  remarks: string;
  attachments: AttachmentRecord[];
}

const todayIso = () => new Date().toISOString().slice(0, 10);

function initialSportsState(
  activityType?: SportsActivityType,
  defaultCoordinatorId = '',
): SportsWizardFormState {
  const chosen =
    SPORTS_ACTIVITY_OPTIONS.find((o) => o.type === activityType) ?? SPORTS_ACTIVITY_OPTIONS[0]!;
  const today = todayIso();
  return {
    sportsActivityType: chosen.type,
    sportName: 'Cricket',
    activityName: '',
    sportsLocationType: chosen.defaultLocation,
    organizerName:
      chosen.defaultLocation === 'inside_practice' || chosen.defaultLocation === 'inside_event'
        ? 'Department of Physical Education · Alpha College'
        : '',
    venue:
      chosen.defaultLocation === 'inside_practice' ? 'College Sports Ground' : '',
    participationType: 'individual',
    teamName: '',
    teamCaptain: '',
    teamCategory: '',
    teamMembersRaw: '',
    representationLevel:
      chosen.defaultLocation === 'inside_practice' ? 'College' : 'Inter-College',
    eventStartDate: today,
    eventEndDate: today,
    startTime: '08:00',
    endTime: '17:00',
    odStartDate: today,
    odEndDate: today,
    durationType: 'full_day',
    reason: '',
    sportsCoordinatorId: defaultCoordinatorId,
    coachName: '',
    organizingAuthority: '',
    certificateAvailability:
      chosen.defaultLocation === 'outside_tournament' ? 'yes' : undefined,
    remarks: '',
    attachments: [],
  };
}

export function SportsOdWizard({
  onClose,
  initialActivityType,
  onChangeOdType,
}: {
  onClose: () => void;
  initialActivityType?: SportsActivityType;
  onChangeOdType?: () => void;
}) {
  const { user } = useAuth();
  const { showToast, updateToast } = useToast();
  const navigate = useNavigate();
  const submitMutation = useSubmitOdMutation();
  const { data: settings } = useSystemSettings();
  const { data: staffOptions = [], isLoading: loadingStaff } =
    useStaffList(BCA_DEPARTMENT_ID);
  const topRef = useRef<HTMLDivElement>(null);

  const draftKey = `zyro_sports_od_draft_${user?.uid ?? 'anon'}`;
  const [draftRequestId] = useState(() => `sports_draft_${Date.now()}`);
  const [step, setStep] = useState(0);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitStatus, setSubmitStatus] = useState<MorphButtonStatus>('idle');
  const [submittedRequest, setSubmittedRequest] = useState<OdRequest | null>(null);
  const [submittedAtTime, setSubmittedAtTime] = useState<string | null>(null);

  const [form, setForm] = useState<SportsWizardFormState>(() => {
    try {
      const saved = localStorage.getItem(draftKey);
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<SportsWizardFormState>;
        return {
          ...initialSportsState(initialActivityType, user?.classAdvisorId ?? ''),
          ...parsed,
          sportsActivityType:
            initialActivityType ?? parsed.sportsActivityType ?? 'Sports Practice',
        };
      }
    } catch {
      // ignore storage issues
    }
    return initialSportsState(initialActivityType, user?.classAdvisorId ?? '');
  });

  useEffect(() => {
    if (!form.sportsCoordinatorId && staffOptions.length > 0) {
      const preferred =
        staffOptions.find((s) => s.uid === user?.classAdvisorId) ?? staffOptions[0];
      if (preferred) {
        setForm((prev) => ({ ...prev, sportsCoordinatorId: preferred.uid }));
      }
    }
  }, [staffOptions, form.sportsCoordinatorId, user?.classAdvisorId]);

  useEffect(() => {
    try {
      localStorage.setItem(draftKey, JSON.stringify(form));
    } catch {
      // ignore
    }
  }, [form, draftKey]);

  const updateField = <K extends keyof SportsWizardFormState>(
    key: K,
    value: SportsWizardFormState[K],
  ) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (errors[key]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  };

  const handleSelectLocation = (loc: SportsLocationType) => {
    setForm((prev) => {
      const nextPolicy = resolveSportsProofPolicy(loc);
      return {
        ...prev,
        sportsLocationType: loc,
        certificateAvailability: nextPolicy.showCertificateQuestion
          ? (prev.certificateAvailability ?? 'yes')
          : loc === 'outside_practice'
            ? (prev.certificateAvailability ?? 'no')
            : undefined,
        attachments: loc === 'inside_practice' ? [] : prev.attachments,
      };
    });
  };

  const proofPolicy = resolveSportsProofPolicy(form.sportsLocationType);
  const selectedCoordinator = staffOptions.find((s) => s.uid === form.sportsCoordinatorId);
  const maxMb = settings?.maxUploadSizeMb ?? 5;

  const parseMemberIds = (raw: string): string[] =>
    raw
      .split(/[\n,;]+/)
      .map((item) => item.trim())
      .filter(Boolean);

  const scrollToFirstError = () => {
    window.setTimeout(() => {
      const container = topRef.current;
      const target =
        container?.querySelector<HTMLElement>('[aria-invalid="true"]') ??
        container?.querySelector<HTMLElement>('[role="alert"]');
      if (target) {
        target.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
        if (typeof target.focus === 'function') target.focus({ preventScroll: true });
      }
    }, 30);
  };

  const validateCurrentStep = (): boolean => {
    setErrors({});
    if (step === 0) {
      const parsed = sportsStepOneBasicsSchema.safeParse(form);
      if (!parsed.success) {
        const fieldErrs: Record<string, string> = {};
        parsed.error.issues.forEach((issue) => {
          const path = String(issue.path[0] ?? 'activityName');
          if (!fieldErrs[path]) fieldErrs[path] = issue.message;
        });
        setErrors(fieldErrs);
        scrollToFirstError();
        return false;
      }
    }
    if (step === 1) {
      const parsed = sportsStepTwoParticipationSchema.safeParse({
        ...form,
        teamMemberIds:
          form.participationType === 'team' ? parseMemberIds(form.teamMembersRaw) : undefined,
      });
      if (!parsed.success) {
        const fieldErrs: Record<string, string> = {};
        parsed.error.issues.forEach((issue) => {
          const path = String(issue.path[0] ?? 'reason');
          if (!fieldErrs[path]) fieldErrs[path] = issue.message;
        });
        setErrors(fieldErrs);
        scrollToFirstError();
        return false;
      }
    }
    if (step === 2) {
      const parsed = sportsStepThreeAuthoritySchema.safeParse(form);
      if (!parsed.success) {
        const fieldErrs: Record<string, string> = {};
        parsed.error.issues.forEach((issue) => {
          const path = String(issue.path[0] ?? 'sportsCoordinatorId');
          if (!fieldErrs[path]) fieldErrs[path] = issue.message;
        });
        setErrors(fieldErrs);
        return false;
      }
    }
    return true;
  };

  const goToStep = (nextStep: number) => {
    setStep(nextStep);
    const scrollParent = topRef.current?.closest('[data-sheet-scroll]');
    if (scrollParent && typeof scrollParent.scrollTo === 'function') {
      scrollParent.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      topRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleNext = () => {
    if (!validateCurrentStep()) return;
    goToStep(Math.min(3, step + 1));
  };

  const handleSubmit = async (saveAsDraft = false) => {
    const teamMemberIds =
      form.participationType === 'team' ? parseMemberIds(form.teamMembersRaw) : undefined;
    const s1 = sportsStepOneBasicsSchema.safeParse(form);
    const s2 = sportsStepTwoParticipationSchema.safeParse({ ...form, teamMemberIds });
    const s3 = sportsStepThreeAuthoritySchema.safeParse(form);

    if (!s1.success || !s2.success || !s3.success) {
      showToast({
        variant: 'error',
        title: 'Incomplete Sports OD Details',
        description: 'Review highlighted fields before submitting.',
      });
      setStep(!s1.success ? 0 : !s2.success ? 1 : 2);
      return;
    }

    setSubmitError(null);
    setSubmitStatus('loading');
    const toastId = showToast({
      variant: 'pending',
      title: saveAsDraft ? 'Saving Sports draft...' : 'Submitting Sports OD...',
      description: `${form.sportName} · ${form.activityName}`,
    });

    try {
      const isTeam = form.participationType === 'team';
      const [created] = await Promise.all([
        submitMutation.mutateAsync({
          payload: {
            odType: 'sports',
            sportsActivityType: form.sportsActivityType,
            sportName: form.sportName.trim(),
            activityName: form.activityName.trim(),
            sportsLocationType: form.sportsLocationType,
            organizerName: form.organizerName.trim(),
            venue: form.venue.trim(),
            eventStartDate: form.eventStartDate,
            eventEndDate: form.eventEndDate,
            startTime: form.startTime,
            endTime: form.endTime,
            odStartDate: form.odStartDate,
            odEndDate: form.odEndDate,
            durationType: form.durationType,
            reason: form.reason.trim(),
            participationType: form.participationType,
            ...(isTeam ? { teamName: form.teamName.trim(), teamCaptain: form.teamCaptain.trim() } : {}),
            ...(isTeam && form.teamCategory.trim() ? { teamCategory: form.teamCategory.trim() } : {}),
            ...(isTeam && teamMemberIds && teamMemberIds.length > 0 ? { teamMemberIds } : {}),
            representationLevel: form.representationLevel,
            sportsCoordinatorId: form.sportsCoordinatorId,
            sportsCoordinatorName: selectedCoordinator?.name,
            coachName: form.coachName.trim() || undefined,
            organizingAuthority: form.organizingAuthority.trim() || undefined,
            certificateAvailability:
              proofPolicy.showCertificateQuestion || form.sportsLocationType === 'outside_practice'
                ? form.certificateAvailability
                : undefined,
            remarks: form.remarks.trim() || undefined,
            attachments: proofPolicy.preProof === 'not_required' ? [] : form.attachments,
            saveAsDraft,
          },
        }),
        new Promise((resolve) => setTimeout(resolve, 600)),
      ]);

      setSubmittedRequest(created);
      setSubmittedAtTime(
        new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }),
      );
      setSubmitStatus('success');
      localStorage.removeItem(draftKey);
      updateToast(toastId, {
        variant: 'success',
        title: saveAsDraft ? 'Draft saved' : 'Sports OD submitted',
        description: created.activityName ?? created.eventName,
        actionLabel: 'View',
        onAction: () => {
          onClose();
          navigate(`/student/requests/${created.id}`);
        },
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to save Sports OD request.';
      setSubmitError(msg);
      setSubmitStatus('error');
      updateToast(toastId, {
        variant: 'error',
        title: 'Submission failed',
        description: msg,
      });
      setTimeout(() => setSubmitStatus('idle'), 1400);
    }
  };

  const odDays = calculateOdDays(form.odStartDate, form.odEndDate, form.durationType);
  const userInitials = (user?.name ?? 'S')
    .split(' ')
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  const handleDone = () => {
    onClose();
    if (submittedRequest) {
      navigate(`/student/requests/${submittedRequest.id}`);
    }
  };

  return (
    <div ref={topRef}>
      {onChangeOdType && step === 0 && submitStatus === 'idle' && (
        <div className="mb-4 flex items-center justify-between gap-2 rounded-2xl border border-[var(--status-approved-border)] bg-[var(--status-approved-bg)]/50 px-3.5 py-2 text-xs">
          <span className="inline-flex items-center gap-1.5 font-medium text-[var(--status-approved)]">
            <Trophy className="h-3.5 w-3.5" />
            <span>Sports OD · {form.sportsActivityType}</span>
          </span>
          <button
            type="button"
            onClick={onChangeOdType}
            className="text-[11px] font-medium text-[var(--text-primary)] underline-offset-2 hover:underline cursor-pointer"
          >
            Switch type
          </button>
        </div>
      )}

      <AnimatedStepper
        steps={SPORTS_STEPS}
        currentStep={step}
        onStepClick={
          submitStatus === 'loading' || submitStatus === 'success'
            ? undefined
            : (idx) => {
                if (idx < step) setStep(idx);
              }
        }
      />

      <AnimatePresence mode="wait">
        {step === 0 && (
          <motion.div
            key="sports-step-0"
            initial={{ opacity: 0, x: 14 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -14 }}
            transition={{ duration: 0.22, ease: EASE_REFINED }}
            className="space-y-4"
          >
            {/* Student Snapshot */}
            <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-inset)] p-3.5 text-xs">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-tertiary)]">
                Student Athlete Profile (Auto-filled)
              </p>
              <div className="mt-2 grid grid-cols-1 gap-y-1.5 gap-x-4 min-[360px]:grid-cols-2">
                <div className="min-w-0 truncate">
                  <span className="text-[var(--text-secondary)]">Name: </span>
                  <span className="font-medium text-[var(--text-primary)]">{user?.name}</span>
                </div>
                <div className="min-w-0 truncate">
                  <span className="text-[var(--text-secondary)]">Reg No: </span>
                  <span className="font-mono font-medium text-[var(--text-primary)]">
                    {user?.registerNumber ?? '—'}
                  </span>
                </div>
                <div className="min-w-0 truncate">
                  <span className="text-[var(--text-secondary)]">Dept: </span>
                  <span className="font-medium text-[var(--text-primary)]">
                    {user?.departmentCode ?? 'BCA'} · Y{user?.year ?? 1}-{user?.section ?? 'A'}
                  </span>
                </div>
              </div>
            </div>

            {/* Sports Activity Type cards */}
            <div className="space-y-2">
              <label className="text-xs font-medium text-[var(--text-secondary)]">
                Sports Activity Type
              </label>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {SPORTS_ACTIVITY_OPTIONS.map((option) => {
                  const Icon = option.icon;
                  const active = form.sportsActivityType === option.type;
                  return (
                    <motion.button
                      key={option.type}
                      type="button"
                      whileTap={{ scale: 0.97 }}
                      onClick={() => {
                        updateField('sportsActivityType', option.type);
                        handleSelectLocation(option.defaultLocation);
                      }}
                      className={cn(
                        'flex flex-col items-start gap-1 rounded-2xl border p-2.5 text-left transition-colors cursor-pointer',
                        active
                          ? 'border-[var(--status-approved)] bg-[var(--status-approved-bg)] text-[var(--text-primary)]'
                          : 'border-[var(--border-hairline)] bg-[var(--bg-inset)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]',
                      )}
                    >
                      <Icon
                        className={cn(
                          'h-3.5 w-3.5',
                          active ? 'text-[var(--status-approved)]' : 'text-[var(--text-secondary)]',
                        )}
                      />
                      <span className="text-[11px] font-medium leading-tight">{option.type}</span>
                    </motion.button>
                  );
                })}
              </div>
            </div>

            {/* Sport Name Quick Chips + Custom Input */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {COMMON_SPORTS.map((sport) => {
                  const selected = form.sportName.toLowerCase() === sport.toLowerCase();
                  return (
                    <button
                      key={sport}
                      type="button"
                      onClick={() => updateField('sportName', sport)}
                      className={cn(
                        'rounded-full border px-3 py-1.5 text-xs sm:px-2.5 sm:py-1 sm:text-[11px] font-medium transition-colors cursor-pointer',
                        selected
                          ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[var(--accent-ink)]'
                          : 'border-[var(--border-hairline)] bg-[var(--bg-inset)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                      )}
                    >
                      {sport}
                    </button>
                  );
                })}
              </div>
              <FormInput
                label="Sport Name"
                placeholder="e.g. Cricket, Football, Athletics..."
                value={form.sportName}
                onChange={(e) => updateField('sportName', e.target.value)}
                error={errors.sportName}
              />
            </div>

            {/* 4 Sports Location Categories */}
            <div className="space-y-2">
              <label className="text-xs font-medium text-[var(--text-secondary)]">
                Location &amp; Context Category
              </label>
              <div className="grid gap-2 sm:grid-cols-2">
                {SPORTS_LOCATION_OPTIONS.map((loc) => {
                  const Icon = loc.icon;
                  const active = form.sportsLocationType === loc.id;
                  return (
                    <motion.button
                      key={loc.id}
                      type="button"
                      whileTap={{ scale: 0.985 }}
                      onClick={() => handleSelectLocation(loc.id)}
                      className={cn(
                        'flex items-start gap-2.5 rounded-2xl border p-3 text-left transition-colors cursor-pointer',
                        active
                          ? 'border-[var(--status-approved)] bg-[var(--status-approved-bg)]/60'
                          : 'border-[var(--border-hairline)] bg-[var(--bg-inset)] hover:border-[var(--border-strong)]',
                      )}
                    >
                      <Icon
                        className={cn(
                          'mt-0.5 h-4 w-4 shrink-0',
                          active ? 'text-[var(--status-approved)]' : 'text-[var(--text-secondary)]',
                        )}
                      />
                      <span className="min-w-0 flex-1 space-y-0.5">
                        <span className="block text-xs font-semibold text-[var(--text-primary)]">
                          {loc.title}
                        </span>
                        <span className="block text-[10.5px] leading-snug text-[var(--text-secondary)]">
                          {loc.examples}
                        </span>
                        <span className="block pt-0.5 text-[10px] font-medium text-[var(--status-approved)]">
                          {loc.proofSummary}
                        </span>
                      </span>
                    </motion.button>
                  );
                })}
              </div>
            </div>

            <FormInput
              label="Activity or Tournament Name"
              placeholder="e.g. South Zone Inter-University Cricket Trials"
              value={form.activityName}
              onChange={(e) => updateField('activityName', e.target.value)}
              error={errors.activityName}
            />

            <div className="grid gap-3.5 sm:grid-cols-2">
              <FormInput
                label="Organizing College / Association"
                placeholder="e.g. Anna University Sports Board"
                value={form.organizerName}
                onChange={(e) => updateField('organizerName', e.target.value)}
                error={errors.organizerName}
              />
              <FormInput
                label="Event Location / Venue"
                placeholder="e.g. College Ground / YMCA Stadium"
                value={form.venue}
                onChange={(e) => updateField('venue', e.target.value)}
                error={errors.venue}
              />
            </div>

            {(form.sportsLocationType === 'inside_practice' ||
              form.sportsLocationType === 'inside_event') && (
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  'College Cricket Ground',
                  'Indoor Sports Court',
                  'Athletics Track',
                  'Basketball Court',
                ].map((ground) => (
                  <button
                    key={ground}
                    type="button"
                    onClick={() => updateField('venue', ground)}
                    className={cn(
                      'rounded-full border px-3 py-1.5 text-xs sm:px-2.5 sm:py-0.5 sm:text-[11px] font-medium transition-colors cursor-pointer',
                      form.venue === ground
                        ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[var(--accent-ink)]'
                        : 'border-[var(--border-hairline)] bg-[var(--bg-inset)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                    )}
                  >
                    {ground}
                  </button>
                ))}
              </div>
            )}
          </motion.div>
        )}

        {step === 1 && (
          <motion.div
            key="sports-step-1"
            initial={{ opacity: 0, x: 14 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -14 }}
            transition={{ duration: 0.22, ease: EASE_REFINED }}
            className="space-y-4"
          >
            {/* Animated Individual vs Team toggle */}
            <div className="space-y-2">
              <label className="text-xs font-medium text-[var(--text-secondary)]">
                Participation Type
              </label>
              <div className="inline-flex w-full rounded-full border border-[var(--border-hairline)] bg-[var(--bg-inset)] p-1">
                {(['individual', 'team'] as const).map((pt) => {
                  const active = form.participationType === pt;
                  return (
                    <button
                      key={pt}
                      type="button"
                      onClick={() => updateField('participationType', pt)}
                      className={cn(
                        'relative flex-1 rounded-full py-2 text-xs font-medium capitalize transition-colors cursor-pointer',
                        active ? 'text-[var(--text-primary)]' : 'text-[var(--text-secondary)]',
                      )}
                    >
                      {active && (
                        <motion.span
                          layoutId="sports-participation-pill"
                          transition={SPRING_SNAPPY}
                          className="absolute inset-0 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-card)] shadow-xs"
                        />
                      )}
                      <span className="relative z-10 inline-flex items-center gap-1.5">
                        {pt === 'team' && <Users className="h-3.5 w-3.5" />}
                        <span>{pt === 'individual' ? 'Individual' : 'Team'}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <AnimatePresence initial={false}>
              {form.participationType === 'team' && (
                <motion.div
                  key="team-fields"
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.24, ease: EASE_REFINED }}
                  className="overflow-hidden"
                >
                  <div className="space-y-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-inset)] p-3.5">
                    <div className="grid gap-3 sm:grid-cols-2">
                      <FormInput
                        label="Team Name"
                        placeholder="e.g. Alpha BCA XI"
                        value={form.teamName}
                        onChange={(e) => updateField('teamName', e.target.value)}
                        error={errors.teamName}
                      />
                      <FormInput
                        label="Team Captain"
                        placeholder="Captain full name"
                        value={form.teamCaptain}
                        onChange={(e) => updateField('teamCaptain', e.target.value)}
                        error={errors.teamCaptain}
                      />
                    </div>
                    <FormInput
                      label="Team Category"
                      hint="Optional"
                      placeholder="e.g. Men's / Women's / Under-21"
                      value={form.teamCategory}
                      onChange={(e) => updateField('teamCategory', e.target.value)}
                    />
                    <FormTextarea
                      label="Team Members & Register Numbers"
                      hint="Optional · comma or line separated"
                      placeholder="e.g. 24BCA041 - Aarav, 24BCA042 - Riya"
                      value={form.teamMembersRaw}
                      onChange={(e) => updateField('teamMembersRaw', e.target.value)}
                    />
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            <FormSelect
              label="Representation Level"
              value={form.representationLevel}
              onChange={(e) =>
                updateField('representationLevel', e.target.value as RepresentationLevel)
              }
            >
              {REPRESENTATION_LEVELS.map((lvl) => (
                <option key={lvl} value={lvl}>
                  {lvl}
                </option>
              ))}
            </FormSelect>

            <QuickScheduleBar
              currentDate={form.odStartDate}
              currentDuration={form.durationType}
              currentStartTime={form.startTime}
              currentEndTime={form.endTime}
              onSelectDate={(iso) => {
                setForm((prev) => ({
                  ...prev,
                  eventStartDate: iso,
                  eventEndDate: iso,
                  odStartDate: iso,
                  odEndDate: iso,
                  durationType:
                    prev.durationType === 'multi_day' ? 'full_day' : prev.durationType,
                }));
              }}
              onSelectSession={({ durationType, startTime, endTime }) => {
                setForm((prev) => ({ ...prev, durationType, startTime, endTime }));
              }}
            />

            <div className="grid grid-cols-1 gap-3 min-[400px]:grid-cols-2 sm:gap-3.5">
              <FormInput
                type="date"
                label="Activity Start Date"
                value={form.eventStartDate}
                onChange={(e) => {
                  const val = e.target.value;
                  updateField('eventStartDate', val);
                  updateField('odStartDate', val);
                  if (form.eventEndDate < val) {
                    updateField('eventEndDate', val);
                    updateField('odEndDate', val);
                  }
                }}
                error={errors.eventStartDate}
              />
              <FormInput
                type="date"
                label="Activity End Date"
                value={form.eventEndDate}
                onChange={(e) => {
                  const val = e.target.value;
                  updateField('eventEndDate', val);
                  updateField('odEndDate', val);
                  if (val > form.eventStartDate && form.durationType === 'full_day') {
                    updateField('durationType', 'multi_day');
                  }
                }}
                error={errors.eventEndDate}
              />
            </div>

            <div className="grid grid-cols-1 gap-3 min-[400px]:grid-cols-2 sm:gap-3.5">
              <FormInput
                type="date"
                label="Required OD Start Date"
                value={form.odStartDate}
                onChange={(e) => updateField('odStartDate', e.target.value)}
                error={errors.odStartDate}
              />
              <FormInput
                type="date"
                label="Required OD End Date"
                value={form.odEndDate}
                onChange={(e) => updateField('odEndDate', e.target.value)}
                error={errors.odEndDate}
              />
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-3.5">
              <FormInput
                type="time"
                label="Start Time"
                value={form.startTime}
                onChange={(e) => updateField('startTime', e.target.value)}
                error={errors.startTime}
              />
              <FormInput
                type="time"
                label="End Time"
                value={form.endTime}
                onChange={(e) => updateField('endTime', e.target.value)}
                error={errors.endTime}
              />
              <div className="col-span-2 sm:col-span-1">
                <FormSelect
                  label="OD Duration"
                  value={form.durationType}
                  onChange={(e) => updateField('durationType', e.target.value as DurationType)}
                >
                  {DURATION_TYPES.map((dt) => (
                    <option key={dt} value={dt}>
                      {durationLabel(dt)}
                    </option>
                  ))}
                </FormSelect>
              </div>
            </div>

            <FormTextarea
              label="Purpose of Sports OD"
              placeholder="Explain the sports practice, trials, or tournament participation details..."
              value={form.reason}
              onChange={(e) => updateField('reason', e.target.value)}
              error={errors.reason}
            />
          </motion.div>
        )}

        {step === 2 && (
          <motion.div
            key="sports-step-2"
            initial={{ opacity: 0, x: 14 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -14 }}
            transition={{ duration: 0.22, ease: EASE_REFINED }}
            className="space-y-4"
          >
            <StaffSelectorCards
              label="Assigned PED / Sports Coordinator"
              hint="Tap Faculty or HOD to assign"
              value={form.sportsCoordinatorId}
              onChange={(uid) => updateField('sportsCoordinatorId', uid)}
              options={staffOptions}
              loading={loadingStaff}
              error={errors.sportsCoordinatorId}
            />

            <div className="grid gap-3.5 sm:grid-cols-2">
              <FormInput
                label="Coach or Trainer"
                hint="Optional"
                placeholder="e.g. Coach Rajesh"
                value={form.coachName}
                onChange={(e) => updateField('coachName', e.target.value)}
              />
              <FormInput
                label="Organizing Authority"
                hint="Optional"
                placeholder="e.g. University Sports Council"
                value={form.organizingAuthority}
                onChange={(e) => updateField('organizingAuthority', e.target.value)}
              />
            </div>

            <FormInput
              label="Additional Remarks"
              hint="Optional"
              placeholder="Travel notes, kit requirements, or squad schedule"
              value={form.remarks}
              onChange={(e) => updateField('remarks', e.target.value)}
            />

            {/* Dynamic Location-Based Proof & Certificate Policy */}
            <AnimatePresence mode="wait">
              {form.sportsLocationType === 'inside_practice' ? (
                <motion.div
                  key="policy-inside-practice"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  className="rounded-2xl border border-[var(--status-approved-border)] bg-[var(--status-approved-bg)]/55 p-4 text-xs space-y-1.5"
                >
                  <div className="flex items-center gap-2 font-semibold text-[var(--status-approved)]">
                    <ShieldCheck className="h-4 w-4" />
                    <span>No Proof or Certificate Required</span>
                  </div>
                  <p className="leading-relaxed text-[var(--text-secondary)]">
                    Inside-college practice &amp; training requires{' '}
                    <strong className="text-[var(--text-primary)]">no pre-activity upload</strong>,{' '}
                    <strong className="text-[var(--text-primary)]">no participation certificate</strong>,
                    and <strong className="text-[var(--text-primary)]">no post-activity proof</strong>.
                    Verification is handled directly by your selected Sports Coordinator / faculty.
                  </p>
                </motion.div>
              ) : (
                <motion.div
                  key={`policy-${form.sportsLocationType}`}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  className="space-y-4"
                >
                  <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-inset)] p-3.5 text-xs space-y-1">
                    <p className="font-semibold text-[var(--text-primary)]">{proofPolicy.label}</p>
                    <p className="text-[var(--text-secondary)]">
                      {form.sportsLocationType === 'inside_event'
                        ? 'Pre-event proof is optional. Post-event certificates are not mandatory by default.'
                        : form.sportsLocationType === 'outside_practice'
                          ? 'Pre-activity document is optional. Authorized coach or Sports Coordinator confirms completion.'
                          : 'Pre-event invitation/registration is optional now; post-event participation verification is mandatory after the tournament.'}
                    </p>
                  </div>

                  {proofPolicy.showCertificateQuestion && (
                    <div className="space-y-2 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-inset)] p-4">
                      <p className="text-xs font-semibold text-[var(--text-primary)]">
                        Will the organizer provide a participation certificate?
                      </p>
                      <div className="grid grid-cols-3 gap-2">
                        {CERTIFICATE_AVAILABILITY_OPTIONS.map((opt) => {
                          const active = form.certificateAvailability === opt;
                          return (
                            <button
                              key={opt}
                              type="button"
                              onClick={() => updateField('certificateAvailability', opt)}
                              className={cn(
                                'min-h-[42px] rounded-xl border py-2 text-xs font-medium transition-colors cursor-pointer',
                                active
                                  ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[var(--accent-ink)]'
                                  : 'border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                              )}
                            >
                              {opt === 'yes' ? 'Yes' : opt === 'no' ? 'No' : 'Not sure'}
                            </button>
                          );
                        })}
                      </div>
                      {errors.certificateAvailability && (
                        <p className="text-[11px] text-[var(--status-rejected)]">
                          {errors.certificateAvailability}
                        </p>
                      )}
                      <p className="text-[11px] leading-relaxed text-[var(--text-secondary)]">
                        {form.certificateAvailability === 'yes' &&
                          'Certificate upload will be required during post-event completion verification.'}
                        {form.certificateAvailability === 'no' &&
                          'Alternative official attendance evidence or Sports Coordinator verification will be required after the event.'}
                        {form.certificateAvailability === 'not_sure' &&
                          'We will ask again during post-event completion after the tournament concludes.'}
                      </p>
                    </div>
                  )}

                  {proofPolicy.preProof !== 'not_required' && (
                    <div className="space-y-2">
                      <p className="text-xs font-medium text-[var(--text-secondary)]">
                        Optional Pre-Event Invitation / Fixture / Camp Letter
                      </p>
                      <FileUpload
                        studentId={user?.uid ?? 'student'}
                        draftRequestId={draftRequestId}
                        attachments={form.attachments}
                        onChange={(next) => updateField('attachments', next)}
                        maxSizeMb={maxMb}
                      />
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        )}

        {step === 3 && (
          <motion.div
            key="sports-step-3"
            initial={{ opacity: 0, x: 14 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -14 }}
            transition={{ duration: 0.22, ease: EASE_REFINED }}
            className="space-y-4"
          >
            <SurfaceGlowCard
              tone={
                submitStatus === 'loading'
                  ? 'processing'
                  : submitStatus === 'success'
                    ? 'approved'
                    : 'neutral'
              }
              className="mx-auto max-w-[440px] rounded-[28px] p-5 sm:p-6 space-y-5"
            >
              <div className="flex flex-col items-center text-center space-y-1.5 pt-1">
                <div className="relative flex h-12 w-12 items-center justify-center">
                  <AnimatePresence mode="wait" initial={false}>
                    {submitStatus === 'success' ? (
                      <motion.div
                        key="sports-success-badge"
                        initial={{ scale: 0.55, opacity: 0, filter: 'blur(4px)' }}
                        animate={{ scale: 1, opacity: 1, filter: 'blur(0px)' }}
                        transition={SPRING_SNAPPY}
                        className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500 text-white shadow-[0_0_26px_rgba(34,197,94,0.65)]"
                      >
                        <Check className="h-6 w-6 stroke-[2.6]" />
                      </motion.div>
                    ) : (
                      <motion.div
                        key="sports-student-avatar"
                        initial={{ scale: 0.9, opacity: 0 }}
                        animate={
                          submitStatus === 'loading'
                            ? { scale: [1, 1.04, 1], opacity: 1 }
                            : { scale: 1, opacity: 1 }
                        }
                        exit={{ scale: 0.7, opacity: 0, filter: 'blur(4px)' }}
                        transition={
                          submitStatus === 'loading'
                            ? { duration: 1.2, repeat: Infinity, ease: 'easeInOut' }
                            : { duration: 0.2 }
                        }
                        className="flex h-12 w-12 items-center justify-center overflow-hidden rounded-full border border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-sm font-semibold text-[var(--text-primary)]"
                      >
                        {user?.photoURL ? (
                          <img
                            src={user.photoURL}
                            alt={user.name}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          userInitials
                        )}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                <div className="pt-1 min-h-[18px]">
                  <AnimatePresence mode="popLayout" initial={false}>
                    <motion.span
                      key={submitStatus}
                      initial={{ opacity: 0, y: 4, filter: 'blur(3px)' }}
                      animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                      exit={{ opacity: 0, y: -4, filter: 'blur(3px)' }}
                      transition={{ duration: 0.2 }}
                      className="block text-xs font-medium text-[var(--text-secondary)]"
                    >
                      {submitStatus === 'success'
                        ? submittedRequest?.status === 'draft'
                          ? 'Saved to Drafts'
                          : 'Submitted for Sports Verification'
                        : submitStatus === 'loading'
                          ? 'Submitting Sports OD...'
                          : 'Sending to Coordinator & Dept Staff'}
                    </motion.span>
                  </AnimatePresence>
                </div>

                <h3 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
                  {form.activityName}
                </h3>
                <p className="text-xs text-[var(--text-secondary)]">
                  {form.sportName} · {form.representationLevel} · {odDays}{' '}
                  {odDays === 1 ? 'day' : 'days'}
                </p>
              </div>

              <div className="divide-y divide-[var(--border-hairline)]/60 rounded-2xl border border-[var(--border-hairline)]/80 bg-[var(--bg-inset)] px-4 text-xs">
                <div className="flex items-center justify-between gap-4 py-2.5">
                  <span className="text-[var(--text-secondary)]">Sports Authority</span>
                  <span className="text-right font-medium text-[var(--text-primary)]">
                    {selectedCoordinator?.name ?? 'Authorized Coordinator'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-4 py-2.5">
                  <span className="text-[var(--text-secondary)]">Participation</span>
                  <span className="text-right font-medium text-[var(--text-primary)]">
                    {form.participationType === 'team'
                      ? `Team · ${form.teamName}`
                      : 'Individual'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-4 py-2.5">
                  <span className="text-[var(--text-secondary)]">Location</span>
                  <span className="text-right font-medium text-[var(--text-primary)]">
                    {sportsLocationLabel(form.sportsLocationType)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-4 py-2.5">
                  <span className="text-[var(--text-secondary)]">
                    {submitStatus === 'success' ? 'Submitted' : 'Routing'}
                  </span>
                  <span className="text-right font-medium text-[var(--text-primary)]">
                    {submitStatus === 'success' ? (submittedAtTime ?? 'Just now') : 'In seconds'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-4 py-2.5">
                  <span className="text-[var(--text-secondary)]">OD Period</span>
                  <span className="text-right font-medium text-[var(--text-primary)]">
                    {formatDateRange(form.odStartDate, form.odEndDate)} ·{' '}
                    {durationLabel(form.durationType)} · {form.startTime}–{form.endTime}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-4 py-2.5">
                  <span className="text-[var(--text-secondary)]">Verification</span>
                  <span className="text-right font-medium text-[var(--text-primary)]">
                    {proofPolicy.completionVerificationRequired
                      ? 'Post-activity required'
                      : 'Proof not required'}
                  </span>
                </div>
              </div>

              <div className="pt-1">
                <MorphingButton
                  status={submitStatus}
                  idleLabel="Confirm"
                  loadingLabel="Processing..."
                  successLabel="Done"
                  successVariant="surface"
                  onClick={
                    submitStatus === 'success' && submittedRequest
                      ? handleDone
                      : () => handleSubmit(false)
                  }
                />
              </div>
            </SurfaceGlowCard>

            {submitStatus !== 'loading' && submitStatus !== 'success' && (
              <div className="flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  onClick={() => goToStep(0)}
                  className="inline-flex items-center gap-1 rounded-full border border-[var(--border-hairline)] px-3 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <Edit3 className="h-3 w-3" /> Edit Sport &amp; Venue
                </button>
                <button
                  type="button"
                  onClick={() => goToStep(1)}
                  className="inline-flex items-center gap-1 rounded-full border border-[var(--border-hairline)] px-3 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <Edit3 className="h-3 w-3" /> Edit Participation
                </button>
                <button
                  type="button"
                  onClick={() => goToStep(2)}
                  className="inline-flex items-center gap-1 rounded-full border border-[var(--border-hairline)] px-3 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <Edit3 className="h-3 w-3" /> Edit Authority
                </button>
              </div>
            )}

            {submitError && (
              <div className="mx-auto max-w-[440px] rounded-xl border border-[var(--status-rejected-border)] bg-[var(--status-rejected-bg)] px-3.5 py-2.5 text-xs text-[var(--status-rejected)]">
                {submitError}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {(step < 3 || (submitStatus !== 'loading' && submitStatus !== 'success')) && (
        <div className="sticky -bottom-[calc(env(safe-area-inset-bottom,0px)+1rem)] z-20 -mx-4 -mb-[calc(env(safe-area-inset-bottom,0px)+1rem)] mt-6 flex items-center justify-between gap-2.5 border-t border-[var(--border-hairline)] bg-[var(--bg-card)]/95 px-4 pt-3 pb-[calc(env(safe-area-inset-bottom,0px)+0.85rem)] backdrop-blur-md sm:static sm:mx-0 sm:mb-0 sm:bg-transparent sm:px-0 sm:pt-4 sm:pb-0 sm:backdrop-blur-none">
          {step > 0 ? (
            <AnimatedButton
              variant="ghost"
              className="shrink-0 min-w-[84px] sm:min-w-0 sm:w-auto"
              onClick={() => goToStep(Math.max(0, step - 1))}
              disabled={submitStatus === 'loading'}
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Back</span>
            </AnimatedButton>
          ) : (
            <AnimatedButton
              variant="ghost"
              className="shrink-0 min-w-[84px] sm:min-w-0 sm:w-auto"
              onClick={onClose}
            >
              Cancel
            </AnimatedButton>
          )}

          {step < 3 ? (
            <AnimatedButton variant="primary" className="flex-1 sm:flex-none sm:w-auto" onClick={handleNext}>
              <span>Continue</span>
              <ArrowRight className="h-4 w-4" />
            </AnimatedButton>
          ) : (
            <AnimatedButton
              variant="secondary"
              className="flex-1 sm:flex-none sm:w-auto"
              onClick={() => handleSubmit(true)}
              disabled={submitStatus === 'loading'}
            >
              Save Draft
            </AnimatedButton>
          )}
        </div>
      )}
    </div>
  );
}

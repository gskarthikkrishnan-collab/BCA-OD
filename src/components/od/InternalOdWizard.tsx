import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowLeft, ArrowRight, Building2, Check, Edit3 } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { useStaffList } from '@/hooks/useAdminData';
import { useSubmitOdMutation } from '@/hooks/useOdRequests';
import { BCA_DEPARTMENT_ID } from '@/lib/seedData';
import { INTERNAL_WORK_OPTIONS } from '@/lib/internalWorkOptions';
import {
  DURATION_TYPES,
  internalStepOneWorkSchema,
  internalStepTwoScheduleSchema,
} from '@/lib/validation';
import { calculateOdDays, cn, durationLabel, formatDateRange } from '@/lib/utils';
import { EASE_REFINED, SPRING_SNAPPY } from '@/lib/motion';
import { AnimatedStepper } from './AnimatedStepper';
import { FormInput, FormSelect, FormTextarea } from '@/components/ui/FormInput';
import { QuickScheduleBar } from '@/components/ui/QuickScheduleBar';
import { StaffSelectorCards } from '@/components/ui/StaffSelectorCards';
import { AnimatedButton } from '@/components/ui/AnimatedButton';
import { MorphingButton, type MorphButtonStatus } from '@/components/ui/MorphingButton';
import { SurfaceGlowCard } from '@/components/ui/SurfaceGlowCard';
import type { DurationType, InternalWorkType, OdRequest } from '@/types/domain';

const INTERNAL_WIZARD_STEPS = [
  { id: 0, title: 'Work Details' },
  { id: 1, title: 'Faculty & Time' },
  { id: 2, title: 'Review' },
];

const QUICK_LOCATIONS = [
  'BCA Computer Lab 1',
  'BCA Computer Lab 2',
  'Main Auditorium',
  'BCA Staff Room',
  'Seminar Hall',
] as const;

const WORK_TITLE_PLACEHOLDERS: Record<InternalWorkType, string> = {
  'Event Coordination': 'e.g. BCA Tech Symposium Stage Coordination',
  'Technical Work': 'e.g. BCA Department Web Portal Maintenance',
  'Lab Work': 'e.g. Computer Lab 2 Practical Workstation Setup',
  'Department Volunteering': 'e.g. Fresher Orientation Student Support',
  'Documentation Work': 'e.g. NAAC Records & Certificate Compilation',
  'Event Preparation': 'e.g. Symposium Posters & Registration Desk Setup',
  'Faculty-Assigned Work': 'e.g. Academic Timetable & Data Digitization',
  'Other Department Work': 'e.g. Departmental Library Inventory Update',
};

interface InternalWizardFormState {
  internalWorkType: InternalWorkType;
  workTitle: string;
  workLocation: string;
  workDescription: string;
  assignedFacultyId: string;
  odStartDate: string;
  odEndDate: string;
  startTime: string;
  endTime: string;
  durationType: DurationType;
  remarks: string;
}

const todayIso = () => new Date().toISOString().slice(0, 10);

function initialInternalState(
  workType?: InternalWorkType,
  defaultFacultyId = '',
): InternalWizardFormState {
  const today = todayIso();
  return {
    internalWorkType: workType ?? 'Event Coordination',
    workTitle: '',
    workLocation: '',
    workDescription: '',
    assignedFacultyId: defaultFacultyId,
    odStartDate: today,
    odEndDate: today,
    startTime: '09:00',
    endTime: '17:00',
    durationType: 'full_day',
    remarks: '',
  };
}

export function InternalOdWizard({
  onClose,
  initialWorkType,
  onChangeOdType,
}: {
  onClose: () => void;
  initialWorkType?: InternalWorkType;
  onChangeOdType?: () => void;
}) {
  const { user } = useAuth();
  const { showToast, updateToast } = useToast();
  const navigate = useNavigate();
  const submitMutation = useSubmitOdMutation();
  const { data: staffOptions = [], isLoading: loadingStaff } =
    useStaffList(BCA_DEPARTMENT_ID);
  const topRef = useRef<HTMLDivElement>(null);

  const draftKey = `zyro_internal_od_draft_${user?.uid ?? 'anon'}`;
  const [step, setStep] = useState(0);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitStatus, setSubmitStatus] = useState<MorphButtonStatus>('idle');
  const [submittedRequest, setSubmittedRequest] = useState<OdRequest | null>(null);
  const [submittedAtTime, setSubmittedAtTime] = useState<string | null>(null);

  const [form, setForm] = useState<InternalWizardFormState>(() => {
    try {
      const saved = localStorage.getItem(draftKey);
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<InternalWizardFormState>;
        return {
          ...initialInternalState(initialWorkType, user?.classAdvisorId ?? ''),
          ...parsed,
          internalWorkType:
            initialWorkType ?? parsed.internalWorkType ?? 'Event Coordination',
        };
      }
    } catch {
      // ignore storage issues
    }
    return initialInternalState(initialWorkType, user?.classAdvisorId ?? '');
  });

  // Preselect class advisor or sole available staff member once loaded
  useEffect(() => {
    if (!form.assignedFacultyId && staffOptions.length > 0) {
      const preferred =
        staffOptions.find((f) => f.uid === user?.classAdvisorId) ??
        (staffOptions.length === 1 ? staffOptions[0] : undefined);
      if (preferred) {
        setForm((prev) => ({ ...prev, assignedFacultyId: preferred.uid }));
      }
    }
  }, [staffOptions, form.assignedFacultyId, user?.classAdvisorId]);

  useEffect(() => {
    try {
      localStorage.setItem(draftKey, JSON.stringify(form));
    } catch {
      // ignore
    }
  }, [form, draftKey]);

  const updateField = <K extends keyof InternalWizardFormState>(
    key: K,
    value: InternalWizardFormState[K],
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

  const validateCurrentStep = (): boolean => {
    setErrors({});
    if (step === 0) {
      const parsed = internalStepOneWorkSchema.safeParse(form);
      if (!parsed.success) {
        const fieldErrs: Record<string, string> = {};
        parsed.error.issues.forEach((issue) => {
          const path = String(issue.path[0] ?? 'workTitle');
          if (!fieldErrs[path]) fieldErrs[path] = issue.message;
        });
        setErrors(fieldErrs);
        return false;
      }
    }
    if (step === 1) {
      const parsed = internalStepTwoScheduleSchema.safeParse(form);
      if (!parsed.success) {
        const fieldErrs: Record<string, string> = {};
        parsed.error.issues.forEach((issue) => {
          const path = String(issue.path[0] ?? 'assignedFacultyId');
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
    goToStep(Math.min(2, step + 1));
  };

  const selectedStaff = staffOptions.find((f) => f.uid === form.assignedFacultyId);

  const handleSubmit = async (saveAsDraft = false) => {
    const s1 = internalStepOneWorkSchema.safeParse(form);
    const s2 = internalStepTwoScheduleSchema.safeParse(form);
    if (!s1.success || !s2.success) {
      showToast({
        variant: 'error',
        title: 'Incomplete Internal Work Details',
        description: 'Review highlighted fields before submitting.',
      });
      goToStep(!s1.success ? 0 : 1);
      return;
    }

    setSubmitError(null);
    setSubmitStatus('loading');
    const toastId = showToast({
      variant: 'pending',
      title: saveAsDraft ? 'Saving draft...' : 'Submitting Internal OD...',
      description: form.workTitle,
    });

    try {
      const [created] = await Promise.all([
        submitMutation.mutateAsync({
          payload: {
            odType: 'internal_department_work',
            internalWorkType: form.internalWorkType,
            workTitle: form.workTitle.trim(),
            workDescription: form.workDescription.trim(),
            assignedFacultyId: form.assignedFacultyId,
            assignedFacultyName: selectedStaff?.name,
            workLocation: form.workLocation.trim(),
            odStartDate: form.odStartDate,
            odEndDate: form.odEndDate,
            startTime: form.startTime,
            endTime: form.endTime,
            durationType: form.durationType,
            remarks: form.remarks.trim() || undefined,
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
        title: saveAsDraft ? 'Draft saved' : 'Internal OD submitted',
        description: created.workTitle ?? created.eventName,
        actionLabel: 'View',
        onAction: () => {
          onClose();
          navigate(`/student/requests/${created.id}`);
        },
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to save Internal OD request.';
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
        <div className="mb-4 flex items-center justify-between gap-2 rounded-2xl border border-[var(--status-pending-border)] bg-[var(--status-pending-bg)]/60 px-3.5 py-2 text-xs">
          <span className="inline-flex items-center gap-1.5 font-medium text-[var(--status-pending)]">
            <Building2 className="h-3.5 w-3.5" />
            <span>Internal Department Work · No proof required</span>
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
        steps={INTERNAL_WIZARD_STEPS}
        currentStep={step}
        onStepClick={
          submitStatus === 'loading' || submitStatus === 'success'
            ? undefined
            : (idx) => {
                if (idx < step) goToStep(idx);
              }
        }
      />

      <AnimatePresence mode="wait">
        {step === 0 && (
          <motion.div
            key="internal-step-0"
            initial={{ opacity: 0, x: 14 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -14 }}
            transition={{ duration: 0.22, ease: EASE_REFINED }}
            className="space-y-4"
          >
            {/* Auto-prefilled Student Snapshot */}
            <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-inset)] p-3.5 text-xs">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-tertiary)]">
                Student Profile (Auto-filled)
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
                <div className="min-w-0 truncate">
                  <span className="text-[var(--text-secondary)]">Proof: </span>
                  <span className="font-medium text-[var(--status-pending)]">Not required</span>
                </div>
              </div>
            </div>

            {/* Department Work Type selector */}
            <div className="space-y-2">
              <label className="text-xs font-medium text-[var(--text-secondary)]">
                What kind of department work?
              </label>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {INTERNAL_WORK_OPTIONS.map((option) => {
                  const Icon = option.icon;
                  const active = form.internalWorkType === option.type;
                  return (
                    <motion.button
                      key={option.type}
                      type="button"
                      whileTap={{ scale: 0.97 }}
                      onClick={() => updateField('internalWorkType', option.type)}
                      className={cn(
                        'flex flex-col items-start gap-1 rounded-2xl border p-2.5 text-left transition-colors cursor-pointer',
                        active
                          ? 'border-[var(--status-pending)] bg-[var(--status-pending-bg)] text-[var(--text-primary)]'
                          : 'border-[var(--border-hairline)] bg-[var(--bg-inset)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]',
                      )}
                    >
                      <Icon
                        className={cn(
                          'h-3.5 w-3.5',
                          active ? 'text-[var(--status-pending)]' : 'text-[var(--text-secondary)]',
                        )}
                      />
                      <span className="text-[11px] font-medium leading-tight">
                        {option.type}
                      </span>
                    </motion.button>
                  );
                })}
              </div>
            </div>

            <FormInput
              label="Work Title"
              placeholder={WORK_TITLE_PLACEHOLDERS[form.internalWorkType]}
              value={form.workTitle}
              onChange={(e) => updateField('workTitle', e.target.value)}
              error={errors.workTitle}
            />

            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {QUICK_LOCATIONS.map((loc) => {
                  const selected = form.workLocation === loc;
                  return (
                    <button
                      key={loc}
                      type="button"
                      onClick={() => updateField('workLocation', loc)}
                      className={cn(
                        'rounded-full border px-3 py-1.5 text-xs sm:px-2.5 sm:py-1 sm:text-[11px] font-medium transition-colors cursor-pointer',
                        selected
                          ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[var(--accent-ink)]'
                          : 'border-[var(--border-hairline)] bg-[var(--bg-inset)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                      )}
                    >
                      {loc}
                    </button>
                  );
                })}
              </div>
              <FormInput
                label="Work Location"
                placeholder="Select a quick room above or type location inside college"
                value={form.workLocation}
                onChange={(e) => updateField('workLocation', e.target.value)}
                error={errors.workLocation}
              />
            </div>

            <FormTextarea
              label="Work Description"
              placeholder="Briefly explain what task you are performing and who needs it..."
              value={form.workDescription}
              onChange={(e) => updateField('workDescription', e.target.value)}
              error={errors.workDescription}
            />
          </motion.div>
        )}

        {step === 1 && (
          <motion.div
            key="internal-step-1"
            initial={{ opacity: 0, x: 14 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -14 }}
            transition={{ duration: 0.22, ease: EASE_REFINED }}
            className="space-y-4"
          >
            <StaffSelectorCards
              label="Assigned Faculty / HOD Member"
              hint="Tap to choose assigning staff or HOD"
              value={form.assignedFacultyId}
              onChange={(uid) => updateField('assignedFacultyId', uid)}
              options={staffOptions}
              loading={loadingStaff}
              error={errors.assignedFacultyId}
            />

            <QuickScheduleBar
              currentDate={form.odStartDate}
              currentDuration={form.durationType}
              currentStartTime={form.startTime}
              currentEndTime={form.endTime}
              onSelectDate={(iso) => {
                setForm((prev) => ({
                  ...prev,
                  odStartDate: iso,
                  odEndDate: iso,
                  durationType:
                    prev.durationType === 'multi_day' ? 'full_day' : prev.durationType,
                }));
                if (errors.odStartDate || errors.odEndDate) {
                  setErrors((prev) => {
                    const next = { ...prev };
                    delete next.odStartDate;
                    delete next.odEndDate;
                    return next;
                  });
                }
              }}
              onSelectSession={({ durationType, startTime, endTime }) => {
                setForm((prev) => ({ ...prev, durationType, startTime, endTime }));
              }}
            />

            <div className="grid grid-cols-1 gap-3 min-[400px]:grid-cols-2 sm:gap-3.5">
              <FormInput
                type="date"
                label="OD Start Date"
                value={form.odStartDate}
                onChange={(e) => {
                  const next = e.target.value;
                  updateField('odStartDate', next);
                  if (form.odEndDate < next) {
                    updateField('odEndDate', next);
                  }
                }}
                error={errors.odStartDate}
              />
              <FormInput
                type="date"
                label="OD End Date"
                value={form.odEndDate}
                onChange={(e) => {
                  const next = e.target.value;
                  updateField('odEndDate', next);
                  if (next > form.odStartDate && form.durationType === 'full_day') {
                    updateField('durationType', 'multi_day');
                  }
                }}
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
                  error={errors.durationType}
                >
                  {DURATION_TYPES.map((dt) => (
                    <option key={dt} value={dt}>
                      {durationLabel(dt)}
                    </option>
                  ))}
                </FormSelect>
              </div>
            </div>

            <FormInput
              label="Additional Remarks"
              hint="Optional"
              placeholder="Lab session notes or team coordinators"
              value={form.remarks}
              onChange={(e) => updateField('remarks', e.target.value)}
              error={errors.remarks}
            />
          </motion.div>
        )}

        {step === 2 && (
          <motion.div
            key="internal-step-2"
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
              {/* Centered avatar / emerald check badge -> status -> work title */}
              <div className="flex flex-col items-center text-center space-y-1.5 pt-1">
                <div className="relative flex h-12 w-12 items-center justify-center">
                  <AnimatePresence mode="wait" initial={false}>
                    {submitStatus === 'success' ? (
                      <motion.div
                        key="internal-success-badge"
                        initial={{ scale: 0.55, opacity: 0, filter: 'blur(4px)' }}
                        animate={{ scale: 1, opacity: 1, filter: 'blur(0px)' }}
                        transition={SPRING_SNAPPY}
                        className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500 text-white shadow-[0_0_26px_rgba(34,197,94,0.65)]"
                      >
                        <Check className="h-6 w-6 stroke-[2.6]" />
                      </motion.div>
                    ) : (
                      <motion.div
                        key="internal-student-avatar"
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
                          : 'Submitted for Review'
                        : submitStatus === 'loading'
                          ? 'Submitting Internal OD...'
                          : `Sending to ${selectedStaff?.name ?? 'Assigned Staff'}`}
                    </motion.span>
                  </AnimatePresence>
                </div>

                <h3 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
                  {form.workTitle}
                </h3>
                <p className="text-xs text-[var(--text-secondary)]">
                  Internal OD · {form.internalWorkType} · {odDays}{' '}
                  {odDays === 1 ? 'day' : 'days'}
                </p>
              </div>

              {/* Clean inset details table */}
              <div className="divide-y divide-[var(--border-hairline)]/60 rounded-2xl border border-[var(--border-hairline)]/80 bg-[var(--bg-inset)] px-4 text-xs">
                <div className="flex items-center justify-between gap-4 py-2.5">
                  <span className="text-[var(--text-secondary)]">Assigned Authority</span>
                  <span className="text-right font-medium text-[var(--text-primary)]">
                    {selectedStaff
                      ? `${selectedStaff.name} (${selectedStaff.role === 'hod' ? 'HOD' : 'Faculty'})`
                      : 'Department Authority'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-4 py-2.5">
                  <span className="text-[var(--text-secondary)]">Location</span>
                  <span className="text-right font-medium text-[var(--text-primary)]">
                    {form.workLocation}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-4 py-2.5">
                  <span className="text-[var(--text-secondary)]">
                    {submitStatus === 'success' ? 'Submitted' : 'Routing'}
                  </span>
                  <AnimatePresence mode="popLayout" initial={false}>
                    <motion.span
                      key={submitStatus === 'success' ? 'time-done' : 'time-pending'}
                      initial={{ opacity: 0, y: 4, filter: 'blur(2px)' }}
                      animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                      exit={{ opacity: 0, y: -4, filter: 'blur(2px)' }}
                      transition={{ duration: 0.22 }}
                      className="text-right font-medium text-[var(--text-primary)]"
                    >
                      {submitStatus === 'success' ? (submittedAtTime ?? 'Just now') : 'In seconds'}
                    </motion.span>
                  </AnimatePresence>
                </div>
                <div className="flex items-center justify-between gap-4 py-2.5">
                  <span className="text-[var(--text-secondary)]">OD Period</span>
                  <span className="text-right font-medium text-[var(--text-primary)]">
                    {formatDateRange(form.odStartDate, form.odEndDate)} ·{' '}
                    {durationLabel(form.durationType)} · {form.startTime}–{form.endTime}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-4 py-2.5">
                  <span className="text-[var(--text-secondary)]">Proof</span>
                  <AnimatePresence mode="popLayout" initial={false}>
                    <motion.span
                      key={submitStatus === 'success' ? 'status-done' : 'status-ready'}
                      initial={{ opacity: 0, y: 4, filter: 'blur(2px)' }}
                      animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                      exit={{ opacity: 0, y: -4, filter: 'blur(2px)' }}
                      transition={{ duration: 0.22 }}
                      className="text-right font-medium text-[var(--text-primary)]"
                    >
                      {submitStatus === 'success'
                        ? submittedRequest?.status === 'draft'
                          ? 'Saved as Draft'
                          : 'Pending Faculty / HOD'
                        : 'Proof not required'}
                    </motion.span>
                  </AnimatePresence>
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
                  <Edit3 className="h-3 w-3" /> Edit Work
                </button>
                <button
                  type="button"
                  onClick={() => goToStep(1)}
                  className="inline-flex items-center gap-1 rounded-full border border-[var(--border-hairline)] px-3 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <Edit3 className="h-3 w-3" /> Edit Faculty &amp; Dates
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

      {(step < 2 || (submitStatus !== 'loading' && submitStatus !== 'success')) && (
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

          {step < 2 ? (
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

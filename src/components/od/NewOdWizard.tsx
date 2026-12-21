import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { Award, ArrowLeft, ArrowRight, Building2, Check, Edit3, Trophy } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { useSubmitOdMutation } from '@/hooks/useOdRequests';
import { useSystemSettings } from '@/hooks/useAdminData';
import {
  DURATION_TYPES,
  EVENT_CATEGORIES,
  stepOneEventSchema,
  stepTwoOdSchema,
} from '@/lib/validation';
import { calculateOdDays, durationLabel, formatDateRange } from '@/lib/utils';
import { EASE_REFINED, SPRING_LIQUID, SPRING_SNAPPY } from '@/lib/motion';
import { AnimatedStepper } from './AnimatedStepper';
import { InternalOdWizard } from './InternalOdWizard';
import { SportsOdWizard } from './SportsOdWizard';
import { FormInput, FormSelect, FormTextarea } from '@/components/ui/FormInput';
import { FileUpload } from '@/components/ui/FileUpload';
import { QuickScheduleBar } from '@/components/ui/QuickScheduleBar';
import { AnimatedButton } from '@/components/ui/AnimatedButton';
import { MorphingButton, type MorphButtonStatus } from '@/components/ui/MorphingButton';
import { SurfaceGlowCard } from '@/components/ui/SurfaceGlowCard';
import type {
  AttachmentRecord,
  DurationType,
  EventCategory,
  InternalWorkType,
  OdRequest,
  OdType,
  SportsActivityType,
} from '@/types/domain';

const WIZARD_STEPS = [
  { id: 0, title: 'Event' },
  { id: 1, title: 'OD Details' },
  { id: 2, title: 'Documents' },
  { id: 3, title: 'Review' },
];

interface WizardFormState {
  eventName: string;
  eventCategory: EventCategory;
  organizer: string;
  venue: string;
  eventStartDate: string;
  eventEndDate: string;
  startTime: string;
  endTime: string;
  description: string;
  reason: string;
  odStartDate: string;
  odEndDate: string;
  durationType: DurationType;
  remarks: string;
  attachments: AttachmentRecord[];
}

const todayIso = () => new Date().toISOString().slice(0, 10);

function initialFormState(): WizardFormState {
  const today = todayIso();
  return {
    eventName: '',
    eventCategory: 'Hackathon',
    organizer: '',
    venue: '',
    eventStartDate: today,
    eventEndDate: today,
    startTime: '09:00',
    endTime: '17:00',
    description: '',
    reason: '',
    odStartDate: today,
    odEndDate: today,
    durationType: 'full_day',
    remarks: '',
    attachments: [],
  };
}

export function NewOdWizard({
  onClose,
  initialOdType,
  initialCategory,
  initialInternalWorkType,
  initialSportsActivityType,
}: {
  onClose: () => void;
  initialOdType?: OdType;
  initialCategory?: EventCategory;
  initialInternalWorkType?: InternalWorkType;
  initialSportsActivityType?: SportsActivityType;
}) {
  const [selectedOdType, setSelectedOdType] = useState<OdType | null>(() => {
    if (initialOdType) return initialOdType;
    if (initialCategory) return 'event_participation';
    if (initialInternalWorkType) return 'internal_department_work';
    if (initialSportsActivityType) return 'sports';
    return null;
  });

  if (selectedOdType === null) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={SPRING_LIQUID}
        className="space-y-4 py-1"
      >
        <div className="space-y-1 text-center">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-tertiary)]">
            Step 1 · Select OD Category
          </p>
          <p className="text-xs text-[var(--text-secondary)]">
            Choose event participation, internal department work, or college sports activity.
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <motion.button
            type="button"
            whileHover={{ y: -2, scale: 1.01 }}
            whileTap={{ scale: 0.98 }}
            transition={SPRING_LIQUID}
            onClick={() => setSelectedOdType('event_participation')}
            className="group flex flex-row items-center gap-3.5 rounded-[20px] border border-[var(--border-hairline)] bg-[var(--bg-inset)] p-3.5 text-left transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-elevated)]/60 cursor-pointer sm:flex-col sm:items-stretch sm:justify-between sm:gap-4 sm:rounded-[22px] sm:p-4"
          >
            <div className="flex shrink-0 items-center justify-between gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[var(--bg-card)] border border-[var(--border-hairline)] text-[var(--text-primary)]">
                <Award className="h-5 w-5" />
              </span>
              <ArrowRight className="hidden h-4 w-4 text-[var(--text-tertiary)] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--text-primary)] sm:block" />
            </div>
            <div className="min-w-0 flex-1">
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                Event Participation OD
              </h3>
              <p className="mt-0.5 sm:mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                Hackathons, workshops, conferences, symposiums, contests &amp; seminars.
              </p>
            </div>
            <ArrowRight className="h-4 w-4 shrink-0 text-[var(--text-tertiary)] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--text-primary)] sm:hidden" />
          </motion.button>

          <motion.button
            type="button"
            whileHover={{ y: -2, scale: 1.01 }}
            whileTap={{ scale: 0.98 }}
            transition={SPRING_LIQUID}
            onClick={() => setSelectedOdType('internal_department_work')}
            className="group flex flex-row items-center gap-3.5 rounded-[20px] border border-[var(--status-pending-border)] bg-[var(--status-pending-bg)]/45 p-3.5 text-left transition-colors hover:border-[var(--status-pending)] hover:bg-[var(--status-pending-bg)]/75 cursor-pointer sm:flex-col sm:items-stretch sm:justify-between sm:gap-4 sm:rounded-[22px] sm:p-4"
          >
            <div className="flex shrink-0 items-center justify-between gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[var(--status-pending-bg)] border border-[var(--status-pending-border)] text-[var(--status-pending)]">
                <Building2 className="h-5 w-5" />
              </span>
              <ArrowRight className="hidden h-4 w-4 text-[var(--status-pending)] transition-transform group-hover:translate-x-0.5 sm:block" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                  Internal Dept Work
                </h3>
                <span className="rounded-full border border-[var(--status-pending-border)] bg-[var(--bg-card)] px-2 py-0.5 text-[10px] font-medium text-[var(--status-pending)]">
                  No proof
                </span>
              </div>
              <p className="mt-0.5 sm:mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                Department coordination, technical support, lab setup &amp; volunteering.
              </p>
            </div>
            <ArrowRight className="h-4 w-4 shrink-0 text-[var(--status-pending)] transition-transform group-hover:translate-x-0.5 sm:hidden" />
          </motion.button>

          <motion.button
            type="button"
            whileHover={{ y: -2, scale: 1.01 }}
            whileTap={{ scale: 0.98 }}
            transition={SPRING_LIQUID}
            onClick={() => setSelectedOdType('sports')}
            className="group flex flex-row items-center gap-3.5 rounded-[20px] border border-[var(--status-approved-border)] bg-[var(--status-approved-bg)]/45 p-3.5 text-left transition-colors hover:border-[var(--status-approved)] hover:bg-[var(--status-approved-bg)]/75 cursor-pointer sm:flex-col sm:items-stretch sm:justify-between sm:gap-4 sm:rounded-[22px] sm:p-4"
          >
            <div className="flex shrink-0 items-center justify-between gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[var(--status-approved-bg)] border border-[var(--status-approved-border)] text-[var(--status-approved)]">
                <Trophy className="h-5 w-5" />
              </span>
              <ArrowRight className="hidden h-4 w-4 text-[var(--status-approved)] transition-transform group-hover:translate-x-0.5 sm:block" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">Sports OD</h3>
                <span className="rounded-full border border-[var(--status-approved-border)] bg-[var(--bg-card)] px-2 py-0.5 text-[10px] font-medium text-[var(--status-approved)]">
                  Athletics &amp; Meets
                </span>
              </div>
              <p className="mt-0.5 sm:mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                College practice, training camps, trials &amp; inter-college tournaments.
              </p>
            </div>
            <ArrowRight className="h-4 w-4 shrink-0 text-[var(--status-approved)] transition-transform group-hover:translate-x-0.5 sm:hidden" />
          </motion.button>
        </div>

        <div className="flex justify-end border-t border-[var(--border-hairline)] pt-4">
          <AnimatedButton variant="ghost" onClick={onClose} className="w-full sm:w-auto">
            Cancel
          </AnimatedButton>
        </div>
      </motion.div>
    );
  }

  if (selectedOdType === 'internal_department_work') {
    return (
      <InternalOdWizard
        onClose={onClose}
        initialWorkType={initialInternalWorkType}
        onChangeOdType={initialOdType ? undefined : () => setSelectedOdType(null)}
      />
    );
  }

  if (selectedOdType === 'sports') {
    return (
      <SportsOdWizard
        onClose={onClose}
        initialActivityType={initialSportsActivityType}
        onChangeOdType={initialOdType ? undefined : () => setSelectedOdType(null)}
      />
    );
  }

  return (
    <EventParticipationWizard
      onClose={onClose}
      initialCategory={initialCategory}
      onChangeOdType={initialOdType ? undefined : () => setSelectedOdType(null)}
    />
  );
}

function EventParticipationWizard({
  onClose,
  initialCategory,
  onChangeOdType,
}: {
  onClose: () => void;
  initialCategory?: EventCategory;
  onChangeOdType?: () => void;
}) {
  const { user } = useAuth();
  const { showToast, updateToast } = useToast();
  const navigate = useNavigate();
  const submitMutation = useSubmitOdMutation();
  const { data: settings } = useSystemSettings();
  const topRef = useRef<HTMLDivElement>(null);

  const draftKey = `zyro_od_wizard_draft_${user?.uid ?? 'anon'}`;
  const [draftRequestId] = useState(() => `draft_${Date.now()}`);
  const [step, setStep] = useState(0);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitStatus, setSubmitStatus] = useState<MorphButtonStatus>('idle');
  const [isSavingDraft, setIsSavingDraft] = useState(false);
  const [submittedRequest, setSubmittedRequest] = useState<OdRequest | null>(null);
  const [submittedAtTime, setSubmittedAtTime] = useState<string | null>(null);

  const [form, setForm] = useState<WizardFormState>(() => {
    try {
      const saved = localStorage.getItem(draftKey);
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<WizardFormState>;
        return {
          ...initialFormState(),
          ...parsed,
          eventCategory: initialCategory ?? parsed.eventCategory ?? 'Hackathon',
        };
      }
    } catch {
      // ignore storage issues
    }
    return {
      ...initialFormState(),
      eventCategory: initialCategory ?? 'Hackathon',
    };
  });

  // Persist local draft automatically
  useEffect(() => {
    try {
      localStorage.setItem(draftKey, JSON.stringify(form));
    } catch {
      // ignore
    }
  }, [form, draftKey]);

  const updateField = <K extends keyof WizardFormState>(key: K, value: WizardFormState[K]) => {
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
      const parsed = stepOneEventSchema.safeParse(form);
      if (!parsed.success) {
        const fieldErrs: Record<string, string> = {};
        parsed.error.issues.forEach((issue) => {
          const path = String(issue.path[0] ?? 'eventName');
          if (!fieldErrs[path]) fieldErrs[path] = issue.message;
        });
        setErrors(fieldErrs);
        return false;
      }
    }
    if (step === 1) {
      const parsed = stepTwoOdSchema.safeParse(form);
      if (!parsed.success) {
        const fieldErrs: Record<string, string> = {};
        parsed.error.issues.forEach((issue) => {
          const path = String(issue.path[0] ?? 'reason');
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
    // Sync OD dates smoothly when moving from step 1 if untouched
    if (step === 0 && !form.reason) {
      setForm((prev) => ({
        ...prev,
        odStartDate: prev.eventStartDate,
        odEndDate: prev.eventEndDate,
        durationType:
          prev.eventEndDate > prev.eventStartDate ? 'multi_day' : prev.durationType,
      }));
    }
    goToStep(Math.min(3, step + 1));
  };

  const handleSubmit = async (saveAsDraft = false) => {
    const s1 = stepOneEventSchema.safeParse(form);
    const s2 = stepTwoOdSchema.safeParse(form);
    if (!s1.success || !s2.success) {
      showToast({
        variant: 'error',
        title: 'Incomplete OD Details',
        description: 'Review highlighted fields before submitting.',
      });
      setTimeout(() => {
        goToStep(!s1.success ? 0 : 1);
      }, 0);
      return;
    }

    setSubmitError(null);
    setSubmitStatus('loading');
    const toastId = showToast({
      variant: 'pending',
      title: saveAsDraft ? 'Saving draft...' : 'Submitting OD request...',
      description: form.eventName,
    });

    try {
      setIsSavingDraft(saveAsDraft);
      const [created] = await Promise.all([
        submitMutation.mutateAsync({
          payload: {
            odType: 'event_participation',
            ...form,
            remarks: form.remarks.trim() || undefined,
            saveAsDraft,
          },
        }),
        // Keep the frosted "Processing..." state readable before the upward sweep fires
        new Promise((resolve) => setTimeout(resolve, 600)),
      ]);

      // Only transition to success AFTER Firestore confirms
      setSubmittedRequest(created);
      setSubmittedAtTime(
        new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }),
      );
      setSubmitStatus('success');
      localStorage.removeItem(draftKey);
      updateToast(toastId, {
        variant: 'success',
        title: saveAsDraft ? 'Draft saved' : 'OD request submitted',
        description: created.eventName,
        actionLabel: 'View',
        onAction: () => {
          onClose();
          navigate(`/student/requests/${created.id}`);
        },
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to save OD request.';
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

  const categories = settings?.permittedCategories ?? [...EVENT_CATEGORIES];
  const maxMb = settings?.maxUploadSizeMb ?? 5;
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
        <div className="mb-4 flex items-center justify-between gap-2 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3.5 py-2 text-xs">
          <span className="inline-flex items-center gap-1.5 font-medium text-[var(--text-primary)]">
            <Award className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
            <span>Event Participation OD</span>
          </span>
          <button
            type="button"
            onClick={onChangeOdType}
            className="text-[11px] font-medium text-[var(--text-secondary)] underline-offset-2 hover:text-[var(--text-primary)] hover:underline cursor-pointer"
          >
            Switch type
          </button>
        </div>
      )}
      <AnimatedStepper
        steps={WIZARD_STEPS}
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
            key="step-0"
            initial={{ opacity: 0, x: 14 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -14 }}
            transition={{ duration: 0.22, ease: EASE_REFINED }}
            className="space-y-4"
          >
            <FormInput
              label="Event Name"
              placeholder="e.g. Smart India Hackathon Finals"
              value={form.eventName}
              onChange={(e) => updateField('eventName', e.target.value)}
              error={errors.eventName}
            />

            <div className="grid gap-3.5 sm:grid-cols-2">
              <FormSelect
                label="Event Category"
                value={form.eventCategory}
                onChange={(e) => updateField('eventCategory', e.target.value as EventCategory)}
                error={errors.eventCategory}
              >
                {categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </FormSelect>

              <FormInput
                label="Organizing Institution"
                placeholder="e.g. IIT Madras"
                value={form.organizer}
                onChange={(e) => updateField('organizer', e.target.value)}
                error={errors.organizer}
              />
            </div>

            <FormInput
              label="Event Venue"
              placeholder="e.g. Research Park Auditorium, Chennai"
              value={form.venue}
              onChange={(e) => updateField('venue', e.target.value)}
              error={errors.venue}
            />

            <div className="grid grid-cols-1 gap-3 min-[400px]:grid-cols-2 sm:gap-3.5">
              <FormInput
                type="date"
                label="Event Start Date"
                value={form.eventStartDate}
                onChange={(e) => updateField('eventStartDate', e.target.value)}
                error={errors.eventStartDate}
              />
              <FormInput
                type="date"
                label="Event End Date"
                value={form.eventEndDate}
                onChange={(e) => updateField('eventEndDate', e.target.value)}
                error={errors.eventEndDate}
              />
            </div>

            <div className="grid grid-cols-2 gap-3 sm:gap-3.5">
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
            </div>

            <FormTextarea
              label="Event Description"
              placeholder="Briefly describe the event agenda and your participation role..."
              value={form.description}
              onChange={(e) => updateField('description', e.target.value)}
              error={errors.description}
            />
          </motion.div>
        )}

        {step === 1 && (
          <motion.div
            key="step-1"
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
                    {user?.departmentCode} · Y{user?.year ?? 1}-{user?.section ?? 'A'}
                  </span>
                </div>
              </div>
            </div>

            <FormTextarea
              label="Reason for Requesting OD"
              placeholder="State why On-Duty permission is needed (e.g., finalist selection, paper presentation)..."
              value={form.reason}
              onChange={(e) => updateField('reason', e.target.value)}
              error={errors.reason}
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
                onChange={(e) => updateField('odStartDate', e.target.value)}
                error={errors.odStartDate}
              />
              <FormInput
                type="date"
                label="OD End Date"
                value={form.odEndDate}
                onChange={(e) => updateField('odEndDate', e.target.value)}
                error={errors.odEndDate}
              />
            </div>

            <FormSelect
              label="OD Duration Type"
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

            <FormInput
              label="Additional Remarks"
              hint="Optional"
              placeholder="Team members, faculty mentor note, or travel details"
              value={form.remarks}
              onChange={(e) => updateField('remarks', e.target.value)}
              error={errors.remarks}
            />
          </motion.div>
        )}

        {step === 2 && (
          <motion.div
            key="step-2"
            initial={{ opacity: 0, x: 14 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -14 }}
            transition={{ duration: 0.22, ease: EASE_REFINED }}
            className="space-y-4"
          >
            <FileUpload
              studentId={user?.uid ?? 'student'}
              draftRequestId={draftRequestId}
              attachments={form.attachments}
              onChange={(next) => updateField('attachments', next)}
              maxSizeMb={maxMb}
            />
            <p className="text-xs text-[var(--text-secondary)]">
              Attaching an official invitation or registration receipt speeds up Faculty Advisor verification.
            </p>
          </motion.div>
        )}

        {step === 3 && (
          <motion.div
            key="step-3"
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
              {/* Reference 2 centered avatar/check badge -> subtitle -> hero title */}
              <div className="flex flex-col items-center text-center space-y-1.5 pt-1">
                <div className="relative flex h-12 w-12 items-center justify-center">
                  <AnimatePresence mode="wait" initial={false}>
                    {submitStatus === 'success' ? (
                      <motion.div
                        key="success-badge"
                        initial={{ scale: 0.55, opacity: 0, filter: 'blur(4px)' }}
                        animate={{ scale: 1, opacity: 1, filter: 'blur(0px)' }}
                        transition={SPRING_SNAPPY}
                        className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500 text-white shadow-[0_0_26px_rgba(34,197,94,0.65)]"
                      >
                        <Check className="h-6 w-6 stroke-[2.6]" />
                      </motion.div>
                    ) : (
                      <motion.div
                        key="student-avatar"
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
                          ? isSavingDraft
                            ? 'Saving draft...'
                            : 'Submitting to Staff & HOD'
                          : 'Sending to Staff & HOD'}
                    </motion.span>
                  </AnimatePresence>
                </div>

                <h3 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
                  {form.eventName}
                </h3>
                <p className="text-xs text-[var(--text-secondary)]">
                  {form.eventCategory} · {odDays} {odDays === 1 ? 'day' : 'days'} · {form.organizer}
                </p>
              </div>

              {/* Reference 2 clean inset key-value table with live row transitions */}
              <div className="divide-y divide-[var(--border-hairline)]/60 rounded-2xl border border-[var(--border-hairline)]/80 bg-[var(--bg-inset)] px-4 text-xs">
                <div className="flex items-center justify-between gap-4 py-2.5">
                  <span className="text-[var(--text-secondary)]">Student</span>
                  <span className="text-right font-medium text-[var(--text-primary)]">
                    {user?.name ?? 'Student'} · {user?.registerNumber ?? 'BCA'}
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
                    {durationLabel(form.durationType)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-4 py-2.5">
                  <span className="text-[var(--text-secondary)]">Status</span>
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
                          : 'Pending Staff / HOD'
                        : form.attachments.length === 0
                          ? 'Ready · No proof attached'
                          : `Ready · ${form.attachments.length} file(s)`}
                    </motion.span>
                  </AnimatePresence>
                </div>
              </div>

              {/* Reference 2 exact inside-card full-width pill action: Confirm -> Processing... -> Done */}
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
                  <Edit3 className="h-3 w-3" /> Edit Event
                </button>
                <button
                  type="button"
                  onClick={() => goToStep(1)}
                  className="inline-flex items-center gap-1 rounded-full border border-[var(--border-hairline)] px-3 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <Edit3 className="h-3 w-3" /> Edit Dates
                </button>
                <button
                  type="button"
                  onClick={() => goToStep(2)}
                  className="inline-flex items-center gap-1 rounded-full border border-[var(--border-hairline)] px-3 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <Edit3 className="h-3 w-3" /> Edit Proofs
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

      {/* Footer navigation */}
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

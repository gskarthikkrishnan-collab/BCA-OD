import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowLeft, ArrowRight, CheckCircle2, Edit3 } from 'lucide-react';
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
import { durationLabel, formatDateRange } from '@/lib/utils';
import { EASE_REFINED } from '@/lib/motion';
import { AnimatedStepper } from './AnimatedStepper';
import { FormInput, FormSelect, FormTextarea } from '@/components/ui/FormInput';
import { FileUpload } from '@/components/ui/FileUpload';
import { AnimatedButton } from '@/components/ui/AnimatedButton';
import { MorphingButton, type MorphButtonStatus } from '@/components/ui/MorphingButton';
import { SurfaceGlowCard } from '@/components/ui/SurfaceGlowCard';
import type { AttachmentRecord, DurationType, EventCategory } from '@/types/domain';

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
  initialCategory,
}: {
  onClose: () => void;
  initialCategory?: EventCategory;
}) {
  const { user } = useAuth();
  const { showToast, updateToast } = useToast();
  const navigate = useNavigate();
  const submitMutation = useSubmitOdMutation();
  const { data: settings } = useSystemSettings();

  const draftKey = `zyro_od_wizard_draft_${user?.uid ?? 'anon'}`;
  const [draftRequestId] = useState(() => `draft_${Date.now()}`);
  const [step, setStep] = useState(0);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitStatus, setSubmitStatus] = useState<MorphButtonStatus>('idle');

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
    setStep((s) => Math.min(3, s + 1));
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
      setStep(!s1.success ? 0 : 1);
      return;
    }

    setSubmitStatus('loading');
    const toastId = showToast({
      variant: 'pending',
      title: saveAsDraft ? 'Saving draft...' : 'Submitting OD request...',
      description: form.eventName,
    });

    try {
      const created = await submitMutation.mutateAsync({
        payload: {
          ...form,
          remarks: form.remarks.trim() || undefined,
          saveAsDraft,
        },
      });

      // Only transition to success AFTER backend confirms
      setSubmitStatus('success');
      localStorage.removeItem(draftKey);
      updateToast(toastId, {
        variant: 'success',
        title: saveAsDraft ? 'Draft saved' : 'OD request submitted',
        description: created.eventName,
        actionLabel: 'Track',
        onAction: () => navigate(`/student/requests/${created.id}`),
      });

      setTimeout(() => {
        onClose();
        navigate(`/student/requests/${created.id}`);
      }, 650);
    } catch (err) {
      setSubmitStatus('error');
      updateToast(toastId, {
        variant: 'error',
        title: 'Submission failed',
        description: err instanceof Error ? err.message : 'Unable to save OD request.',
      });
      setTimeout(() => setSubmitStatus('idle'), 1400);
    }
  };

  const categories = settings?.permittedCategories ?? [...EVENT_CATEGORIES];
  const maxMb = settings?.maxUploadSizeMb ?? 5;

  return (
    <div>
      <AnimatedStepper
        steps={WIZARD_STEPS}
        currentStep={step}
        onStepClick={(idx) => {
          if (idx < step) setStep(idx);
        }}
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

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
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

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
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
              <div className="mt-2 grid grid-cols-2 gap-y-1.5 gap-x-4">
                <div>
                  <span className="text-[var(--text-secondary)]">Name: </span>
                  <span className="font-medium text-[var(--text-primary)]">{user?.name}</span>
                </div>
                <div>
                  <span className="text-[var(--text-secondary)]">Reg No: </span>
                  <span className="font-mono font-medium text-[var(--text-primary)]">
                    {user?.registerNumber ?? '—'}
                  </span>
                </div>
                <div>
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

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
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
              className="p-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-secondary)]">
                    Summary Review
                  </span>
                  <h3 className="mt-1 text-base font-semibold text-[var(--text-primary)]">
                    {form.eventName}
                  </h3>
                  <p className="text-xs text-[var(--text-secondary)]">
                    {form.eventCategory} · {form.organizer}
                  </p>
                </div>
                {submitStatus === 'success' && (
                  <CheckCircle2 className="h-6 w-6 shrink-0 text-emerald-500" />
                )}
              </div>

              <div className="mt-4 space-y-2.5 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-inset)] p-3.5 text-xs">
                <div className="flex items-center justify-between gap-4">
                  <span className="text-[var(--text-secondary)]">Venue</span>
                  <span className="text-right font-medium text-[var(--text-primary)]">{form.venue}</span>
                </div>
                <div className="flex items-center justify-between gap-4">
                  <span className="text-[var(--text-secondary)]">OD Dates</span>
                  <span className="text-right font-medium text-[var(--text-primary)]">
                    {formatDateRange(form.odStartDate, form.odEndDate)} ({durationLabel(form.durationType)})
                  </span>
                </div>
                <div className="flex items-center justify-between gap-4">
                  <span className="text-[var(--text-secondary)]">Time Window</span>
                  <span className="text-right font-medium text-[var(--text-primary)]">
                    {form.startTime} – {form.endTime}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-4">
                  <span className="text-[var(--text-secondary)]">Attachments</span>
                  <span className="text-right font-medium text-[var(--text-primary)]">
                    {form.attachments.length === 0
                      ? 'None attached'
                      : `${form.attachments.length} file(s)`}
                  </span>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setStep(0)}
                  className="inline-flex items-center gap-1 rounded-full border border-[var(--border-hairline)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <Edit3 className="h-3 w-3" /> Edit Event
                </button>
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="inline-flex items-center gap-1 rounded-full border border-[var(--border-hairline)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <Edit3 className="h-3 w-3" /> Edit OD Dates
                </button>
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="inline-flex items-center gap-1 rounded-full border border-[var(--border-hairline)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <Edit3 className="h-3 w-3" /> Edit Proofs
                </button>
              </div>
            </SurfaceGlowCard>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Footer navigation */}
      <div className="mt-6 flex flex-col-reverse gap-2.5 border-t border-[var(--border-hairline)] pt-4 sm:flex-row sm:items-center sm:justify-between">
        {step > 0 ? (
          <AnimatedButton
            variant="ghost"
            className="w-full sm:w-auto"
            onClick={() => setStep((s) => Math.max(0, s - 1))}
            disabled={submitStatus === 'loading' || submitStatus === 'success'}
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back</span>
          </AnimatedButton>
        ) : (
          <AnimatedButton variant="ghost" className="w-full sm:w-auto" onClick={onClose}>
            Cancel
          </AnimatedButton>
        )}

        {step < 3 ? (
          <AnimatedButton variant="primary" className="w-full sm:w-auto" onClick={handleNext}>
            <span>Continue</span>
            <ArrowRight className="h-4 w-4" />
          </AnimatedButton>
        ) : (
          <div className="flex flex-col-reverse gap-2.5 sm:flex-1 sm:flex-row sm:items-center sm:justify-end">
            <AnimatedButton
              variant="secondary"
              className="w-full sm:w-auto"
              onClick={() => handleSubmit(true)}
              disabled={submitStatus === 'loading' || submitStatus === 'success'}
            >
              Save Draft
            </AnimatedButton>
            <div className="w-full sm:w-44">
              <MorphingButton
                status={submitStatus}
                idleLabel="Confirm & Submit"
                loadingLabel="Submitting..."
                successLabel="Submitted"
                onClick={() => handleSubmit(false)}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

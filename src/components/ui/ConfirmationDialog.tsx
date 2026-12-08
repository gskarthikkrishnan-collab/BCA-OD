import { useState } from 'react';
import { AnimatedModal } from './AnimatedModal';
import { AnimatedButton } from './AnimatedButton';
import { FormTextarea } from './FormInput';
import { MorphingButton, type MorphButtonStatus } from './MorphingButton';

interface ConfirmationDialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description: string;
  confirmLabel: string;
  tone?: 'approve' | 'reject' | 'neutral';
  requireReason?: boolean;
  reasonLabel?: string;
  reasonPlaceholder?: string;
  onConfirm: (reason?: string) => Promise<void> | void;
}

export function ConfirmationDialog({
  open,
  onClose,
  title,
  description,
  confirmLabel,
  tone = 'neutral',
  requireReason = false,
  reasonLabel = 'Comments / Reason',
  reasonPlaceholder = 'Enter review comments...',
  onConfirm,
}: ConfirmationDialogProps) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<MorphButtonStatus>('idle');

  const handleConfirm = async () => {
    if (requireReason && reason.trim().length < 5) {
      setError('Please provide a clear reason (at least 5 characters).');
      return;
    }
    setError(null);
    setStatus('loading');
    try {
      await onConfirm(reason.trim() || undefined);
      setStatus('success');
      setTimeout(() => {
        setStatus('idle');
        setReason('');
        onClose();
      }, 650);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed.');
      setStatus('error');
      setTimeout(() => setStatus('idle'), 1400);
    }
  };

  return (
    <AnimatedModal open={open} onClose={onClose} title={title} subtitle={description} maxWidthClass="max-w-md">
      <div className="space-y-4">
        <FormTextarea
          label={requireReason ? `${reasonLabel} (Required)` : `${reasonLabel} (Optional)`}
          placeholder={reasonPlaceholder}
          value={reason}
          onChange={(e) => {
            setReason(e.target.value);
            if (error) setError(null);
          }}
          error={error ?? undefined}
          rows={3}
        />

        <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:items-center sm:justify-end sm:gap-2.5">
          <AnimatedButton
            variant="ghost"
            onClick={onClose}
            disabled={status === 'loading'}
            className="w-full sm:w-auto"
          >
            Cancel
          </AnimatedButton>
          <div className="w-full sm:w-auto sm:min-w-[150px]">
            <MorphingButton
              status={status}
              idleLabel={confirmLabel}
              loadingLabel="Saving..."
              successLabel={tone === 'approve' ? 'Approved' : 'Confirmed'}
              onClick={handleConfirm}
              className={
                tone === 'reject' && status === 'idle'
                  ? '!bg-[var(--status-rejected)] !text-white'
                  : undefined
              }
            />
          </div>
        </div>
      </div>
    </AnimatedModal>
  );
}

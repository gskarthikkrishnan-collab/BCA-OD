import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileCheck2,
  FileX2,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { useCompleteOdRequestsMutation } from '@/hooks/useOdRequests';
import { useSystemSettings } from '@/hooks/useAdminData';
import { AnimatedModal } from '@/components/ui/AnimatedModal';
import { AnimatedButton } from '@/components/ui/AnimatedButton';
import { FileUpload } from '@/components/ui/FileUpload';
import { FormInput } from '@/components/ui/FormInput';
import { cn } from '@/lib/utils';
import type { AttachmentRecord, CompletionMethod, OdRequest } from '@/types/domain';

const EVENT_PROOF_CATEGORIES: { id: AttachmentRecord['type']; label: string }[] = [
  { id: 'certificate', label: 'Certificate' },
  { id: 'evidence', label: 'Event Photo / Proof' },
  { id: 'achievement', label: 'Winner / Merit' },
  { id: 'other', label: 'Supporting Doc' },
];

interface CompletionModalProps {
  open: boolean;
  onClose: () => void;
  requests: OdRequest[];
  eventTitle?: string;
  eventGroupKey?: string;
  onCompleted?: () => void;
}

export function CompletionModal({
  open,
  onClose,
  requests,
  eventTitle,
  eventGroupKey,
  onCompleted,
}: CompletionModalProps) {
  const { user } = useAuth();
  const { showToast, updateToast } = useToast();
  const { data: settings } = useSystemSettings();
  const completeMutation = useCompleteOdRequestsMutation();

  const [method, setMethod] = useState<CompletionMethod>('with_documents');
  const [attachments, setAttachments] = useState<AttachmentRecord[]>([]);
  const [withoutProofReason, setWithoutProofReason] = useState('');
  const [notes, setNotes] = useState('');
  const [confirmingNoFile, setConfirmingNoFile] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const resolvedTitle = useMemo(() => {
    if (eventTitle) return eventTitle;
    const first = requests[0];
    if (!first) return 'Event Completion';
    return first.activityName ?? first.workTitle ?? first.eventName;
  }, [eventTitle, requests]);

  const uploadTargetOwnerId = useMemo(() => {
    if (requests.length === 1 && requests[0]?.studentId) {
      return requests[0].studentId;
    }
    return user?.uid ?? 'staff';
  }, [requests, user?.uid]);

  const sharedUploadGroupId = useMemo(() => {
    if (requests.length === 1 && requests[0]?.id) {
      return `od_${requests[0].id}`;
    }
    const cleanKey = (eventGroupKey ?? resolvedTitle)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .slice(0, 32);
    const idFingerprint = requests
      .map((r) => r.id.slice(-4))
      .sort()
      .join('_')
      .slice(0, 24);
    return `batch_${cleanKey || 'event'}_${idFingerprint || Date.now()}`;
  }, [eventGroupKey, requests, resolvedTitle]);

  const resetAndClose = () => {
    setMethod('with_documents');
    setAttachments([]);
    setWithoutProofReason('');
    setNotes('');
    setConfirmingNoFile(false);
    setError(null);
    onClose();
  };

  const handleSubmit = async () => {
    if (!user || requests.length === 0) return;
    setError(null);

    if (method === 'with_documents' && attachments.length === 0) {
      setError('Upload at least one proof file (photo, certificate, or PDF), or switch to "No Files – Grant OD".');
      return;
    }

    if (method === 'without_documents') {
      if (withoutProofReason.trim().length < 5) {
        setError('Please enter a clear reason (at least 5 characters) for granting OD without documents.');
        return;
      }
      if (!confirmingNoFile) {
        setConfirmingNoFile(true);
        return;
      }
    }

    const toastId = showToast({
      variant: 'pending',
      title: `Confirming completion for ${requests.length} student${requests.length === 1 ? '' : 's'}...`,
      description: resolvedTitle,
    });

    try {
      await completeMutation.mutateAsync({
        requestIds: requests.map((r) => r.id),
        method,
        attachments: method === 'with_documents' ? attachments : [],
        withoutProofReason: method === 'without_documents' ? withoutProofReason.trim() : undefined,
        notes: notes.trim() || undefined,
        eventGroupKey: eventGroupKey ?? sharedUploadGroupId,
      });

      updateToast(toastId, {
        variant: 'success',
        title: 'OD Fully Approved / Completed',
        description:
          method === 'without_documents'
            ? `${requests.length} record${requests.length === 1 ? '' : 's'} · Approved Without Documents`
            : `${requests.length} record${requests.length === 1 ? '' : 's'} · Proof attached & completed`,
      });
      onCompleted?.();
      resetAndClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to complete OD requests.';
      setError(msg);
      updateToast(toastId, {
        variant: 'error',
        title: 'Completion failed',
        description: msg,
      });
    }
  };

  return (
    <AnimatedModal
      open={open}
      onClose={resetAndClose}
      title="Confirm Event Completion"
      subtitle={`Grant final OD approval for ${requests.length} participating student${requests.length === 1 ? '' : 's'}.`}
    >
      <div className="space-y-4">
        {/* Event & Students Summary */}
        <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-inset)] p-3.5 space-y-2">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[11px] font-medium text-[var(--text-secondary)]">Event / Activity</p>
              <p className="text-sm font-semibold text-[var(--text-primary)]">{resolvedTitle}</p>
            </div>
            <span className="inline-flex items-center gap-1 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--text-primary)] shrink-0">
              <Users className="h-3 w-3" />
              {requests.length}
            </span>
          </div>

          <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto pt-1">
            {requests.map((req) => (
              <span
                key={req.id}
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]"
              >
                <span>{req.studentSnapshot.name} ({req.studentSnapshot.registerNumber})</span>
                <span className="font-mono text-[10px] text-[var(--text-primary)] bg-[var(--bg-elevated)] px-1.5 py-0.2 rounded">
                  {req.approvalRef ?? `ID:${req.id.slice(-6).toUpperCase()}`}
                </span>
              </span>
            ))}
          </div>
        </div>

        {/* Option A / Option B Selector */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => {
              setMethod('with_documents');
              setConfirmingNoFile(false);
              setError(null);
            }}
            className={cn(
              'flex items-start gap-2.5 rounded-2xl border p-3 text-left transition-colors cursor-pointer',
              method === 'with_documents'
                ? 'border-[var(--accent-primary)] bg-[var(--bg-elevated)]'
                : 'border-[var(--border-hairline)] bg-[var(--bg-card)] hover:border-[var(--border-strong)]',
            )}
          >
            <FileCheck2
              className={cn(
                'h-4 w-4 shrink-0 mt-0.5',
                method === 'with_documents' ? 'text-[var(--status-approved)]' : 'text-[var(--text-tertiary)]',
              )}
            />
            <div>
              <p className="text-xs font-semibold text-[var(--text-primary)]">
                Upload Proof &amp; Grant OD
              </p>
              <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                Attach photos, certificates, or PDFs once for all selected students.
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              setMethod('without_documents');
              setConfirmingNoFile(false);
              setError(null);
            }}
            className={cn(
              'flex items-start gap-2.5 rounded-2xl border p-3 text-left transition-colors cursor-pointer',
              method === 'without_documents'
                ? 'border-[var(--status-pending-border)] bg-[var(--status-pending-bg)]/70'
                : 'border-[var(--border-hairline)] bg-[var(--bg-card)] hover:border-[var(--border-strong)]',
            )}
          >
            <FileX2
              className={cn(
                'h-4 w-4 shrink-0 mt-0.5',
                method === 'without_documents' ? 'text-[var(--status-pending)]' : 'text-[var(--text-tertiary)]',
              )}
            />
            <div>
              <p className="text-xs font-semibold text-[var(--text-primary)]">
                No Files – Grant OD
              </p>
              <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                Grant final OD without proof. Requires a documented reason.
              </p>
            </div>
          </button>
        </div>

        {/* Option A Content */}
        {method === 'with_documents' && (
          <div className="space-y-3">
            <FileUpload
              studentId={uploadTargetOwnerId}
              draftRequestId={sharedUploadGroupId}
              attachments={attachments}
              onChange={(next) => {
                setAttachments(next);
                if (next.length > 0) setError(null);
              }}
              maxSizeMb={settings?.maxUploadSizeMb ?? 5}
              categories={EVENT_PROOF_CATEGORIES}
            />
            <FormInput
              label="Completion Remarks"
              hint="Optional"
              placeholder="Optional verification notes recorded in audit history..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>
        )}

        {/* Option B Content */}
        {method === 'without_documents' && (
          <div className="space-y-3">
            <FormInput
              label="Reason for Granting OD Without Proof"
              hint="Required (min 5 chars)"
              placeholder="e.g. Organizer confirmed attendance verbally; certificates pending release..."
              value={withoutProofReason}
              onChange={(e) => {
                setWithoutProofReason(e.target.value);
                setConfirmingNoFile(false);
                if (e.target.value.trim().length >= 5) setError(null);
              }}
              required
            />
            <FormInput
              label="Additional Notes"
              hint="Optional"
              placeholder="Optional internal remarks..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />

            {confirmingNoFile && (
              <div className="flex items-start gap-2.5 rounded-2xl border border-[var(--status-pending-border)] bg-[var(--status-pending-bg)] p-3.5 text-xs">
                <AlertTriangle className="h-4 w-4 shrink-0 text-[var(--status-pending)] mt-0.5" />
                <div className="space-y-1">
                  <p className="font-semibold text-[var(--text-primary)]">
                    Confirm Final Approval Without Documents
                  </p>
                  <p className="text-[var(--text-secondary)] leading-relaxed">
                    You are granting final OD completion to{' '}
                    <strong className="text-[var(--text-primary)]">{requests.length} student{requests.length === 1 ? '' : 's'}</strong>{' '}
                    with no supporting files. This will be permanently recorded as{' '}
                    <strong className="text-[var(--text-primary)]">&ldquo;Approved Without Documents&rdquo;</strong>{' '}
                    in the audit log under your name ({user?.name}).
                  </p>
                </div>
              </div>
            )}
          </div>
        )}

        {error && (
          <p className="rounded-xl border border-[var(--status-rejected-border)] bg-[var(--status-rejected-bg)] px-3 py-2 text-xs text-[var(--status-rejected)]">
            {error}
          </p>
        )}

        {/* Footer */}
        <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2 pt-2 border-t border-[var(--border-hairline)]">
          <AnimatedButton
            variant="secondary"
            size="sm"
            onClick={resetAndClose}
            disabled={completeMutation.isPending}
          >
            Cancel
          </AnimatedButton>
          <AnimatedButton
            variant="primary"
            size="sm"
            onClick={() => void handleSubmit()}
            disabled={completeMutation.isPending}
          >
            {method === 'with_documents' ? (
              <>
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>
                  {completeMutation.isPending
                    ? 'Granting OD...'
                    : `Upload Proof & Grant OD (${requests.length})`}
                </span>
              </>
            ) : (
              <>
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>
                  {completeMutation.isPending
                    ? 'Granting OD...'
                    : confirmingNoFile
                      ? `Confirm & Grant Without Proof (${requests.length})`
                      : 'Review & Grant Without Proof'}
                </span>
              </>
            )}
          </AnimatedButton>
        </div>
      </div>
    </AnimatedModal>
  );
}

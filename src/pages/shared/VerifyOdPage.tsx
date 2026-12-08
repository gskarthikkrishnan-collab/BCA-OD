import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowUpRight,
  CheckCircle2,
  Download,
  FileText,
  QrCode,
  Search,
  ShieldX,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useOdRequestDetail } from '@/hooks/useOdRequests';
import { dataRepository } from '@/services/dataRepository';
import { extractApprovalRefFromQr } from '@/services/firebase/odService';
import { downloadAttachmentFile, formatDateRange, formatDateTime } from '@/lib/utils';
import { PageTransition } from '@/components/layout/PageTransition';
import { SurfaceGlowCard } from '@/components/ui/SurfaceGlowCard';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { AnimatedButton } from '@/components/ui/AnimatedButton';
import { LoadingSkeleton } from '@/components/ui/LoadingSkeleton';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { QrScannerPanel } from '@/components/od/QrScannerPanel';
import type { PublicVerificationResult } from '@/types/domain';

export function VerifyOdPage() {
  const { refCode } = useParams<{ refCode?: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const { user, isConfigured } = useAuth();

  const isStaffPortalScan = location.pathname === '/scan';
  const [queryRef, setQueryRef] = useState(refCode ?? '');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<PublicVerificationResult | null | undefined>(undefined);
  const { data: linkedRequest } = useOdRequestDetail(
    isStaffPortalScan && result?.requestId ? result.requestId : undefined,
  );

  const runVerify = async (rawCode: string) => {
    const parsed = extractApprovalRefFromQr(rawCode);
    if (!parsed) {
      setErrorMsg('Unable to read a valid OD reference code from that QR or input.');
      return;
    }
    setQueryRef(parsed);
    setErrorMsg(null);
    setLoading(true);
    try {
      const data = await dataRepository.verifyOdDocument(parsed, user);
      setResult(data);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to verify OD reference.');
      setResult(undefined);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (refCode && isConfigured) {
      setQueryRef(refCode);
      void runVerify(refCode);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refCode, isConfigured]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!queryRef.trim()) return;
    const parsed = extractApprovalRefFromQr(queryRef);
    if (!isStaffPortalScan) {
      navigate(`/verify/${encodeURIComponent(parsed)}`);
    }
    void runVerify(parsed);
  };

  const handleCameraDetected = (rawText: string) => {
    const parsed = extractApprovalRefFromQr(rawText);
    setQueryRef(parsed);
    if (!isStaffPortalScan) {
      navigate(`/verify/${encodeURIComponent(parsed)}`);
    }
    void runVerify(parsed);
  };

  return (
    <PageTransition
      className={
        isStaffPortalScan
          ? 'space-y-5 max-w-2xl mx-auto'
          : 'min-h-[100dvh] bg-[var(--bg-canvas)] px-4 py-4 sm:py-6'
      }
    >
      {!isStaffPortalScan && (
        <div className="mx-auto flex max-w-2xl items-center justify-between mb-6">
          <Link
            to="/login"
            className="inline-flex min-h-[36px] items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Portal Sign In</span>
          </Link>
          <ThemeToggle compact />
        </div>
      )}

      <div className={isStaffPortalScan ? 'space-y-5' : 'mx-auto max-w-xl space-y-5'}>
        <div className={isStaffPortalScan ? 'space-y-1' : 'text-center space-y-1.5'}>
          {!isStaffPortalScan && (
            <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-primary)]">
              <QrCode className="h-5 w-5" />
            </div>
          )}
          <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
            {isStaffPortalScan ? 'Scan & Verify OD Pass' : 'Digital OD Pass Verification'}
          </h1>
          <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
            {isStaffPortalScan
              ? 'Scan a student’s OD QR pass with your camera, upload a QR image, or enter the reference number.'
              : 'Scan a Digital OD QR code or look up an official approval reference number.'}
          </p>
        </div>

        {!isConfigured && (
          <SurfaceGlowCard tone="rejected" className="p-4 text-xs text-[var(--status-rejected)]">
            Firebase is not configured yet. Fill <code className="font-mono">.env</code> to verify against Cloud Firestore.
          </SurfaceGlowCard>
        )}

        <SurfaceGlowCard className="p-4 sm:p-5 space-y-4">
          <QrScannerPanel onDetected={handleCameraDetected} />

          <div className="relative flex items-center py-1">
            <div className="h-px flex-1 bg-[var(--border-hairline)]" />
            <span className="px-3 text-[11px] font-medium text-[var(--text-tertiary)]">
              or enter reference code
            </span>
            <div className="h-px flex-1 bg-[var(--border-hairline)]" />
          </div>

          <form onSubmit={handleSubmit} className="flex flex-col gap-2 sm:flex-row">
            <div className="relative flex-1 min-w-0">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-tertiary)]" />
              <input
                type="text"
                value={queryRef}
                onChange={(e) => setQueryRef(e.target.value)}
                placeholder="OD-2026-BCA-4821A"
                className="h-11 w-full rounded-full border border-[var(--border-hairline)] bg-[var(--bg-inset)] pl-10 pr-4 font-mono text-base sm:text-xs text-[var(--text-primary)] focus:border-[var(--border-strong)] focus:outline-none"
              />
            </div>
            <AnimatedButton type="submit" variant="primary" size="md" className="w-full sm:w-auto">
              Verify Code
            </AnimatedButton>
          </form>
        </SurfaceGlowCard>

        {errorMsg && (
          <SurfaceGlowCard tone="rejected" className="p-4 text-xs text-[var(--status-rejected)]">
            {errorMsg}
          </SurfaceGlowCard>
        )}

        {loading && (
          <SurfaceGlowCard className="p-6 space-y-3">
            <LoadingSkeleton className="h-6 w-40" />
            <LoadingSkeleton className="h-24 w-full rounded-2xl" />
          </SurfaceGlowCard>
        )}

        {!loading && result === null && (
          <SurfaceGlowCard tone="rejected" className="p-6 text-center space-y-2">
            <ShieldX className="mx-auto h-9 w-9 text-[var(--status-rejected)]" />
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              Invalid or Unrecognized Reference
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              No On-Duty approval matches <span className="font-mono">{queryRef}</span>.
            </p>
          </SurfaceGlowCard>
        )}

        {!loading && result && (
          <SurfaceGlowCard tone={result.valid ? 'approved' : 'rejected'} className="p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${
                    result.valid
                      ? 'bg-[var(--status-approved-bg)] text-[var(--status-approved)]'
                      : 'bg-[var(--status-rejected-bg)] text-[var(--status-rejected)]'
                  }`}
                >
                  {result.valid ? (
                    <CheckCircle2 className="h-5 w-5" />
                  ) : (
                    <ShieldX className="h-5 w-5" />
                  )}
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                    {result.valid ? 'Verified On-Duty Approval' : 'Not Valid / Not Approved'}
                  </h2>
                  <p className="truncate font-mono text-xs text-[var(--text-secondary)]">
                    {result.approvalRef}
                  </p>
                </div>
              </div>
              <StatusBadge status={result.status} />
            </div>

            <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-inset)] p-4 text-xs space-y-2.5">
              <div className="flex justify-between gap-4">
                <span className="shrink-0 text-[var(--text-secondary)]">Institution</span>
                <span className="min-w-0 break-words text-right font-medium text-[var(--text-primary)]">
                  {result.institutionName}
                </span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="shrink-0 text-[var(--text-secondary)]">Student</span>
                <span className="min-w-0 break-words text-right font-medium text-[var(--text-primary)]">
                  {result.studentFullName ?? result.studentMaskedName} ({result.registerNumber} · {result.departmentCode})
                </span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="shrink-0 text-[var(--text-secondary)]">
                  {result.odType === 'sports'
                    ? 'Sports Activity'
                    : result.odType === 'internal_department_work'
                      ? 'Internal Work'
                      : 'Event'}
                </span>
                <span className="min-w-0 break-words text-right font-medium text-[var(--text-primary)]">
                  {result.eventName}
                  {result.sportName ? ` (${result.sportName})` : ''}
                </span>
              </div>
              {result.representationLevel && (
                <div className="flex justify-between gap-4">
                  <span className="shrink-0 text-[var(--text-secondary)]">Representation</span>
                  <span className="min-w-0 break-words text-right font-medium text-[var(--text-primary)]">
                    {result.representationLevel}
                  </span>
                </div>
              )}
              <div className="flex justify-between gap-4">
                <span className="shrink-0 text-[var(--text-secondary)]">
                  {result.odType === 'sports'
                    ? 'Organizer / Club'
                    : result.odType === 'internal_department_work'
                      ? 'Assignment'
                      : 'Organizer'}
                </span>
                <span className="min-w-0 break-words text-right font-medium text-[var(--text-primary)]">
                  {result.organizer}
                </span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="shrink-0 text-[var(--text-secondary)]">Valid Dates</span>
                <span className="min-w-0 break-words text-right font-medium text-[var(--text-primary)]">
                  {formatDateRange(result.odStartDate, result.odEndDate)}
                </span>
              </div>
              {result.facultyApprovedBy && (
                <div className="flex justify-between gap-4">
                  <span className="shrink-0 text-[var(--text-secondary)]">Faculty Approved</span>
                  <span className="min-w-0 break-words text-right font-medium text-[var(--text-primary)]">
                    {result.facultyApprovedBy}
                  </span>
                </div>
              )}
              {result.hodApprovedBy && (
                <div className="flex justify-between gap-4">
                  <span className="shrink-0 text-[var(--text-secondary)]">HOD Sign-Off</span>
                  <span className="min-w-0 break-words text-right font-medium text-[var(--text-primary)]">
                    {result.hodApprovedBy}
                  </span>
                </div>
              )}
              {result.approvedAt && (
                <div className="flex justify-between gap-4">
                  <span className="shrink-0 text-[var(--text-secondary)]">Approved At</span>
                  <span className="min-w-0 break-words text-right font-medium text-[var(--text-primary)]">
                    {formatDateTime(result.approvedAt)}
                  </span>
                </div>
              )}
            </div>

            {isStaffPortalScan && linkedRequest?.completionAttachments && linkedRequest.completionAttachments.length > 0 && (
              <div className="space-y-2 border-t border-[var(--border-hairline)] pt-3">
                <p className="text-xs font-semibold text-[var(--text-primary)]">
                  Submitted Participation Certificates ({linkedRequest.completionAttachments.length})
                </p>
                <div className="space-y-1.5">
                  {linkedRequest.completionAttachments.map((att) => (
                    <div
                      key={att.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3 py-2 text-xs"
                    >
                      <span className="inline-flex items-center gap-1.5 min-w-0">
                        <FileText className="h-3.5 w-3.5 shrink-0 text-[var(--status-approved)]" />
                        <span className="truncate font-medium text-[var(--text-primary)]">
                          {att.name}
                        </span>
                      </span>
                      {att.downloadUrl && (
                        <button
                          type="button"
                          onClick={() => void downloadAttachmentFile(att)}
                          className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)] cursor-pointer"
                        >
                          <Download className="h-3 w-3" />
                          <span>Download</span>
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {isStaffPortalScan && result.requestId && (
              <div className="flex flex-col gap-2 pt-1 sm:flex-row sm:items-center">
                <AnimatedButton
                  variant="secondary"
                  size="sm"
                  className="w-full sm:w-auto h-10 sm:h-8"
                  onClick={() => navigate(`/requests/${result.requestId}`)}
                >
                  <span>Open Full Request Record</span>
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </AnimatedButton>
              </div>
            )}
          </SurfaceGlowCard>
        )}
      </div>
    </PageTransition>
  );
}

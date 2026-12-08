import { useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import { dataRepository } from '@/services/dataRepository';
import {
  getMissingCloudinaryEnvKeys,
  isCloudinaryConfigured,
} from '@/services/cloudinary/uploadService';
import { formatBytes } from '@/lib/utils';
import { SPRING_SNAPPY } from '@/lib/motion';
import { cn } from '@/lib/utils';
import type { AttachmentRecord } from '@/types/domain';

const DEFAULT_DOC_CATEGORIES: { id: AttachmentRecord['type']; label: string }[] = [
  { id: 'invitation', label: 'Invitation' },
  { id: 'registration', label: 'Registration' },
  { id: 'other', label: 'Other Proof' },
];

interface FileUploadProps {
  studentId: string;
  draftRequestId: string;
  attachments: AttachmentRecord[];
  onChange: (next: AttachmentRecord[]) => void;
  maxSizeMb?: number;
  categories?: { id: AttachmentRecord['type']; label: string }[];
}

export function FileUpload({
  studentId,
  draftRequestId,
  attachments,
  onChange,
  maxSizeMb = 5,
  categories = DEFAULT_DOC_CATEGORIES,
}: FileUploadProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [docType, setDocType] = useState<AttachmentRecord['type']>(
    categories[0]?.id ?? 'invitation',
  );
  const [isDragging, setIsDragging] = useState(false);
  const [uploadingName, setUploadingName] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const missingKeys = getMissingCloudinaryEnvKeys();

  const handleFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setError(null);

    const files = Array.from(fileList);
    const updated = [...attachments];

    for (const file of files) {
      try {
        setUploadingName(file.name);
        setProgress(5);
        const record = await dataRepository.uploadAttachment(
          file,
          studentId,
          draftRequestId,
          docType,
          (pct) => setProgress(pct),
          maxSizeMb,
        );
        updated.push(record);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Upload failed. Try again.');
      } finally {
        setUploadingName(null);
        setProgress(0);
      }
    }

    onChange(updated);
    if (inputRef.current) inputRef.current.value = '';
  };

  const onInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    void handleFiles(e.target.files);
  };

  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    void handleFiles(e.dataTransfer.files);
  };

  const removeAttachment = (id: string) => {
    onChange(attachments.filter((item) => item.id !== id));
  };

  return (
    <div className="space-y-3">
      {!isCloudinaryConfigured && (
        <div className="rounded-xl border border-[var(--status-pending-border)] bg-[var(--status-pending-bg)] p-3 text-xs text-[var(--status-pending)] space-y-1">
          <p className="font-semibold">Cloudinary Configuration Required</p>
          <p className="text-[11px] leading-relaxed text-[var(--text-secondary)]">
            Add <code className="font-mono text-[var(--text-primary)]">{missingKeys.join(', ')}</code> to <code className="font-mono text-[var(--text-primary)]">.env</code> to enable PDF &amp; image uploads.
          </p>
        </div>
      )}

      <div className="flex flex-col items-start gap-2 sm:flex-row sm:items-center sm:justify-between">
        <span className="text-xs font-medium text-[var(--text-secondary)]">Document Category</span>
        <div className="inline-flex max-w-full overflow-x-auto no-scrollbar rounded-full border border-[var(--border-hairline)] bg-[var(--bg-inset)] p-0.5">
          {categories.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setDocType(opt.id)}
              className={cn(
                'shrink-0 whitespace-nowrap rounded-full px-3 py-1.5 sm:py-1 text-xs font-medium transition-colors cursor-pointer',
                docType === opt.id
                  ? 'bg-[var(--bg-card)] text-[var(--text-primary)] shadow-xs'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
              )}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={onDrop}
        onClick={() => inputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        className={cn(
          'group relative flex flex-col items-center justify-center rounded-2xl border border-dashed px-4 py-5 sm:px-5 sm:py-7 text-center transition-colors cursor-pointer',
          isDragging
            ? 'border-[var(--text-primary)] bg-[var(--bg-elevated)]'
            : 'border-[var(--border-hairline)] bg-[var(--bg-inset)]/70 hover:border-[var(--border-strong)] hover:bg-[var(--bg-inset)]',
        )}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
          multiple
          className="hidden"
          onChange={onInputChange}
        />
        <div className="mb-2.5 flex h-10 w-10 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-primary)] shadow-xs transition-transform group-hover:scale-105">
          <UploadCloud className="h-4 w-4" />
        </div>
        <p className="text-sm font-medium text-[var(--text-primary)]">
          Drop invitation or registration proof
        </p>
        <p className="mt-1 text-xs text-[var(--text-secondary)]">
          PDF, JPG, or PNG · Stored on Cloudinary · Up to {maxSizeMb} MB
        </p>
      </div>

      {uploadingName && (
        <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-card)] p-3 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="truncate font-medium text-[var(--text-primary)]">
              Uploading {uploadingName}
            </span>
            <span className="tabular-nums text-[var(--text-secondary)]">{progress}%</span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-elevated)]">
            <motion.div
              className="h-full rounded-full bg-[var(--accent-primary)]"
              initial={{ width: 0 }}
              animate={{ width: `${progress}%` }}
              transition={{ duration: 0.2 }}
            />
          </div>
        </div>
      )}

      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-[var(--status-rejected-border)] bg-[var(--status-rejected-bg)] p-3 text-xs text-[var(--status-rejected)]">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      <AnimatePresence initial={false}>
        {attachments.length > 0 && (
          <div className="space-y-2">
            {attachments.map((att) => {
              const isImage = att.mimeType.startsWith('image/');
              const thumbUrl = att.previewDataUrl || (isImage ? att.downloadUrl : undefined);
              return (
                <motion.div
                  key={att.id}
                  layout
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.96 }}
                  transition={SPRING_SNAPPY}
                  className="flex items-center gap-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-card)] p-2.5"
                >
                  {thumbUrl ? (
                    <img
                      src={thumbUrl}
                      alt={att.name}
                      className="h-10 w-10 shrink-0 rounded-lg object-cover border border-[var(--border-hairline)]"
                    />
                  ) : (
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[var(--bg-elevated)] text-[var(--text-secondary)]">
                      {isImage ? <ImageIcon className="h-4 w-4" /> : <FileText className="h-4 w-4" />}
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-medium text-[var(--text-primary)]">
                      {att.name}
                    </p>
                    <p className="text-[11px] text-[var(--text-secondary)] capitalize">
                      {att.type} · {formatBytes(att.sizeBytes)}
                    </p>
                  </div>
                  {att.downloadUrl && (
                    <a
                      href={att.downloadUrl}
                      target="_blank"
                      rel="noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      aria-label={`Open ${att.name}`}
                      className="inline-flex h-8 items-center gap-1 rounded-full border border-[var(--border-hairline)] px-2.5 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    >
                      <ExternalLink className="h-3 w-3" />
                      <span className="hidden sm:inline">View</span>
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => removeAttachment(att.id)}
                    aria-label={`Remove ${att.name}`}
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[var(--text-secondary)] transition-colors hover:bg-[var(--status-rejected-bg)] hover:text-[var(--status-rejected)] cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </motion.div>
              );
            })}
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

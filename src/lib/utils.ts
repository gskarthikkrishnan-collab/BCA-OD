import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatDateShort(isoOrDate?: string): string {
  if (!isoOrDate) return '—';
  const date = new Date(isoOrDate);
  if (Number.isNaN(date.getTime())) return isoOrDate;
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(date);
}

export function formatDateTime(iso?: string): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
}

export function formatDateRange(start: string, end: string): string {
  if (!start) return '—';
  if (!end || start === end) return formatDateShort(start);
  const s = new Date(start);
  const e = new Date(end);
  if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime())) {
    return `${start} – ${end}`;
  }
  if (s.getFullYear() === e.getFullYear() && s.getMonth() === e.getMonth()) {
    const month = new Intl.DateTimeFormat('en-US', { month: 'short' }).format(s);
    return `${month} ${s.getDate()}–${e.getDate()}, ${s.getFullYear()}`;
  }
  return `${formatDateShort(start)} – ${formatDateShort(end)}`;
}

export function formatRelativeTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const diffMs = Date.now() - date.getTime();
  const minutes = Math.round(diffMs / 60000);
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days}d ago`;
  return formatDateShort(iso);
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

export function maskStudentName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/);
  if (parts.length === 0 || !parts[0]) return 'Student';
  if (parts.length === 1) return `${parts[0][0]}.`;
  const firstInitial = parts[0][0] ?? '';
  const last = parts[parts.length - 1] ?? '';
  return `${firstInitial}. ${last}`;
}

export function generateApprovalReference(departmentCode: string, year = new Date().getFullYear()): string {
  const randomPart = Math.random().toString(36).substring(2, 6).toUpperCase();
  const numPart = Math.floor(1000 + Math.random() * 9000);
  return `OD-${year}-${departmentCode.toUpperCase()}-${numPart}${randomPart}`;
}

export function durationLabel(durationType: string): string {
  switch (durationType) {
    case 'full_day':
      return 'Full Day';
    case 'half_day_morning':
      return 'Half Day (Morning)';
    case 'half_day_afternoon':
      return 'Half Day (Afternoon)';
    case 'multi_day':
      return 'Multi-Day';
    default:
      return durationType;
  }
}

export function calculateOdDays(start: string, end: string, durationType: string): number {
  if (durationType === 'half_day_morning' || durationType === 'half_day_afternoon') {
    return 0.5;
  }
  const s = new Date(start);
  const e = new Date(end || start);
  if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime())) return 1;
  const diff = Math.round((e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24));
  return Math.max(1, diff + 1);
}

/**
 * Recursively omits `undefined` keys/items so Firestore `set()`, `update()`, and
 * `Transaction.set()` never throw on unsupported `undefined` field values.
 */
export function sanitizeFirestoreData<T>(value: T): T {
  if (Array.isArray(value)) {
    return value
      .filter((item) => item !== undefined)
      .map((item) => sanitizeFirestoreData(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object' && !(value instanceof Date)) {
    const cleaned: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        cleaned[k] = sanitizeFirestoreData(v);
      }
    }
    return cleaned as T;
  }
  return value;
}

/**
 * Downloads an uploaded Cloudinary PDF or image attachment directly to the user's device,
 * preserving filename when CORS fetch succeeds and falling back cleanly to Cloudinary's attachment flag.
 */
export async function downloadAttachmentFile(att: {
  name: string;
  downloadUrl?: string;
}): Promise<void> {
  if (!att.downloadUrl) {
    throw new Error('Download link is unavailable for this attachment.');
  }
  const url = att.downloadUrl;
  try {
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Download failed with status ${response.status}`);
    }
    const blob = await response.blob();
    const blobUrl = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = blobUrl;
    anchor.download = att.name || 'certificate';
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    setTimeout(() => URL.revokeObjectURL(blobUrl), 1500);
  } catch {
    const fallbackUrl =
      url.includes('res.cloudinary.com') &&
      url.includes('/upload/') &&
      !url.includes('/fl_attachment')
        ? url.replace('/upload/', '/upload/fl_attachment/')
        : url;
    const anchor = document.createElement('a');
    anchor.href = fallbackUrl;
    anchor.download = att.name || 'certificate';
    anchor.target = '_blank';
    anchor.rel = 'noreferrer';
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
  }
}

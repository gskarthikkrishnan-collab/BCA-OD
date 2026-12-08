import { validateUploadFile } from '@/lib/validation';
import type { AttachmentRecord } from '@/types/domain';

const cloudName = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME?.trim() ?? '';
const uploadPreset = import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET?.trim() ?? '';
const baseFolder = import.meta.env.VITE_CLOUDINARY_FOLDER?.trim() || 'digital-od';

const isNonPlaceholder = (val: string) =>
  val.length > 0 && !val.toLowerCase().includes('your_') && !val.includes('REPLACE_ME');

export function getMissingCloudinaryEnvKeys(): string[] {
  const missing: string[] = [];
  if (!isNonPlaceholder(cloudName)) missing.push('VITE_CLOUDINARY_CLOUD_NAME');
  if (!isNonPlaceholder(uploadPreset)) missing.push('VITE_CLOUDINARY_UPLOAD_PRESET');
  return missing;
}

export const isCloudinaryConfigured = getMissingCloudinaryEnvKeys().length === 0;

interface CloudinaryUploadResponse {
  asset_id?: string;
  public_id: string;
  secure_url: string;
  resource_type?: string;
  format?: string;
  bytes?: number;
  original_filename?: string;
  error?: { message?: string };
}

export interface CloudinaryEnvOverride {
  cloudName?: string;
  uploadPreset?: string;
  folder?: string;
}

export async function uploadDocumentToCloudinary(
  file: File,
  studentId: string,
  draftRequestId: string,
  docType: AttachmentRecord['type'],
  onProgress?: (percent: number) => void,
  maxSizeMb = 5,
  override?: CloudinaryEnvOverride,
): Promise<AttachmentRecord> {
  const validationError = validateUploadFile(file, maxSizeMb);
  if (validationError) {
    throw new Error(validationError);
  }

  const activeCloud = (override?.cloudName ?? cloudName).trim();
  const activePreset = (override?.uploadPreset ?? uploadPreset).trim();
  const activeFolder = (override?.folder ?? baseFolder).trim();

  if (!isNonPlaceholder(activeCloud) || !isNonPlaceholder(activePreset)) {
    throw new Error(
      'Cloudinary is not configured yet. Set VITE_CLOUDINARY_CLOUD_NAME and VITE_CLOUDINARY_UPLOAD_PRESET in .env.',
    );
  }

  // Cloudinary /auto/upload accepts both images (JPG/PNG) and raw/PDF documents cleanly
  const endpoint = `https://api.cloudinary.com/v1_1/${encodeURIComponent(activeCloud)}/auto/upload`;
  const folderPath = `${activeFolder}/${studentId}/${draftRequestId}`;

  const formData = new FormData();
  formData.append('file', file);
  formData.append('upload_preset', activePreset);
  formData.append('folder', folderPath);
  formData.append('tags', `digital-od,${docType}`);
  formData.append('context', `doc_type=${docType}|student_id=${studentId}`);

  const response = await new Promise<CloudinaryUploadResponse>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', endpoint);

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) {
        const pct = Math.min(99, Math.round((event.loaded / event.total) * 100));
        onProgress?.(pct);
      }
    };

    xhr.onload = () => {
      try {
        const parsed = JSON.parse(xhr.responseText || '{}') as CloudinaryUploadResponse;
        if (xhr.status >= 200 && xhr.status < 300 && parsed.secure_url) {
          onProgress?.(100);
          resolve(parsed);
        } else {
          reject(
            new Error(
              parsed.error?.message || `Cloudinary upload failed with status ${xhr.status}.`,
            ),
          );
        }
      } catch {
        reject(new Error(`Invalid response from Cloudinary (HTTP ${xhr.status}).`));
      }
    };

    xhr.onerror = () => {
      reject(new Error('Network error while uploading supporting proof to Cloudinary.'));
    };

    xhr.send(formData);
  });

  return {
    id: `att_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name: file.name,
    type: docType,
    mimeType: file.type,
    sizeBytes: response.bytes ?? file.size,
    storagePath: response.public_id,
    downloadUrl: response.secure_url,
    ...(file.type.startsWith('image/') ? { previewDataUrl: response.secure_url } : {}),
    uploadedAt: new Date().toISOString(),
  };
}

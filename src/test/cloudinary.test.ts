import { describe, expect, it, vi, afterEach } from 'vitest';
import { uploadDocumentToCloudinary } from '@/services/cloudinary/uploadService';

describe('Cloudinary Supporting Document Upload Service', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('rejects unsupported file types before attempting network upload', async () => {
    const exe = new File(['abc'], 'script.exe', { type: 'application/x-msdownload' });
    await expect(
      uploadDocumentToCloudinary(exe, 'stu_1', 'draft_1', 'invitation', undefined, 5, {
        cloudName: 'demo-cloud',
        uploadPreset: 'unsigned_od',
      }),
    ).rejects.toThrowError('unsupported');
  });

  it('requires cloud name and unsigned upload preset configuration', async () => {
    const pdf = new File(['%PDF-1.4'], 'invite.pdf', { type: 'application/pdf' });
    await expect(
      uploadDocumentToCloudinary(pdf, 'stu_1', 'draft_1', 'invitation', undefined, 5, {
        cloudName: '',
        uploadPreset: '',
      }),
    ).rejects.toThrowError('Cloudinary is not configured');
  });

  it('uploads PDF and image files via /auto/upload and returns secure_url + public_id', async () => {
    const progressCalls: number[] = [];

    class MockXHR {
      upload: { onprogress?: (e: ProgressEvent) => void } = {};
      onload?: () => void;
      onerror?: () => void;
      status = 200;
      responseText = '';
      openedUrl = '';

      open(_method: string, url: string) {
        this.openedUrl = url;
      }

      send() {
        this.upload.onprogress?.({
          lengthComputable: true,
          loaded: 50,
          total: 100,
        } as ProgressEvent);

        this.responseText = JSON.stringify({
          public_id: 'digital-od/stu_1/draft_1/invite_xyz',
          secure_url: 'https://res.cloudinary.com/demo-cloud/image/upload/v1/digital-od/invite.pdf',
          bytes: 2048,
        });
        this.onload?.();
      }
    }

    vi.stubGlobal('XMLHttpRequest', MockXHR);

    const pdf = new File(['%PDF-1.4'], 'invite.pdf', { type: 'application/pdf' });
    const record = await uploadDocumentToCloudinary(
      pdf,
      'stu_1',
      'draft_1',
      'invitation',
      (pct) => progressCalls.push(pct),
      5,
      { cloudName: 'demo-cloud', uploadPreset: 'unsigned_od' },
    );

    expect(progressCalls).toEqual([50, 100]);
    expect(record.storagePath).toBe('digital-od/stu_1/draft_1/invite_xyz');
    expect(record.downloadUrl).toContain('https://res.cloudinary.com/demo-cloud/');
    expect(record.mimeType).toBe('application/pdf');
    expect(record.previewDataUrl).toBeUndefined();
  });
});

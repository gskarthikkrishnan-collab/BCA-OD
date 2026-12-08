import { describe, expect, it } from 'vitest';
import { buildClientPreviewOdPdf } from '@/lib/pdfDocument';
import { TEST_REQUESTS } from './fixtures';

describe('Digital OD PDF Generation', () => {
  it('refuses to generate an official OD PDF before final approval', async () => {
    await expect(buildClientPreviewOdPdf(TEST_REQUESTS.pendingFaculty)).rejects.toThrowError(
      'only be generated after final HOD approval',
    );
  });

  it('generates valid PDF bytes with embedded QR verification when approved', async () => {
    const bytes = await buildClientPreviewOdPdf(
      TEST_REQUESTS.approved,
      'Alpha Group of Institutions',
      'https://digital-od.app',
    );
    const header = new TextDecoder().decode(bytes.slice(0, 5));
    expect(header).toBe('%PDF-');
    expect(bytes.byteLength).toBeGreaterThan(2000);
  });

  it('generates valid PDF bytes for approved Internal Department Work OD with zero attachments', async () => {
    const bytes = await buildClientPreviewOdPdf(
      TEST_REQUESTS.internalApproved,
      'Alpha Group of Institutions',
      'https://digital-od.app',
    );
    const header = new TextDecoder().decode(bytes.slice(0, 5));
    expect(header).toBe('%PDF-');
    expect(bytes.byteLength).toBeGreaterThan(2000);
  });

  it('generates valid PDF bytes with QR for approved Sports OD', async () => {
    const bytes = await buildClientPreviewOdPdf(
      TEST_REQUESTS.sportsOutsideApproved,
      'Alpha Group of Institutions',
      'https://digital-od.app',
    );
    const header = new TextDecoder().decode(bytes.slice(0, 5));
    expect(header).toBe('%PDF-');
    expect(bytes.byteLength).toBeGreaterThan(2000);
  });
});

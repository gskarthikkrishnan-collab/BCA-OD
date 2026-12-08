import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import QRCode from 'qrcode';
import { formatDateRange, formatDateTime, durationLabel } from '@/lib/utils';
import { sportsLocationLabel } from '@/lib/sportsOptions';
import type { OdRequest } from '@/types/domain';

export async function buildClientPreviewOdPdf(
  request: OdRequest,
  institutionName = 'Alpha Group of Institutions',
  originUrl = typeof window !== 'undefined' ? window.location.origin : 'https://digital-od.app',
): Promise<Uint8Array> {
  if (request.status !== 'approved' || !request.approvalRef) {
    throw new Error('Official OD document can only be generated after final HOD approval.');
  }

  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([595.28, 841.89]); // A4 portrait
  const { width, height } = page.getSize();

  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontMono = await pdfDoc.embedFont(StandardFonts.Courier);

  const ink = rgb(0.09, 0.09, 0.09);
  const muted = rgb(0.45, 0.45, 0.45);
  const hairline = rgb(0.88, 0.88, 0.88);
  const green = rgb(0.09, 0.55, 0.27);
  const cardBg = rgb(0.97, 0.975, 0.98);

  // Header band
  page.drawRectangle({ x: 40, y: height - 115, width: width - 80, height: 75, color: cardBg, borderColor: hairline, borderWidth: 1 });
  page.drawText(institutionName.toUpperCase(), { x: 56, y: height - 66, size: 13, font: fontBold, color: ink });
  page.drawText('OFFICE OF ACADEMIC AFFAIRS · OFFICIAL ON-DUTY AUTHORIZATION', {
    x: 56,
    y: height - 84,
    size: 8.5,
    font: fontRegular,
    color: muted,
  });
  page.drawText(`REF: ${request.approvalRef}`, {
    x: 56,
    y: height - 102,
    size: 9.5,
    font: fontMono,
    color: green,
  });

  // Status badge
  page.drawRectangle({ x: width - 148, y: height - 92, width: 92, height: 24, color: rgb(0.9, 0.98, 0.92), borderColor: green, borderWidth: 0.8 });
  page.drawText('APPROVED', { x: width - 129, y: height - 84, size: 9, font: fontBold, color: green });

  // Student block
  let y = height - 148;
  page.drawText('STUDENT PARTICULARS', { x: 40, y, size: 9, font: fontBold, color: muted });
  y -= 10;
  page.drawLine({ start: { x: 40, y }, end: { x: width - 40, y }, thickness: 0.75, color: hairline });

  const studentRows: [string, string][] = [
    ['Student Name', request.studentSnapshot.name],
    ['Register Number', request.studentSnapshot.registerNumber],
    ['Department', `${request.studentSnapshot.departmentName} (${request.studentSnapshot.departmentCode})`],
    ['Year & Section', `Year ${request.studentSnapshot.year} · Section ${request.studentSnapshot.section}`],
    ['Class Advisor', request.facultyApproverName ?? request.studentSnapshot.classAdvisorName ?? 'Assigned Advisor'],
  ];

  y -= 20;
  for (const [label, value] of studentRows) {
    page.drawText(label, { x: 40, y, size: 9.5, font: fontRegular, color: muted });
    page.drawText(value, { x: 195, y, size: 9.5, font: fontBold, color: ink });
    y -= 20;
  }

  const isInternal = request.odType === 'internal_department_work';
  const isSports = request.odType === 'sports';

  // Event / Internal Work / Sports & OD Details
  y -= 10;
  page.drawText(
    isSports
      ? 'SPORTS OD & PARTICIPATION DETAILS'
      : isInternal
        ? 'INTERNAL DEPARTMENT WORK & OD DETAILS'
        : 'EVENT & ON-DUTY AUTHORIZATION DETAILS',
    { x: 40, y, size: 9, font: fontBold, color: muted },
  );
  y -= 10;
  page.drawLine({ start: { x: 40, y }, end: { x: width - 40, y }, thickness: 0.75, color: hairline });

  const eventRows: [string, string][] = isSports
    ? [
        ['OD Type', 'Sports OD'],
        ['Sport & Activity', `${request.sportName ?? 'Sports'} · ${request.sportsActivityType ?? request.eventCategory}`],
        ['Activity / Meet', request.activityName ?? request.eventName],
        [
          'Participation & Level',
          `${request.participationType === 'team' ? `Team (${request.teamName ?? 'College Team'})` : 'Individual'} · ${request.representationLevel ?? 'College'}`,
        ],
        ['Venue & Category', `${request.venue} · ${sportsLocationLabel(request.sportsLocationType)}`],
        ['Sports Authority', request.sportsCoordinatorName ?? 'Authorized PED / Coordinator'],
        ['Approved OD Period', `${formatDateRange(request.odStartDate, request.odEndDate)} · ${durationLabel(request.durationType)}`],
        [
          'Completion Policy',
          request.completionVerificationRequired
            ? 'Post-activity verification required'
            : 'No completion proof required',
        ],
      ]
    : isInternal
      ? [
          ['OD Type', 'Internal Department Work OD'],
          ['Work Title', request.workTitle ?? request.eventName],
          ['Work Category', request.internalWorkType ?? request.eventCategory],
          ['Assigned Faculty', request.assignedFacultyName ?? request.facultyApproverName ?? 'Department Faculty'],
          ['Work Location', request.workLocation ?? request.venue],
          ['Schedule', `${formatDateRange(request.odStartDate, request.odEndDate)} (${request.startTime} – ${request.endTime})`],
          ['Approved OD Period', `${formatDateRange(request.odStartDate, request.odEndDate)} · ${durationLabel(request.durationType)}`],
          ['Proof Requirement', 'Proof not required (Internal Work)'],
        ]
      : [
          ['Event Title', request.eventName],
          ['Category', request.eventCategory],
          ['Organizer', request.organizer],
          ['Venue', request.venue],
          ['Event Schedule', `${formatDateRange(request.eventStartDate, request.eventEndDate)} (${request.startTime} – ${request.endTime})`],
          ['Approved OD Period', `${formatDateRange(request.odStartDate, request.odEndDate)} · ${durationLabel(request.durationType)}`],
        ];

  y -= 20;
  for (const [label, value] of eventRows) {
    page.drawText(label, { x: 40, y, size: 9.5, font: fontRegular, color: muted });
    page.drawText(value.slice(0, 68), { x: 195, y, size: 9.5, font: fontBold, color: ink });
    y -= 20;
  }

  // Approval sign-off chain (single approval: Faculty/Staff or HOD)
  y -= 14;
  page.drawText('DIGITAL SIGN-OFF RECORD', { x: 40, y, size: 9, font: fontBold, color: muted });
  y -= 10;
  page.drawLine({ start: { x: 40, y }, end: { x: width - 40, y }, thickness: 0.75, color: hairline });

  if (request.facultyApproverName) {
    y -= 22;
    page.drawText('Faculty / Staff Approval:', { x: 40, y, size: 9.5, font: fontRegular, color: muted });
    page.drawText(
      `${request.facultyApproverName} · ${formatDateTime(request.facultyReviewedAt)}`,
      { x: 195, y, size: 9.5, font: fontBold, color: ink },
    );
  }
  if (request.hodApproverName) {
    y -= 20;
    page.drawText('Head of Department Sign-Off:', { x: 40, y, size: 9.5, font: fontRegular, color: muted });
    page.drawText(
      `${request.hodApproverName} · ${formatDateTime(request.hodReviewedAt)}`,
      { x: 195, y, size: 9.5, font: fontBold, color: ink },
    );
  }
  if (!request.facultyApproverName && !request.hodApproverName) {
    y -= 22;
    page.drawText('Authorized Sign-Off:', { x: 40, y, size: 9.5, font: fontRegular, color: muted });
    page.drawText(
      `BCA Authority · ${formatDateTime(request.approvedAt)}`,
      { x: 195, y, size: 9.5, font: fontBold, color: ink },
    );
  }

  // QR Verification Box
  const verifyUrl = `${originUrl}/verify/${encodeURIComponent(request.approvalRef)}`;
  const qrDataUrl = await QRCode.toDataURL(verifyUrl, {
    margin: 1,
    width: 180,
    color: { dark: '#171717', light: '#FFFFFF' },
  });
  const qrBytes = await fetch(qrDataUrl).then((r) => r.arrayBuffer());
  const qrImage = await pdfDoc.embedPng(qrBytes);

  const boxY = 100;
  page.drawRectangle({ x: 40, y: boxY, width: width - 80, height: 112, color: cardBg, borderColor: hairline, borderWidth: 1 });
  page.drawImage(qrImage, { x: 54, y: boxY + 12, width: 88, height: 88 });
  page.drawText('QR AUTHENTICATION & VERIFICATION', { x: 160, y: boxY + 80, size: 9.5, font: fontBold, color: ink });
  page.drawText('Scan this QR code or visit the verification portal to confirm authenticity.', {
    x: 160,
    y: boxY + 62,
    size: 8.5,
    font: fontRegular,
    color: muted,
  });
  page.drawText(verifyUrl.slice(0, 70), { x: 160, y: boxY + 44, size: 8, font: fontMono, color: ink });
  page.drawText(`Generated: ${formatDateTime(new Date().toISOString())}`, {
    x: 160,
    y: boxY + 24,
    size: 8,
    font: fontRegular,
    color: muted,
  });

  page.drawText('This digital On-Duty document is cryptographically linked to the Digital OD approval ledger.', {
    x: 40,
    y: 52,
    size: 8,
    font: fontRegular,
    color: muted,
  });

  return pdfDoc.save();
}

export function triggerPdfDownload(bytes: Uint8Array, filename: string): void {
  const blob = new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import QRCode from 'qrcode';
import type { OdRequestRecord } from './types';

export async function generateOfficialOdPdfBytes(
  request: OdRequestRecord,
  institutionName: string,
  verifyBaseUrl: string,
): Promise<Uint8Array> {
  if (request.status !== 'approved' || !request.approvalRef) {
    throw new Error('Cannot generate official PDF before HOD approval.');
  }

  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([595.28, 841.89]);
  const { width, height } = page.getSize();

  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontMono = await pdfDoc.embedFont(StandardFonts.Courier);

  const ink = rgb(0.09, 0.09, 0.09);
  const muted = rgb(0.45, 0.45, 0.45);
  const hairline = rgb(0.88, 0.88, 0.88);
  const green = rgb(0.09, 0.55, 0.27);
  const cardBg = rgb(0.97, 0.975, 0.98);

  page.drawRectangle({
    x: 40,
    y: height - 115,
    width: width - 80,
    height: 75,
    color: cardBg,
    borderColor: hairline,
    borderWidth: 1,
  });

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

  page.drawRectangle({
    x: width - 148,
    y: height - 92,
    width: 92,
    height: 24,
    color: rgb(0.9, 0.98, 0.92),
    borderColor: green,
    borderWidth: 0.8,
  });
  page.drawText('APPROVED', { x: width - 129, y: height - 84, size: 9, font: fontBold, color: green });

  let y = height - 148;
  page.drawText('STUDENT PARTICULARS', { x: 40, y, size: 9, font: fontBold, color: muted });
  y -= 10;
  page.drawLine({ start: { x: 40, y }, end: { x: width - 40, y }, thickness: 0.75, color: hairline });

  const studentRows: [string, string][] = [
    ['Student Name', request.studentSnapshot.name],
    ['Register Number', request.studentSnapshot.registerNumber],
    ['Department', `${request.studentSnapshot.departmentName} (${request.studentSnapshot.departmentCode})`],
    ['Year & Section', `Year ${request.studentSnapshot.year} · Section ${request.studentSnapshot.section}`],
  ];

  y -= 20;
  for (const [label, value] of studentRows) {
    page.drawText(label, { x: 40, y, size: 9.5, font: fontRegular, color: muted });
    page.drawText(value, { x: 195, y, size: 9.5, font: fontBold, color: ink });
    y -= 20;
  }

  const isInternal = request.odType === 'internal_department_work';
  const isSports = request.odType === 'sports';

  y -= 10;
  page.drawText(
    isSports
      ? 'SPORTS OD & PARTICIPATION DETAILS'
      : isInternal
        ? 'INTERNAL DEPARTMENT WORK & OD DETAILS'
        : 'EVENT & OD DETAILS',
    {
      x: 40,
      y,
      size: 9,
      font: fontBold,
      color: muted,
    },
  );
  y -= 10;
  page.drawLine({ start: { x: 40, y }, end: { x: width - 40, y }, thickness: 0.75, color: hairline });

  const eventRows: [string, string][] = isSports
    ? [
        ['Sport & Activity', `${request.sportName ?? 'Sports'} · ${request.sportsActivityType ?? request.eventCategory}`],
        ['Activity / Meet', request.activityName ?? request.eventName],
        ['Participation', `${request.participationType === 'team' ? `Team (${request.teamName ?? 'College'})` : 'Individual'} · ${request.representationLevel ?? 'College'}`],
        ['Venue', request.venue],
        ['Approved OD Period', `${request.odStartDate} to ${request.odEndDate} (${request.durationType})`],
        ['Sports Coordinator', request.sportsCoordinatorName ?? 'Authorized PED / Coordinator'],
        ['Approval Sign-Off', `${request.hodApproverName ?? request.facultyApproverName ?? 'BCA Authority'}`],
      ]
    : isInternal
    ? [
        ['Work Title', request.workTitle ?? request.eventName],
        ['Work Category', request.internalWorkType ?? request.eventCategory],
        ['Assigned Faculty', request.assignedFacultyName ?? 'Department Faculty'],
        ['Work Location', request.workLocation ?? request.venue],
        ['Approved OD Period', `${request.odStartDate} to ${request.odEndDate} (${request.durationType})`],
        ['Proof Requirement', 'Proof not required (Internal Work)'],
        ['Approval Sign-Off', `${request.hodApproverName ?? request.facultyApproverName ?? 'BCA Authority'}`],
      ]
    : [
        ['Event Title', request.eventName],
        ['Organizer', request.organizer],
        ['Venue', request.venue],
        ['Approved OD Period', `${request.odStartDate} to ${request.odEndDate} (${request.durationType})`],
        ['Faculty Approval', `${request.facultyApproverName ?? 'Verified'} · ${request.facultyReviewedAt ?? ''}`],
        ['HOD Sign-Off', `${request.hodApproverName ?? 'Verified'} · ${request.hodReviewedAt ?? ''}`],
      ];

  y -= 20;
  for (const [label, value] of eventRows) {
    page.drawText(label, { x: 40, y, size: 9.5, font: fontRegular, color: muted });
    page.drawText(value.slice(0, 68), { x: 195, y, size: 9.5, font: fontBold, color: ink });
    y -= 20;
  }

  const verifyUrl = `${verifyBaseUrl.replace(/\/$/, '')}/verify/${encodeURIComponent(request.approvalRef)}`;
  const qrBuffer = await QRCode.toBuffer(verifyUrl, { type: 'png', margin: 1, width: 180 });
  const qrImage = await pdfDoc.embedPng(qrBuffer);

  const boxY = 100;
  page.drawRectangle({
    x: 40,
    y: boxY,
    width: width - 80,
    height: 112,
    color: cardBg,
    borderColor: hairline,
    borderWidth: 1,
  });
  page.drawImage(qrImage, { x: 54, y: boxY + 12, width: 88, height: 88 });
  page.drawText('QR AUTHENTICATION & VERIFICATION', { x: 160, y: boxY + 80, size: 9.5, font: fontBold, color: ink });
  page.drawText('Scan to verify official On-Duty approval status.', {
    x: 160,
    y: boxY + 62,
    size: 8.5,
    font: fontRegular,
    color: muted,
  });
  page.drawText(verifyUrl.slice(0, 70), { x: 160, y: boxY + 44, size: 8, font: fontMono, color: ink });
  page.drawText(`Issued: ${new Date().toISOString()}`, {
    x: 160,
    y: boxY + 24,
    size: 8,
    font: fontRegular,
    color: muted,
  });

  return pdfDoc.save();
}

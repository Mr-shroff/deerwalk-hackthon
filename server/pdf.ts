import PDFDocument from 'pdfkit';
import type {
  CitizenProfile,
  DistrictOffice,
  EligibilitySummary,
  SchemeMatchResult,
  WelfareScheme,
} from '../src/shared/types.js';

function asciiSafe(text: string): string {
  // Strip parenthetical Devanagari or non-Latin characters so standard PDF fonts never render tofu boxes
  return text
    .replace(/\([^)]*[\u0900-\u097F][^)]*\)/g, '')
    .replace(/[\u0900-\u097F]+/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function generateSchemeApplicationPdf(params: {
  profile: CitizenProfile;
  match: SchemeMatchResult;
  office: DistrictOffice | null;
}): Promise<Buffer> {
  const { profile, match, office } = params;
  const { scheme } = match;

  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({
        size: 'A4',
        margin: 42,
        info: {
          Title: `${scheme.form_name} - ${asciiSafe(profile.name)}`,
          Author: 'Haq Welfare Assistant (Nepal)',
        },
      });

      const chunks: Buffer[] = [];
      doc.on('data', (chunk: Buffer) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      // Header Banner
      doc.rect(42, 42, 511, 56).fill('#991B1B');
      doc
        .fillColor('#FFFFFF')
        .font('Helvetica-Bold')
        .fontSize(15)
        .text('HAQ — PRE-FILLED APPLICATION WORKSHEET', 56, 54, { width: 480 });
      doc
        .font('Helvetica')
        .fontSize(10)
        .text(`${scheme.form_name}  |  ${scheme.name.en}`, 56, 75, { width: 480 });

      // Metadata bar
      let y = 112;
      doc
        .fillColor('#52525B')
        .fontSize(9)
        .text(
          `Profile Reference: ${profile.id}    |    Generated: ${new Date().toISOString().slice(0, 10)}    |    Helpline: ${scheme.helpline}`,
          42,
          y
        );

      // Applicant Details Box
      y += 18;
      doc.rect(42, y, 511, 134).lineWidth(1).strokeColor('#D4D4D8').stroke();
      doc
        .fillColor('#18181B')
        .font('Helvetica-Bold')
        .fontSize(11)
        .text('1. APPLICANT INFORMATION (PRE-FILLED)', 54, y + 10);

      const leftCol = 54;
      const rightCol = 310;
      const rowStart = y + 32;
      const rowGap = 22;

      const fields: [string, string, number, number][] = [
        ['Full Name:', asciiSafe(profile.name) || 'Applicant', leftCol, rowStart],
        ['District:', profile.district, rightCol, rowStart],
        ['Age:', `${profile.age} years`, leftCol, rowStart + rowGap],
        ['Gender:', profile.gender.toUpperCase(), rightCol, rowStart + rowGap],
        ['Marital Status:', profile.marital_status.toUpperCase(), leftCol, rowStart + rowGap * 2],
        ['Occupation:', profile.occupation.replace('_', ' ').toUpperCase(), rightCol, rowStart + rowGap * 2],
        [
          'Monthly Income:',
          `NPR ${profile.monthly_income.toLocaleString('en-US')}`,
          leftCol,
          rowStart + rowGap * 3,
        ],
        ['Disability Status:', profile.disability.toUpperCase(), rightCol, rowStart + rowGap * 3],
      ];

      fields.forEach(([label, val, x, fy]) => {
        doc.font('Helvetica-Bold').fontSize(9.5).fillColor('#52525B').text(label, x, fy);
        doc.font('Helvetica').fontSize(10).fillColor('#18181B').text(val, x + 95, fy);
      });

      // Benefit & Eligibility Summary
      y += 148;
      doc.rect(42, y, 511, 86).fillAndStroke('#F0FDF4', '#BBF7D0');
      doc
        .fillColor('#14532D')
        .font('Helvetica-Bold')
        .fontSize(11)
        .text(
          `2. BENEFIT & ELIGIBILITY SUMMARY (${match.qualifies ? 'QUALIFIED' : 'CHECK CRITERIA'})`,
          54,
          y + 10
        );
      doc
        .font('Helvetica-Bold')
        .fontSize(10)
        .text(
          `Estimated Annual Value: NPR ${match.annualValue.toLocaleString('en-US')} / year (NPR ${scheme.benefit_amount.toLocaleString('en-US')} ${scheme.benefit_period})`,
          54,
          y + 28
        );
      const summaryReasons =
        match.reasons.en.length > 0
          ? match.reasons.en.slice(0, 2).join(' ')
          : 'General scheme information worksheet.';
      doc
        .font('Helvetica')
        .fontSize(9.5)
        .fillColor('#166534')
        .text(summaryReasons, 54, y + 46, { width: 486 });

      // Printable Document Checklist
      y += 102;
      doc
        .fillColor('#18181B')
        .font('Helvetica-Bold')
        .fontSize(11)
        .text('3. REQUIRED DOCUMENTS CHECKLIST (BRING COPIES TO OFFICE)', 42, y);
      y += 18;
      scheme.documents.en.forEach((docItem) => {
        doc.rect(44, y + 1, 10, 10).lineWidth(1).strokeColor('#52525B').stroke();
        doc.font('Helvetica').fontSize(9.5).fillColor('#27272A').text(docItem, 62, y, { width: 490 });
        y += 18;
      });

      // Application Steps
      y += 8;
      doc
        .fillColor('#18181B')
        .font('Helvetica-Bold')
        .fontSize(11)
        .text('4. SUBMISSION STEPS', 42, y);
      y += 18;
      scheme.application_steps.en.slice(0, 5).forEach((step, idx) => {
        doc
          .font('Helvetica')
          .fontSize(9.2)
          .fillColor('#27272A')
          .text(`${idx + 1}. ${step}`, 46, y, { width: 505 });
        y += 16;
      });

      // Office & Helpline Box
      y += 10;
      if (office) {
        doc.rect(42, y, 511, 56).fillAndStroke('#FAFAFA', '#E4E4E7');
        doc
          .fillColor('#18181B')
          .font('Helvetica-Bold')
          .fontSize(9.5)
          .text(`SUBMIT AT: ${office.officeName.en}`, 54, y + 9, { width: 486 });
        doc
          .font('Helvetica')
          .fontSize(9)
          .fillColor('#3F3F46')
          .text(`${office.address.en}  |  Hours: ${office.hours.en}  |  Tel: ${office.phone}`, 54, y + 26, {
            width: 486,
          });
      }

      // Signature Line at Bottom
      const sigY = 745;
      doc.moveTo(42, sigY).lineTo(250, sigY).strokeColor('#71717A').stroke();
      doc.moveTo(340, sigY).lineTo(553, sigY).strokeColor('#71717A').stroke();
      doc
        .font('Helvetica')
        .fontSize(9)
        .fillColor('#52525B')
        .text('Applicant Signature / Thumbprint', 42, sigY + 6)
        .text('Date & Ward Verification Stamp', 340, sigY + 6);

      doc.end();
    } catch (err) {
      reject(err);
    }
  });
}

export function generateFamilySummaryPdf(params: {
  profile: CitizenProfile;
  summary: EligibilitySummary;
  office: DistrictOffice | null;
}): Promise<Buffer> {
  const { profile, summary, office } = params;

  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({
        size: 'A4',
        margin: 42,
        info: {
          Title: `Haq Benefits Summary - ${asciiSafe(profile.name)}`,
          Author: 'Haq Welfare Assistant (Nepal)',
        },
      });

      const chunks: Buffer[] = [];
      doc.on('data', (chunk: Buffer) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      doc.rect(42, 42, 511, 62).fill('#991B1B');
      doc
        .fillColor('#FFFFFF')
        .font('Helvetica-Bold')
        .fontSize(16)
        .text('HAQ — FAMILY BENEFITS SUMMARY', 56, 54);
      doc
        .font('Helvetica')
        .fontSize(10.5)
        .text(
          `Prepared for ${asciiSafe(profile.name) || 'Citizen Applicant'} (${profile.age} yrs, ${profile.district})`,
          56,
          78
        );

      let y = 122;
      doc.rect(42, y, 511, 56).fillAndStroke('#F0FDF4', '#BBF7D0');
      doc
        .fillColor('#14532D')
        .font('Helvetica-Bold')
        .fontSize(14)
        .text(
          `Qualified for ${summary.qualifiedCount} schemes worth NPR ${summary.totalAnnualValue.toLocaleString('en-US')} / year`,
          56,
          y + 18
        );

      y += 74;
      doc
        .fillColor('#18181B')
        .font('Helvetica-Bold')
        .fontSize(11)
        .text('QUALIFIED WELFARE SCHEMES', 42, y);
      y += 20;

      if (summary.matched.length === 0) {
        doc
          .font('Helvetica')
          .fontSize(10)
          .fillColor('#52525B')
          .text('No schemes matched the current profile criteria.', 42, y);
        y += 24;
      } else {
        summary.matched.forEach((m, idx) => {
          if (y + 80 > 730) {
            doc.addPage();
            y = 48;
          }
          doc.rect(42, y, 511, 64).lineWidth(1).strokeColor('#E4E4E7').stroke();
          doc
            .font('Helvetica-Bold')
            .fontSize(10.5)
            .fillColor('#18181B')
            .text(`${idx + 1}. ${m.scheme.name.en}`, 54, y + 10, { width: 340 });
          doc
            .font('Helvetica-Bold')
            .fontSize(10.5)
            .fillColor('#15803D')
            .text(`NPR ${m.annualValue.toLocaleString('en-US')}/yr`, 410, y + 10, {
              width: 130,
              align: 'right',
            });
          doc
            .font('Helvetica')
            .fontSize(9)
            .fillColor('#3F3F46')
            .text(`Why you qualify: ${m.reasons.en[0] || ''}`, 54, y + 28, { width: 486 });
          doc
            .font('Helvetica')
            .fontSize(8.5)
            .fillColor('#52525B')
            .text(`Form: ${m.scheme.form_name}  |  Helpline: ${m.scheme.helpline}`, 54, y + 44, {
              width: 486,
            });
          y += 74;
        });
      }

      if (office) {
        if (y + 70 > 740) {
          doc.addPage();
          y = 48;
        }
        y += 8;
        doc.rect(42, y, 511, 56).fillAndStroke('#FAFAFA', '#E4E4E7');
        doc
          .font('Helvetica-Bold')
          .fontSize(9.5)
          .fillColor('#18181B')
          .text(`NEAREST OFFICE (${office.district}): ${office.officeName.en}`, 54, y + 10, {
            width: 486,
          });
        doc
          .font('Helvetica')
          .fontSize(9)
          .fillColor('#3F3F46')
          .text(`${office.address.en}  |  ${office.hours.en}  |  Tel: ${office.phone}`, 54, y + 28, {
            width: 486,
          });
      }

      doc
        .font('Helvetica')
        .fontSize(8.5)
        .fillColor('#71717A')
        .text(
          'Haq provides eligibility guidance and pre-filled forms. Official approval is granted at your local Ward / Municipality office.',
          42,
          760,
          { width: 511, align: 'center' }
        );

      doc.end();
    } catch (err) {
      reject(err);
    }
  });
}

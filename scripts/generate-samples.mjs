import fs from "node:fs";
import path from "node:path";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { chromium } from "playwright";

const SAMPLES_DIR = path.join(process.cwd(), "public", "samples");
const CHROME_PATH = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";

async function generateTextCertificate() {
  const doc = await PDFDocument.create();
  const page = doc.addPage([595, 842]);
  const bold = await doc.embedFont(StandardFonts.TimesRomanBold);
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const helvBold = await doc.embedFont(StandardFonts.HelveticaBold);

  // Outer border
  page.drawRectangle({
    x: 36,
    y: 36,
    width: 523,
    height: 770,
    borderColor: rgb(0.043, 0.122, 0.227),
    borderWidth: 3,
  });
  page.drawRectangle({
    x: 44,
    y: 44,
    width: 507,
    height: 754,
    borderColor: rgb(0.788, 0.635, 0.294),
    borderWidth: 1.2,
  });

  page.drawText("WESTMERE GLOBAL CERTIFICATION BODY", {
    x: 132,
    y: 745,
    size: 11,
    font: helvBold,
    color: rgb(0.35, 0.39, 0.45),
  });

  page.drawText("ISO 9001:2015 Quality Management", {
    x: 82,
    y: 675,
    size: 25,
    font: bold,
    color: rgb(0.043, 0.122, 0.227),
  });
  page.drawText("System Certificate", {
    x: 192,
    y: 642,
    size: 23,
    font: bold,
    color: rgb(0.043, 0.122, 0.227),
  });

  page.drawText("This is to certify that the management system of", {
    x: 158,
    y: 575,
    size: 12,
    font: regular,
    color: rgb(0.25, 0.28, 0.32),
  });

  page.drawText("ACME PRECISION ENGINEERING LLC", {
    x: 145,
    y: 540,
    size: 17,
    font: helvBold,
    color: rgb(0.043, 0.122, 0.227),
  });

  page.drawText(
    "has been audited and found to conform to the requirements of ISO 9001:2015.",
    {
      x: 92,
      y: 495,
      size: 11.5,
      font: regular,
      color: rgb(0.25, 0.28, 0.32),
    }
  );

  const details = [
    ["Certificate No:", "ISO-9001/2025/48291", 400],
    ["Date of Issue:", "15 Mar 2025", 355],
    ["Valid Until:", "14 Mar 2028", 310],
  ];

  for (const [label, value, y] of details) {
    page.drawText(label, {
      x: 110,
      y,
      size: 13,
      font: helvBold,
      color: rgb(0.043, 0.122, 0.227),
    });
    page.drawText(value, {
      x: 260,
      y,
      size: 13,
      font: regular,
      color: rgb(0.1, 0.12, 0.15),
    });
  }

  page.drawText("Authorized Signatory: Dr. R. Al-Mansoor, Lead Auditor", {
    x: 110,
    y: 130,
    size: 11,
    font: regular,
    color: rgb(0.3, 0.34, 0.4),
  });

  const bytes = await doc.save();
  fs.writeFileSync(path.join(SAMPLES_DIR, "iso-9001-certificate.pdf"), bytes);
}

async function generateScannedImageCertificate() {
  const browser = await chromium.launch({
    executablePath: fs.existsSync(CHROME_PATH) ? CHROME_PATH : undefined,
    headless: true,
  });

  try {
    const page = await browser.newPage({
      viewport: { width: 1190, height: 1684 },
      deviceScaleFactor: 1,
    });

    await page.setContent(`
      <!doctype html>
      <html>
        <head>
          <style>
            * { box-sizing: border-box; margin: 0; padding: 0; }
            body {
              width: 1190px;
              height: 1684px;
              background: #f4f1ea;
              font-family: Arial, Helvetica, sans-serif;
              display: flex;
              align-items: center;
              justify-content: center;
              padding: 64px;
              color: #151c24;
            }
            .sheet {
              width: 100%;
              height: 100%;
              background: #fbfaf6;
              border: 8px solid #0b1f3a;
              outline: 3px solid #c9a24b;
              outline-offset: -22px;
              padding: 90px 80px;
              display: flex;
              flex-direction: column;
              justify-content: space-between;
              transform: rotate(-0.35deg);
            }
            .authority {
              text-align: center;
              font-size: 22px;
              letter-spacing: 3px;
              font-weight: 700;
              color: #4b5563;
            }
            .title {
              text-align: center;
              margin-top: 40px;
              font-family: Georgia, serif;
              font-size: 56px;
              font-weight: 700;
              line-height: 1.2;
              color: #0b1f3a;
            }
            .sub {
              text-align: center;
              margin-top: 40px;
              font-size: 24px;
              color: #374151;
            }
            .org {
              text-align: center;
              margin-top: 22px;
              font-size: 36px;
              font-weight: 700;
              color: #0b1f3a;
            }
            .box {
              margin: 60px auto 0;
              width: 86%;
              border: 2px solid #d1d5db;
              background: #ffffff;
              padding: 36px 44px;
            }
            .row {
              display: flex;
              justify-content: space-between;
              padding: 18px 0;
              border-bottom: 1px solid #e5e7eb;
              font-size: 26px;
            }
            .row:last-child { border-bottom: none; }
            .label { font-weight: 700; color: #0b1f3a; }
            .val { font-weight: 600; color: #111827; }
            .footer {
              display: flex;
              justify-content: space-between;
              font-size: 20px;
              color: #4b5563;
              border-top: 2px solid #e5e7eb;
              padding-top: 28px;
            }
          </style>
        </head>
        <body>
          <div class="sheet">
            <div>
              <div class="authority">CIVIL DEFENSE &amp; SAFETY DIRECTORATE</div>
              <div class="title">Fire Safety Compliance Certificate</div>
              <div class="sub">Awarded to facility operator</div>
              <div class="org">HORIZON LOGISTICS WAREHOUSE #4</div>

              <div class="box">
                <div class="row">
                  <span class="label">Certificate Number:</span>
                  <span class="val">FSC-DXB-2026-00941</span>
                </div>
                <div class="row">
                  <span class="label">Issued Date:</span>
                  <span class="val">20/01/2026</span>
                </div>
                <div class="row">
                  <span class="label">Expiry Date:</span>
                  <span class="val">19/01/2027</span>
                </div>
              </div>
            </div>
            <div class="footer">
              <span>Inspection Grade: Class A</span>
              <span>Authorized Inspector: Eng. K. Sharma</span>
            </div>
          </div>
        </body>
      </html>
    `);

    const pngBuffer = await page.screenshot({ type: "png" });
    const pdfDoc = await PDFDocument.create();
    const img = await pdfDoc.embedPng(pngBuffer);
    const pdfPage = pdfDoc.addPage([595, 842]);
    pdfPage.drawImage(img, { x: 0, y: 0, width: 595, height: 842 });
    const bytes = await pdfDoc.save();
    fs.writeFileSync(path.join(SAMPLES_DIR, "fire-safety-scanned.pdf"), bytes);
  } finally {
    await browser.close();
  }
}

async function generateMultiCertificatePdf() {
  const doc = await PDFDocument.create();
  const bold = await doc.embedFont(StandardFonts.TimesRomanBold);
  const helv = await doc.embedFont(StandardFonts.Helvetica);
  const helvBold = await doc.embedFont(StandardFonts.HelveticaBold);

  // Page 1: Expired certificate
  const p1 = doc.addPage([595, 842]);
  p1.drawRectangle({
    x: 40,
    y: 40,
    width: 515,
    height: 762,
    borderColor: rgb(0.043, 0.122, 0.227),
    borderWidth: 2,
  });
  p1.drawText("NATIONAL SAFETY TRAINING COUNCIL", {
    x: 155,
    y: 740,
    size: 12,
    font: helvBold,
    color: rgb(0.38, 0.42, 0.48),
  });
  p1.drawText("Occupational First Aid Certificate", {
    x: 92,
    y: 660,
    size: 26,
    font: bold,
    color: rgb(0.043, 0.122, 0.227),
  });
  p1.drawText("This certifies that Priya Nair has completed Level 3 First Aid.", {
    x: 112,
    y: 590,
    size: 12.5,
    font: helv,
    color: rgb(0.2, 0.22, 0.26),
  });
  p1.drawText("Reg. No: OFA/2024/7731", {
    x: 110,
    y: 470,
    size: 13,
    font: helvBold,
    color: rgb(0.043, 0.122, 0.227),
  });
  p1.drawText("Issued On: 10 January 2024", {
    x: 110,
    y: 430,
    size: 13,
    font: helv,
    color: rgb(0.15, 0.18, 0.22),
  });
  p1.drawText("Expires On: 09 January 2026", {
    x: 110,
    y: 390,
    size: 13,
    font: helv,
    color: rgb(0.15, 0.18, 0.22),
  });

  // Page 2: Valid certificate with ISO date & stacked fields
  const p2 = doc.addPage([595, 842]);
  p2.drawRectangle({
    x: 40,
    y: 40,
    width: 515,
    height: 762,
    borderColor: rgb(0.788, 0.635, 0.294),
    borderWidth: 2,
  });
  p2.drawText("INDUSTRIAL COMPLIANCE ACADEMY", {
    x: 165,
    y: 740,
    size: 12,
    font: helvBold,
    color: rgb(0.38, 0.42, 0.48),
  });
  p2.drawText("Electrical Safety & Lockout/Tagout", {
    x: 84,
    y: 665,
    size: 24,
    font: bold,
    color: rgb(0.043, 0.122, 0.227),
  });
  p2.drawText("Certification", {
    x: 222,
    y: 632,
    size: 24,
    font: bold,
    color: rgb(0.043, 0.122, 0.227),
  });
  p2.drawText("Granted to: Marcus Vance", {
    x: 110,
    y: 550,
    size: 13,
    font: helv,
    color: rgb(0.2, 0.22, 0.26),
  });
  p2.drawText("Permit No: ESL-2026-3318", {
    x: 110,
    y: 470,
    size: 13,
    font: helvBold,
    color: rgb(0.043, 0.122, 0.227),
  });
  p2.drawText("Effective Date: 2026-06-01", {
    x: 110,
    y: 430,
    size: 13,
    font: helv,
    color: rgb(0.15, 0.18, 0.22),
  });
  p2.drawText("Valid Till: 31 May 2028", {
    x: 110,
    y: 390,
    size: 13,
    font: helv,
    color: rgb(0.15, 0.18, 0.22),
  });

  const bytes = await doc.save();
  fs.writeFileSync(
    path.join(SAMPLES_DIR, "training-multi-certificates.pdf"),
    bytes
  );
}

async function main() {
  fs.mkdirSync(SAMPLES_DIR, { recursive: true });
  await generateTextCertificate();
  await generateScannedImageCertificate();
  await generateMultiCertificatePdf();
  console.log("Generated 3 sample PDFs in", SAMPLES_DIR);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

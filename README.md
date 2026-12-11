# CertScan

Client-side PDF certificate extraction & expiry audit web application built with Next.js (App Router), TypeScript, Tailwind CSS, `pdfjs-dist`, `tesseract.js`, and SheetJS (`xlsx`).

All PDF parsing, rendering, and OCR happen locally in your browser — files never leave your device.

## Features

- **Universal PDF Support**: Extracts fields from native text PDFs, image-only scanned PDFs (automatic Tesseract.js OCR with grayscale/contrast preprocessing), mixed PDFs, and multi-certificate PDFs.
- **Extracted Fields**: Certificate Name, Certificate No, Issued Date, and Expiry Date, with confidence levels (`High`, `Medium`, `Low`) and automatic date normalization (`DD MMM YYYY` display / ISO export).
- **Table & Plain Text Views**: Search, sort, filter by status (`Valid`, `Expiring Soon`, `Expired`, `Unknown`), inline click-to-edit cells, copyable plain-text view, and mobile card layout.
- **Interactive Source Viewer**: Split-pane PDF preview with page navigation, zoom, fit-to-width, `Text` vs `OCR` indicator, and clickable field highlight overlays.
- **Export & Persistence**: Export to `.xlsx`, `.csv` (UTF-8 BOM), `.json`, and `.txt`. Session state and uploaded PDFs persist in IndexedDB.

## Run Locally

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) and click **Try a sample** to test the included sample certificates in `public/samples/`.

## Build & Lint

```bash
npm run lint
npm run build
npm start
```

## Deploy to Vercel

1. Push the repository to GitHub/GitLab/Bitbucket.
2. Import the project in Vercel (framework preset: Next.js). `vercel.json` is preconfigured with the proper `pdf.worker.min.mjs` headers, and `postinstall` ensures the PDF.js worker is copied to `public/`.
3. Deploy — no environment variables or backend services are required.

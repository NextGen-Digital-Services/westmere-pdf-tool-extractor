# CertScan

Client-side PDF certificate extraction & expiry audit web application built with Next.js (App Router), TypeScript, Tailwind CSS, `pdfjs-dist`, `tesseract.js`, and SheetJS (`xlsx`).

All PDF parsing, rendering, and OCR happen locally in your browser — files never leave your device.

## Features

- **Universal PDF Support**: Extracts fields from native text PDFs, image-only scanned PDFs (automatic Tesseract.js OCR with grayscale/contrast preprocessing), mixed PDFs, and multi-certificate PDFs.
- **Extracted Fields**: Certificate Name, Certificate No, Issued Date, and Expiry Date, with confidence levels (`High`, `Medium`, `Low`) and automatic date normalization (`DD MMM YYYY` display / ISO export).
- **Table & Plain Text Views**: Search, sort, filter by status (`Valid`, `Expiring Soon`, `Expired`, `No Expiry`, `Unknown`, `Needs review`), inline click-to-edit cells, copyable plain-text view, and mobile card layout.
- **Interactive Source Viewer**: Split-pane PDF preview with page navigation, zoom, fit-to-width, `Text` vs `OCR` indicator, and clickable field highlight overlays.
- **Export & Persistence**: Export to `.xlsx`, `.csv` (UTF-8 BOM), `.json`, and `.txt`. Session state and uploaded PDFs persist in IndexedDB.

- **One file, one certificate**: continuation, endorsement and supplement pages stay with their parent. A file is split only when a later page has its own title and a different certificate number.
- **Source download**: the original, unchanged PDF can be downloaded from the results table or the processing queue, also after a refresh.
- **More downloads**: all originals as one ZIP, or only one certificate's pages when a file holds several.
- **Review flags**: missing or uncertain values show a `Review` badge. Add `?debug=1` to the URL to see, in the source viewer, which rule picked each value.

OCR downloads the Tesseract engine and English language data on first use. PDF contents are never uploaded.

## Adding a certificate type

Titles, number and date labels, date rules and the "expiring soon" window live in `config/certificate-rules.json`.

## Testing

```bash
npm run test:unit                   # extraction rules, no server needed
npm run dev                         # in one terminal
npm run test:e2e                    # in another
npm run test:accuracy -- <folder> <expected.json>   # score your own certificates
```

Expected values are in `tests/expected.json`. Set `CERT_PDF_DIR` to the folder holding those PDFs (they are not committed), `BASE_URL` if the app is not on port 3000, and optionally `CERT_SCAN_DIR` for image-only copies. Screenshots are written to `test-output/`.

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

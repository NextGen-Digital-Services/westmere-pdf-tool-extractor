import rules from "@/config/certificate-rules.json";

export const MAX_FILE_SIZE_BYTES = 50 * 1024 * 1024; // 50 MB
export const MAX_PAGES_PER_PDF = 40;
export const MIN_NATIVE_TEXT_CHARS = 30;
export const OCR_RENDER_SCALE = 3.0; // 216 dpi, needed for small printed reference codes
/** OCR words below this Tesseract confidence (0-100) are flagged for review. */
export const OCR_MIN_WORD_CONFIDENCE = 80;
export const EXPIRY_SOON_DAYS = rules.expiringSoonDays;

export const SAMPLE_PDF_PATHS = [
  {
    name: "iso-9001-certificate.pdf",
    url: "/samples/iso-9001-certificate.pdf",
    label: "Text PDF",
  },
  {
    name: "fire-safety-scanned.pdf",
    url: "/samples/fire-safety-scanned.pdf",
    label: "Scanned Image PDF",
  },
  {
    name: "training-multi-certificates.pdf",
    url: "/samples/training-multi-certificates.pdf",
    label: "Multi-Certificate PDF",
  },
] as const;

export const FIELD_LABELS = {
  certificateName: "Certificate Name",
  certificateNo: "Certificate No",
  issuedDate: "Issued Date",
  expiryDate: "Expiry Date",
} as const;

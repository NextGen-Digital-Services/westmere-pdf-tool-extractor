export type ConfidenceLevel = "High" | "Medium" | "Low";

export type ExtractionMode = "text" | "ocr";

export type CertificateStatus = "Valid" | "Expiring Soon" | "Expired" | "Unknown";

export type CertificateFieldKey =
  | "certificateName"
  | "certificateNo"
  | "issuedDate"
  | "expiryDate";

export interface NormalizedBox {
  pageNumber: number;
  x: number; // 0..1 from left
  y: number; // 0..1 from top
  w: number; // 0..1 width
  h: number; // 0..1 height
}

export interface ExtractedField {
  value: string; // Display value or "" when not found
  isoValue?: string; // YYYY-MM-DD for dates
  confidence: ConfidenceLevel;
  edited: boolean;
  box?: NormalizedBox;
  originalValue?: string;
}

export interface CertificateRecord {
  id: string;
  fileId: string;
  fileName: string;
  pageNumber: number;
  pageEndNumber?: number;
  extractionMode: ExtractionMode;
  certificateName: ExtractedField;
  certificateNo: ExtractedField;
  issuedDate: ExtractedField;
  expiryDate: ExtractedField;
  createdAt: number;
}

export type FileQueueStatus =
  | "queued"
  | "reading"
  | "ocr"
  | "done"
  | "failed";

export interface ProcessedFileItem {
  id: string;
  fileName: string;
  fileSize: number;
  status: FileQueueStatus;
  currentPage?: number;
  totalPages?: number;
  pageModes?: Record<number, ExtractionMode>;
  warning?: string;
  error?: string;
  addedAt: number;
}

export interface PageWordToken {
  text: string;
  x: number;
  y: number;
  w: number;
  h: number;
  fontSize: number;
}

export interface ExtractedPageContent {
  pageNumber: number;
  mode: ExtractionMode;
  width: number;
  height: number;
  rawText: string;
  tokens: PageWordToken[];
}

export type SortColumn =
  | "index"
  | "fileName"
  | "certificateName"
  | "certificateNo"
  | "issuedDate"
  | "expiryDate"
  | "status";

export type SortDirection = "asc" | "desc";

export type ViewMode = "table" | "text";

export type StatusFilter = "all" | CertificateStatus;

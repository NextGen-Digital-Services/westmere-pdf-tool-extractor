import { EXPIRY_SOON_DAYS } from "./constants";
import { parseFlexibleDate } from "./dateParser";
import {
  CertificateFieldKey,
  CertificateRecord,
  CertificateStatus,
  ExtractedField,
} from "@/types/certificate";

/**
 * Computes certificate validity status relative to the local calendar date.
 */
export function computeCertificateStatus(expiryField: ExtractedField): CertificateStatus {
  if (/^\s*no\s*expiry\s*$/i.test(expiryField.value)) return "No Expiry";

  const iso =
    expiryField.isoValue ||
    (expiryField.value ? parseFlexibleDate(expiryField.value)?.iso : undefined);

  if (!iso) return "Unknown";

  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return "Unknown";

  const now = new Date();
  const todayUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const expiryUtc = Date.UTC(y, m - 1, d);
  const diffDays = Math.floor((expiryUtc - todayUtc) / (1000 * 60 * 60 * 24));

  if (diffDays < 0) return "Expired";
  if (diffDays <= EXPIRY_SOON_DAYS) return "Expiring Soon";
  return "Valid";
}

const FIELD_KEYS: CertificateFieldKey[] = [
  "certificateName",
  "certificateNo",
  "issuedDate",
  "expiryDate",
];

/** A field shows the Review badge when it is missing or uncertain and not yet edited. */
export function fieldNeedsReview(field: ExtractedField): boolean {
  if (field.edited) return !field.value.trim();
  return !field.value.trim() || field.confidence === "Low";
}

export function recordNeedsReview(record: CertificateRecord): boolean {
  return FIELD_KEYS.some((key) => fieldNeedsReview(record[key]));
}

export function normalizeEditedDateField(
  current: ExtractedField,
  newValue: string
): ExtractedField {
  const trimmed = newValue.trim();
  if (/^no\s*expiry$/i.test(trimmed)) {
    return {
      ...current,
      value: "No expiry",
      isoValue: undefined,
      note: undefined,
      edited: true,
      originalValue: current.originalValue ?? current.value,
    };
  }
  if (!trimmed) {
    return {
      ...current,
      value: "",
      isoValue: undefined,
      edited: true,
      originalValue: current.originalValue ?? current.value,
    };
  }
  const parsed = parseFlexibleDate(trimmed);
  if (parsed) {
    return {
      ...current,
      value: parsed.display,
      isoValue: parsed.iso,
      edited: true,
      originalValue: current.originalValue ?? current.value,
    };
  }
  return {
    ...current,
    value: trimmed,
    isoValue: undefined,
    edited: true,
    originalValue: current.originalValue ?? current.value,
  };
}

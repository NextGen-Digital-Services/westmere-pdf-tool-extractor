import { EXPIRY_SOON_DAYS } from "./constants";
import { parseFlexibleDate } from "./dateParser";
import { CertificateStatus, ExtractedField } from "@/types/certificate";

/**
 * Computes certificate validity status relative to the local calendar date.
 */
export function computeCertificateStatus(expiryField: ExtractedField): CertificateStatus {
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

export function normalizeEditedDateField(
  current: ExtractedField,
  newValue: string
): ExtractedField {
  const trimmed = newValue.trim();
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

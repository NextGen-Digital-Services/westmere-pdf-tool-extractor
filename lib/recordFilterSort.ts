import { computeCertificateStatus, recordNeedsReview } from "./statusUtils";
import {
  CertificateRecord,
  SortColumn,
  SortDirection,
  StatusFilter,
} from "@/types/certificate";

export function filterAndSortRecords(
  records: CertificateRecord[],
  searchQuery: string,
  statusFilter: StatusFilter,
  sortColumn: SortColumn,
  sortDirection: SortDirection
): CertificateRecord[] {
  const q = searchQuery.trim().toLowerCase();
  const filtered = records.filter((rec) => {
    const status = computeCertificateStatus(rec.expiryDate);
    if (statusFilter === "review") {
      if (!recordNeedsReview(rec)) return false;
    } else if (statusFilter !== "all" && status !== statusFilter) {
      return false;
    }
    if (!q) return true;
    return (
      rec.fileName.toLowerCase().includes(q) ||
      rec.certificateName.value.toLowerCase().includes(q) ||
      rec.certificateNo.value.toLowerCase().includes(q) ||
      rec.issuedDate.value.toLowerCase().includes(q) ||
      rec.expiryDate.value.toLowerCase().includes(q)
    );
  });

  if (sortColumn === "index") {
    return sortDirection === "asc" ? filtered : [...filtered].reverse();
  }

  return [...filtered].sort((a, b) => {
    let va = "";
    let vb = "";
    switch (sortColumn) {
      case "fileName":
        va = a.fileName;
        vb = b.fileName;
        break;
      case "certificateName":
        va = a.certificateName.value;
        vb = b.certificateName.value;
        break;
      case "certificateNo":
        va = a.certificateNo.value;
        vb = b.certificateNo.value;
        break;
      case "issuedDate":
        va = a.issuedDate.isoValue || a.issuedDate.value;
        vb = b.issuedDate.isoValue || b.issuedDate.value;
        break;
      case "expiryDate":
        va = a.expiryDate.isoValue || a.expiryDate.value;
        vb = b.expiryDate.isoValue || b.expiryDate.value;
        break;
      case "status":
        va = computeCertificateStatus(a.expiryDate);
        vb = computeCertificateStatus(b.expiryDate);
        break;
    }
    const cmp = va.localeCompare(vb, undefined, { sensitivity: "base" });
    return sortDirection === "asc" ? cmp : -cmp;
  });
}

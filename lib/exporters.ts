import * as XLSX from "xlsx";
import { triggerDownload } from "./download";
import {
  computeCertificateStatus,
  fieldNeedsReview,
  recordNeedsReview,
} from "./statusUtils";
import { CertificateRecord } from "@/types/certificate";

function displayOrNotFound(val: string): string {
  return val.trim() ? val.trim() : "Not found";
}

function textValue(field: CertificateRecord["certificateName"]): string {
  const value = displayOrNotFound(field.value);
  return fieldNeedsReview(field) ? `${value} [Review]` : value;
}

function pageLabel(rec: CertificateRecord): string {
  if (rec.pageEndNumber && rec.pageEndNumber > rec.pageNumber) {
    return `Pages ${rec.pageNumber}-${rec.pageEndNumber}`;
  }
  return `Page ${rec.pageNumber}`;
}

export function formatRecordAsText(rec: CertificateRecord): string {
  return [
    `Source: ${rec.fileName} (${pageLabel(rec)})`,
    `Certificate Name: ${textValue(rec.certificateName)}`,
    `Certificate No: ${textValue(rec.certificateNo)}`,
    `Issued Date: ${textValue(rec.issuedDate)}`,
    `Expiry Date: ${textValue(rec.expiryDate)}`,
  ].join("\n");
}

export function formatAllRecordsAsText(records: CertificateRecord[]): string {
  return records
    .map(formatRecordAsText)
    .join("\n----------------------------------------\n");
}

function dateStamp(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate()
  ).padStart(2, "0")}`;
}

export function exportAsXlsx(records: CertificateRecord[]): void {
  const rows = records.map((rec, idx) => ({
    "#": idx + 1,
    "Source File": rec.fileName,
    Page: pageLabel(rec),
    Mode: rec.extractionMode.toUpperCase(),
    "Certificate Name": displayOrNotFound(rec.certificateName.value),
    "Certificate No": displayOrNotFound(rec.certificateNo.value),
    "Issued Date": displayOrNotFound(rec.issuedDate.value),
    "Issued Date (ISO)": rec.issuedDate.isoValue || "",
    "Expiry Date": displayOrNotFound(rec.expiryDate.value),
    "Expiry Date (ISO)": rec.expiryDate.isoValue || "",
    Status: computeCertificateStatus(rec.expiryDate),
    "Needs Review": recordNeedsReview(rec) ? "Yes" : "No",
  }));

  const worksheet = XLSX.utils.json_to_sheet(rows);
  worksheet["!cols"] = [
    { wch: 5 },
    { wch: 28 },
    { wch: 12 },
    { wch: 8 },
    { wch: 36 },
    { wch: 22 },
    { wch: 15 },
    { wch: 15 },
    { wch: 15 },
    { wch: 15 },
    { wch: 16 },
    { wch: 14 },
  ];
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "Certificates");
  XLSX.writeFile(workbook, `certscan-export-${dateStamp()}.xlsx`);
}

function escapeCsvCell(value: string): string {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function exportAsCsv(records: CertificateRecord[]): void {
  const headers = [
    "#",
    "Source File",
    "Page",
    "Certificate Name",
    "Certificate No",
    "Issued Date",
    "Issued Date (ISO)",
    "Expiry Date",
    "Expiry Date (ISO)",
    "Status",
    "Needs Review",
  ];
  const lines = [headers.map(escapeCsvCell).join(",")];

  records.forEach((rec, idx) => {
    const row = [
      String(idx + 1),
      rec.fileName,
      pageLabel(rec),
      displayOrNotFound(rec.certificateName.value),
      displayOrNotFound(rec.certificateNo.value),
      displayOrNotFound(rec.issuedDate.value),
      rec.issuedDate.isoValue || "",
      displayOrNotFound(rec.expiryDate.value),
      rec.expiryDate.isoValue || "",
      computeCertificateStatus(rec.expiryDate),
      recordNeedsReview(rec) ? "Yes" : "No",
    ];
    lines.push(row.map(escapeCsvCell).join(","));
  });

  // UTF-8 BOM for Excel compatibility
  const blob = new Blob(["\uFEFF" + lines.join("\r\n")], {
    type: "text/csv;charset=utf-8",
  });
  triggerDownload(blob, `certscan-export-${dateStamp()}.csv`);
}

export function exportAsJson(records: CertificateRecord[]): void {
  const payload = records.map((rec, idx) => ({
    index: idx + 1,
    sourceFile: rec.fileName,
    page: rec.pageNumber,
    pageEnd: rec.pageEndNumber ?? rec.pageNumber,
    extractionMode: rec.extractionMode,
    certificateName: displayOrNotFound(rec.certificateName.value),
    certificateNo: displayOrNotFound(rec.certificateNo.value),
    issuedDate: displayOrNotFound(rec.issuedDate.value),
    issuedDateIso: rec.issuedDate.isoValue || null,
    expiryDate: displayOrNotFound(rec.expiryDate.value),
    expiryDateIso: rec.expiryDate.isoValue || null,
    status: computeCertificateStatus(rec.expiryDate),
    needsReview: recordNeedsReview(rec),
  }));

  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: "application/json;charset=utf-8",
  });
  triggerDownload(blob, `certscan-export-${dateStamp()}.json`);
}

export function exportAsTxt(records: CertificateRecord[]): void {
  const text = formatAllRecordsAsText(records);
  const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
  triggerDownload(blob, `certscan-export-${dateStamp()}.txt`);
}

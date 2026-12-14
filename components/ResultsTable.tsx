"use client";

import { ArrowUpDown, Eye, Trash2 } from "lucide-react";
import { computeCertificateStatus } from "@/lib/statusUtils";
import {
  CertificateFieldKey,
  CertificateRecord,
  SortColumn,
  SortDirection,
} from "@/types/certificate";
import { DownloadPagesButton } from "./DownloadPagesButton";
import { DownloadSourceButton } from "./DownloadSourceButton";
import { EditableCell } from "./EditableCell";
import { ResultsMobileCards } from "./ResultsMobileCards";
import { StatusBadge } from "./StatusBadge";

interface ResultsTableProps {
  records: CertificateRecord[];
  sortColumn: SortColumn;
  sortDirection: SortDirection;
  onSort: (col: SortColumn) => void;
  onEditField: (
    recordId: string,
    field: CertificateFieldKey,
    newValue: string
  ) => void;
  onDeleteRecord: (recordId: string) => void;
  unavailableFileIds: Set<string>;
  onDownloadSource: (record: CertificateRecord) => void;
  splittableFileIds: Set<string>;
  onDownloadPages: (record: CertificateRecord) => void;
  onSelectRecord: (record: CertificateRecord) => void;
}

const HEADERS: Array<{ key: SortColumn; label: string }> = [
  { key: "index", label: "#" },
  { key: "fileName", label: "Source File" },
  { key: "certificateName", label: "Certificate Name" },
  { key: "certificateNo", label: "Certificate No" },
  { key: "issuedDate", label: "Issued Date" },
  { key: "expiryDate", label: "Expiry Date" },
  { key: "status", label: "Status" },
];

export function ResultsTable({
  records,
  sortColumn,
  sortDirection,
  onSort,
  onEditField,
  onDeleteRecord,
  onSelectRecord,
  unavailableFileIds,
  onDownloadSource,
  splittableFileIds,
  onDownloadPages,
}: ResultsTableProps) {
  return (
    <>
      <div className="hidden md:block overflow-x-auto rounded-xl border border-[#DDD6C7] bg-white shadow-xs">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-[#DDD6C7] bg-[#0B1F3A] text-white">
              {HEADERS.map((col) => (
                <th key={col.key} className="px-3 py-3 text-xs font-semibold uppercase tracking-wider">
                  <button type="button" onClick={() => onSort(col.key)} className="inline-flex items-center gap-1 hover:text-[#C9A24B]">
                    <span>{col.label}</span>
                    <ArrowUpDown
                      className={`h-3 w-3 ${sortColumn === col.key ? "text-[#C9A24B]" : "text-white/60"}`}
                      aria-label={`Sort by ${col.label} (${sortDirection})`}
                    />
                  </button>
                </th>
              ))}
              <th className="px-3 py-3 text-right text-xs font-semibold uppercase tracking-wider">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EBE5D8]">
            {records.map((rec, idx) => {
              const status = computeCertificateStatus(rec.expiryDate);
              const pageLabel = rec.pageEndNumber && rec.pageEndNumber > rec.pageNumber
                ? `pp. ${rec.pageNumber}-${rec.pageEndNumber}`
                : `p. ${rec.pageNumber}`;
              return (
                <tr key={rec.id} onClick={() => onSelectRecord(rec)} className="cursor-pointer transition-colors hover:bg-[#FAF7F0]">
                  <td className="px-3 py-3 text-xs font-semibold text-[#5A6472] tabular-nums">{idx + 1}</td>
                  <td className="px-3 py-3 max-w-[200px]">
                    <p className="truncate font-medium text-[#0B1F3A]">{rec.fileName}</p>
                    <p className="text-xs text-[#5A6472]">{pageLabel} · {rec.extractionMode.toUpperCase()}</p>
                  </td>
                  <td className="px-2 py-2.5 max-w-[240px]">
                    <EditableCell field={rec.certificateName} label="Certificate Name" onSave={(v) => onEditField(rec.id, "certificateName", v)} />
                  </td>
                  <td className="px-2 py-2.5 max-w-[170px]">
                    <EditableCell field={rec.certificateNo} label="Certificate No" onSave={(v) => onEditField(rec.id, "certificateNo", v)} />
                  </td>
                  <td className="px-2 py-2.5 whitespace-nowrap">
                    <EditableCell field={rec.issuedDate} label="Issued Date" onSave={(v) => onEditField(rec.id, "issuedDate", v)} />
                  </td>
                  <td className="px-2 py-2.5 whitespace-nowrap">
                    <EditableCell field={rec.expiryDate} label="Expiry Date" onSave={(v) => onEditField(rec.id, "expiryDate", v)} />
                  </td>
                  <td className="px-3 py-3"><StatusBadge status={status} /></td>
                  <td className="px-3 py-3 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); onSelectRecord(rec); }}
                        title="Open Source Viewer"
                        aria-label={`View source for ${rec.fileName}`}
                        className="rounded-lg p-2 text-[#0B1F3A] hover:bg-[#EFE9DC]"
                      >
                        <Eye className="h-4 w-4" />
                      </button>
                      <DownloadSourceButton
                        fileName={rec.fileName}
                        available={!unavailableFileIds.has(rec.fileId)}
                        onDownload={() => onDownloadSource(rec)}
                      />
                      {splittableFileIds.has(rec.fileId) && !unavailableFileIds.has(rec.fileId) && (
                        <DownloadPagesButton record={rec} onDownload={() => onDownloadPages(rec)} />
                      )}
                      <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); onDeleteRecord(rec.id); }}
                        title="Delete row"
                        aria-label={`Delete certificate from ${rec.fileName}`}
                        className="rounded-lg p-2 text-[#991B1B] hover:bg-[#FEE2E2]"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <ResultsMobileCards splittableFileIds={splittableFileIds} onDownloadPages={onDownloadPages} unavailableFileIds={unavailableFileIds} onDownloadSource={onDownloadSource} records={records} onEditField={onEditField} onDeleteRecord={onDeleteRecord} onSelectRecord={onSelectRecord} />
    </>
  );
}

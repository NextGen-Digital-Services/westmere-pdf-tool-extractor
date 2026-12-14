"use client";

import { Eye, Trash2 } from "lucide-react";
import { computeCertificateStatus } from "@/lib/statusUtils";
import { CertificateFieldKey, CertificateRecord } from "@/types/certificate";
import { DownloadPagesButton } from "./DownloadPagesButton";
import { DownloadSourceButton } from "./DownloadSourceButton";
import { EditableCell } from "./EditableCell";
import { StatusBadge } from "./StatusBadge";

interface ResultsMobileCardsProps {
  records: CertificateRecord[];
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

function pageBadge(rec: CertificateRecord): string {
  return rec.pageEndNumber && rec.pageEndNumber > rec.pageNumber
    ? `pp. ${rec.pageNumber}-${rec.pageEndNumber}`
    : `p. ${rec.pageNumber}`;
}

export function ResultsMobileCards({
  records,
  onEditField,
  onDeleteRecord,
  onSelectRecord,
  unavailableFileIds,
  onDownloadSource,
  splittableFileIds,
  onDownloadPages,
}: ResultsMobileCardsProps) {
  return (
    <div className="space-y-3 md:hidden">
      {records.map((rec, idx) => {
        const status = computeCertificateStatus(rec.expiryDate);
        return (
          <article
            key={rec.id}
            onClick={() => onSelectRecord(rec)}
            className="rounded-xl border border-[#DDD6C7] bg-white p-4 shadow-xs"
          >
            <div className="flex items-start justify-between gap-2 border-b border-[#EFE9DC] pb-2.5">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#5A6472]">
                  #{idx + 1} · {pageBadge(rec)} · {rec.extractionMode.toUpperCase()}
                </p>
                <p className="truncate text-sm font-semibold text-[#0B1F3A]">
                  {rec.fileName}
                </p>
              </div>
              <StatusBadge status={status} />
            </div>

            <dl className="mt-3 space-y-2 text-xs">
              <div>
                <dt className="font-semibold text-[#5A6472]">Certificate Name</dt>
                <dd className="mt-0.5">
                  <EditableCell
                    field={rec.certificateName}
                    label="Certificate Name"
                    onSave={(v) => onEditField(rec.id, "certificateName", v)}
                  />
                </dd>
              </div>
              <div>
                <dt className="font-semibold text-[#5A6472]">Certificate No</dt>
                <dd className="mt-0.5">
                  <EditableCell
                    field={rec.certificateNo}
                    label="Certificate No"
                    onSave={(v) => onEditField(rec.id, "certificateNo", v)}
                  />
                </dd>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <dt className="font-semibold text-[#5A6472]">Issued Date</dt>
                  <dd className="mt-0.5">
                    <EditableCell
                      field={rec.issuedDate}
                      label="Issued Date"
                      onSave={(v) => onEditField(rec.id, "issuedDate", v)}
                    />
                  </dd>
                </div>
                <div>
                  <dt className="font-semibold text-[#5A6472]">Expiry Date</dt>
                  <dd className="mt-0.5">
                    <EditableCell
                      field={rec.expiryDate}
                      label="Expiry Date"
                      onSave={(v) => onEditField(rec.id, "expiryDate", v)}
                    />
                  </dd>
                </div>
              </div>
            </dl>

            <div className="mt-3 flex items-center justify-between border-t border-[#EFE9DC] pt-2.5">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectRecord(rec);
                }}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-[#0B1F3A] px-3 py-1.5 text-xs font-semibold text-white"
              >
                <Eye className="h-3.5 w-3.5 text-[#C9A24B]" />
                <span>Inspect PDF</span>
              </button>
              <DownloadSourceButton
                fileName={rec.fileName}
                available={!unavailableFileIds.has(rec.fileId)}
                onDownload={() => onDownloadSource(rec)}
                className="min-h-9 min-w-9"
              />
              {splittableFileIds.has(rec.fileId) && !unavailableFileIds.has(rec.fileId) && (
                <DownloadPagesButton
                  record={rec}
                  onDownload={() => onDownloadPages(rec)}
                  className="min-h-9 min-w-9"
                />
              )}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onDeleteRecord(rec.id);
                }}
                className="inline-flex min-h-9 items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-[#991B1B] hover:bg-[#FEE2E2]"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Delete</span>
              </button>
            </div>
          </article>
        );
      })}
    </div>
  );
}

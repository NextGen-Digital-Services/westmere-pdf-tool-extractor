"use client";

import { useCallback, useEffect, useState } from "react";
import { X } from "lucide-react";
import { FIELD_LABELS } from "@/lib/constants";
import {
  CertificateFieldKey,
  CertificateRecord,
  ProcessedFileItem,
} from "@/types/certificate";
import { FieldHighlight, SourceViewerCanvas } from "./SourceViewerCanvas";
import { SourceViewerControls } from "./SourceViewerControls";
import { SourceViewerSidebar } from "./SourceViewerSidebar";

interface SourceViewerProps {
  record: CertificateRecord | null;
  fileItem?: ProcessedFileItem;
  onClose: () => void;
  onEditField: (
    recordId: string,
    field: CertificateFieldKey,
    newValue: string
  ) => void;
}

const FIELD_KEYS: CertificateFieldKey[] = [
  "certificateName",
  "certificateNo",
  "issuedDate",
  "expiryDate",
];

export function SourceViewer({
  record,
  fileItem,
  onClose,
  onEditField,
}: SourceViewerProps) {
  const [pageNumber, setPageNumber] = useState(record?.pageNumber ?? 1);
  const [totalPages, setTotalPages] = useState(
    fileItem?.totalPages ?? record?.pageEndNumber ?? record?.pageNumber ?? 1
  );
  const [zoom, setZoom] = useState(1);
  const [fitTrigger, setFitTrigger] = useState(1);
  const [activeField, setActiveField] = useState<CertificateFieldKey | null>(null);
  const [mobileTab, setMobileTab] = useState<"document" | "data">("document");

  useEffect(() => {
    if (!record) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [record, onClose]);

  const handleTotalPagesKnown = useCallback((n: number) => {
    setTotalPages(n);
  }, []);

  if (!record) return null;

  const pageMode = fileItem?.pageModes?.[pageNumber] ?? record.extractionMode;
  const highlights: FieldHighlight[] = FIELD_KEYS.map((key) => ({
    key,
    label: FIELD_LABELS[key],
    box: record[key].box,
  }));

  const jumpToField = (key: CertificateFieldKey) => {
    setActiveField(key);
    const box = record[key].box;
    if (box?.pageNumber) setPageNumber(box.pageNumber);
    setMobileTab("document");
  };

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-[#0B1F3A]/70 md:p-4 lg:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={`Source viewer for ${record.fileName}`}
    >
      <div className="flex h-full w-full flex-col overflow-hidden bg-white md:rounded-2xl md:border md:border-[#DDD6C7] md:shadow-2xl">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DDD6C7] bg-[#0B1F3A] px-4 py-3 text-white">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="truncate font-serif text-base sm:text-lg font-bold">
                {record.fileName}
              </h2>
              <span className="rounded bg-[#C9A24B] px-2 py-0.5 text-[11px] font-bold uppercase text-[#0B1F3A]">
                {pageMode === "ocr" ? "OCR" : "Text"}
              </span>
            </div>
            <p className="text-xs text-[#D6DCE5]">
              Page {pageNumber} of {totalPages}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close source viewer"
            className="inline-flex min-h-9 min-w-9 items-center justify-center rounded-lg bg-[#132C4E] p-2 text-white hover:bg-[#1E3F6B]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 border-b border-[#DDD6C7] bg-[#F5F1E8] md:hidden">
          {(["document", "data"] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setMobileTab(tab)}
              className={`py-2.5 text-xs font-semibold ${
                mobileTab === tab
                  ? "border-b-2 border-[#0B1F3A] bg-white text-[#0B1F3A]"
                  : "text-[#5A6472]"
              }`}
            >
              {tab === "document" ? "Document" : "Extracted Data"}
            </button>
          ))}
        </div>

        <div className="flex flex-1 min-h-0 flex-col md:flex-row">
          <div className={`flex-1 min-h-0 flex-col border-r border-[#DDD6C7] ${mobileTab === "document" ? "flex" : "hidden md:flex"}`}>
            <SourceViewerControls
              pageNumber={pageNumber}
              totalPages={totalPages}
              zoom={zoom}
              onPrevPage={() => setPageNumber((p) => Math.max(1, p - 1))}
              onNextPage={() => setPageNumber((p) => Math.min(totalPages, p + 1))}
              onZoomOut={() => setZoom((z) => Math.max(0.5, Number((z - 0.2).toFixed(2))))}
              onZoomIn={() => setZoom((z) => Math.min(2.5, Number((z + 0.2).toFixed(2))))}
              onFitWidth={() => { setZoom(1); setFitTrigger((n) => n + 1); }}
            />
            <SourceViewerCanvas
              fileId={record.fileId}
              pageNumber={pageNumber}
              zoom={zoom}
              fitWidthTrigger={fitTrigger}
              highlights={highlights}
              activeField={activeField}
              onTotalPagesKnown={handleTotalPagesKnown}
            />
          </div>

          <SourceViewerSidebar
            record={record}
            activeField={activeField}
            mobileVisible={mobileTab === "data"}
            debug={new URLSearchParams(window.location.search).has("debug")}
            pageText={fileItem?.debugPageText?.[pageNumber]}
            onSelectField={jumpToField}
            onEditField={onEditField}
          />
        </div>
      </div>
    </div>
  );
}

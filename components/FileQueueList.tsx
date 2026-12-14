"use client";

import { ProcessedFileItem } from "@/types/certificate";
import { DownloadSourceButton } from "./DownloadSourceButton";
import {
  AlertCircle,
  Archive,
  CheckCircle2,
  Clock,
  FileWarning,
  Loader2,
  RotateCw,
} from "lucide-react";

interface FileQueueListProps {
  files: ProcessedFileItem[];
  onReprocess: (fileId: string) => void;
  onDownload: (file: ProcessedFileItem) => void;
  onDownloadAll: () => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function statusDescription(file: ProcessedFileItem): string {
  switch (file.status) {
    case "queued":
      return "Queued";
    case "reading":
      return file.totalPages
        ? `Reading (page ${file.currentPage ?? 1} of ${file.totalPages})`
        : "Reading PDF";
    case "ocr":
      return `OCR (page ${file.currentPage ?? 1} of ${file.totalPages ?? "?"})`;
    case "done": {
      const modes = Object.values(file.pageModes ?? {});
      const hasOcr = modes.includes("ocr");
      const hasText = modes.includes("text");
      const modeText =
        hasOcr && hasText ? "Text + OCR" : hasOcr ? "OCR" : "Text";
      return `Done (${file.totalPages ?? 1}p · ${modeText})`;
    }
    case "failed":
      return "Failed";
  }
}

export function FileQueueList({
  files,
  onReprocess,
  onDownload,
  onDownloadAll,
}: FileQueueListProps) {
  if (files.length === 0) return null;

  return (
    <div className="mt-4 space-y-2" aria-label="Uploaded files queue">
      <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-[#5A6472]">
        <span>Processing Queue ({files.length})</span>
        {files.filter((f) => f.fileStored !== false).length > 1 && (
          <button
            type="button"
            onClick={onDownloadAll}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[#DDD6C7] bg-white px-3 py-1.5 text-xs font-medium normal-case text-[#0B1F3A] hover:border-[#C9A24B]"
          >
            <Archive className="h-3.5 w-3.5" />
            <span>Download all (ZIP)</span>
          </button>
        )}
      </div>
      <ul className="divide-y divide-[#EBE5D8] rounded-xl border border-[#DDD6C7] bg-white">
        {files.map((file) => {
          const isBusy =
            file.status === "queued" ||
            file.status === "reading" ||
            file.status === "ocr";
          const progressPct =
            file.totalPages && file.currentPage
              ? Math.round((file.currentPage / file.totalPages) * 100)
              : 0;

          return (
            <li key={file.id} className="px-4 py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  {file.status === "queued" && (
                    <Clock className="h-4 w-4 shrink-0 text-[#6B7280]" />
                  )}
                  {(file.status === "reading" || file.status === "ocr") && (
                    <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[#C9A24B]" />
                  )}
                  {file.status === "done" && (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-[#166534]" />
                  )}
                  {file.status === "failed" && (
                    <AlertCircle className="h-4 w-4 shrink-0 text-[#991B1B]" />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-[#0B1F3A]">
                      {file.fileName}
                    </p>
                    <p className="text-xs text-[#5A6472]">
                      {formatBytes(file.fileSize)} · {statusDescription(file)}
                    </p>
                  </div>
                </div>

                <DownloadSourceButton
                  fileName={file.fileName}
                  available={file.fileStored !== false}
                  onDownload={() => onDownload(file)}
                  className="min-h-9 min-w-9 border border-[#DDD6C7]"
                />

                {(file.status === "done" || file.status === "failed") && (
                  <button
                    type="button"
                    onClick={() => onReprocess(file.id)}
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[#DDD6C7] bg-[#F5F1E8] px-3 py-1.5 text-xs font-medium text-[#0B1F3A] hover:border-[#C9A24B] hover:bg-[#EFE8D8]"
                    title={`Re-process ${file.fileName}`}
                  >
                    <RotateCw className="h-3.5 w-3.5" />
                    <span>Re-process</span>
                  </button>
                )}
              </div>

              {isBusy && file.totalPages && file.totalPages > 0 && (
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#EFE9DC]">
                  <div
                    className="h-full bg-[#C9A24B] transition-all duration-200"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              )}

              {file.warning && (
                <p className="mt-1.5 flex items-center gap-1.5 text-xs text-[#92400E]">
                  <FileWarning className="h-3.5 w-3.5 shrink-0" />
                  <span>{file.warning}</span>
                </p>
              )}

              {file.error && (
                <p className="mt-1.5 text-xs font-medium text-[#991B1B]">
                  {file.error}
                </p>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

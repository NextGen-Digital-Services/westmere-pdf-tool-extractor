"use client";

import { Scissors } from "lucide-react";
import { CertificateRecord } from "@/types/certificate";

interface DownloadPagesButtonProps {
  record: CertificateRecord;
  onDownload: () => void;
  className?: string;
}

export function DownloadPagesButton({
  record,
  onDownload,
  className = "p-2",
}: DownloadPagesButtonProps) {
  const last = record.pageEndNumber ?? record.pageNumber;
  const range =
    last > record.pageNumber ? `pages ${record.pageNumber}-${last}` : `page ${record.pageNumber}`;
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onDownload();
      }}
      title={`Download this certificate only (${range})`}
      aria-label={`Download this certificate only (${range} of ${record.fileName})`}
      className={`inline-flex items-center justify-center rounded-lg text-[#0B1F3A] hover:bg-[#EFE9DC] ${className}`}
    >
      <Scissors className="h-4 w-4" />
    </button>
  );
}

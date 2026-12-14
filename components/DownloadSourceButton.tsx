"use client";

import { Download } from "lucide-react";
import { FILE_UNAVAILABLE_MESSAGE } from "@/lib/download";

interface DownloadSourceButtonProps {
  fileName: string;
  available: boolean;
  onDownload: () => void;
  className?: string;
}

export function DownloadSourceButton({
  fileName,
  available,
  onDownload,
  className = "p-2",
}: DownloadSourceButtonProps) {
  const title = available ? "Download source PDF" : FILE_UNAVAILABLE_MESSAGE;
  return (
    // The wrapper keeps the tooltip working when the button is disabled.
    <span title={title} className="inline-flex" onClick={(e) => e.stopPropagation()}>
      <button
        type="button"
        disabled={!available}
        onClick={onDownload}
        aria-label={available ? `Download source PDF ${fileName}` : title}
        className={`inline-flex items-center justify-center rounded-lg text-[#0B1F3A] hover:bg-[#EFE9DC] disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:bg-transparent ${className}`}
      >
        <Download className="h-4 w-4" />
      </button>
    </span>
  );
}

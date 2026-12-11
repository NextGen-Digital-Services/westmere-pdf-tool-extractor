"use client";

import { Download, FileText, Table as TableIcon } from "lucide-react";
import { exportAsXlsx } from "@/lib/exporters";
import { CertificateRecord, ViewMode } from "@/types/certificate";

interface MobileActionBarProps {
  records: CertificateRecord[];
  viewMode: ViewMode;
  onViewModeChange: (v: ViewMode) => void;
}

export function MobileActionBar({
  records,
  viewMode,
  onViewModeChange,
}: MobileActionBarProps) {
  if (records.length === 0) return null;

  return (
    <div className="fixed inset-x-0 bottom-0 z-40 border-t border-[#DDD6C7] bg-white px-4 py-2.5 shadow-lg md:hidden">
      <div className="flex items-center justify-between gap-2">
        <div className="inline-flex rounded-lg border border-[#DDD6C7] bg-[#F5F1E8] p-0.5">
          <button
            type="button"
            onClick={() => onViewModeChange("table")}
            className={`inline-flex min-h-9 items-center gap-1.5 rounded-md px-3 text-xs font-semibold ${
              viewMode === "table"
                ? "bg-[#0B1F3A] text-white"
                : "text-[#4A5565]"
            }`}
          >
            <TableIcon className="h-3.5 w-3.5" />
            <span>Table</span>
          </button>
          <button
            type="button"
            onClick={() => onViewModeChange("text")}
            className={`inline-flex min-h-9 items-center gap-1.5 rounded-md px-3 text-xs font-semibold ${
              viewMode === "text"
                ? "bg-[#0B1F3A] text-white"
                : "text-[#4A5565]"
            }`}
          >
            <FileText className="h-3.5 w-3.5" />
            <span>Text</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => exportAsXlsx(records)}
          className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-[#0B1F3A] px-4 text-xs font-semibold text-white"
        >
          <Download className="h-3.5 w-3.5 text-[#C9A24B]" />
          <span>Export Excel</span>
        </button>
      </div>
    </div>
  );
}

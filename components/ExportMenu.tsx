"use client";

import { useState } from "react";
import { Download, FileSpreadsheet, FileText, Table as TableIcon } from "lucide-react";
import {
  exportAsCsv,
  exportAsJson,
  exportAsTxt,
  exportAsXlsx,
} from "@/lib/exporters";
import { CertificateRecord } from "@/types/certificate";

interface ExportMenuProps {
  records: CertificateRecord[];
}

export function ExportMenu({ records }: ExportMenuProps) {
  const [open, setOpen] = useState(false);

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        disabled={records.length === 0}
        aria-expanded={open}
        className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-[#0B1F3A] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#132C4E] disabled:opacity-50"
      >
        <Download className="h-3.5 w-3.5 text-[#C9A24B]" />
        <span>Export</span>
      </button>

      {open && (
        <div
          onMouseLeave={() => setOpen(false)}
          className="absolute right-0 z-30 mt-1.5 w-48 rounded-xl border border-[#DDD6C7] bg-white p-1.5 shadow-lg"
        >
          <button
            type="button"
            onClick={() => {
              exportAsXlsx(records);
              setOpen(false);
            }}
            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium text-[#132238] hover:bg-[#F5F1E8]"
          >
            <FileSpreadsheet className="h-4 w-4 text-[#166534]" />
            <span>Excel (.xlsx)</span>
          </button>
          <button
            type="button"
            onClick={() => {
              exportAsCsv(records);
              setOpen(false);
            }}
            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium text-[#132238] hover:bg-[#F5F1E8]"
          >
            <TableIcon className="h-4 w-4 text-[#0B1F3A]" />
            <span>CSV (UTF-8 BOM)</span>
          </button>
          <button
            type="button"
            onClick={() => {
              exportAsJson(records);
              setOpen(false);
            }}
            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium text-[#132238] hover:bg-[#F5F1E8]"
          >
            <FileText className="h-4 w-4 text-[#A8832E]" />
            <span>JSON (.json)</span>
          </button>
          <button
            type="button"
            onClick={() => {
              exportAsTxt(records);
              setOpen(false);
            }}
            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium text-[#132238] hover:bg-[#F5F1E8]"
          >
            <FileText className="h-4 w-4 text-[#5A6472]" />
            <span>Plain Text (.txt)</span>
          </button>
        </div>
      )}
    </div>
  );
}

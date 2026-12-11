"use client";

import { useState } from "react";
import { Check, Copy, Download } from "lucide-react";
import {
  exportAsTxt,
  formatAllRecordsAsText,
  formatRecordAsText,
} from "@/lib/exporters";
import { CertificateRecord } from "@/types/certificate";

interface ResultsTextViewProps {
  records: CertificateRecord[];
  onSelectRecord: (record: CertificateRecord) => void;
}

export function ResultsTextView({
  records,
  onSelectRecord,
}: ResultsTextViewProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1600);
    } catch {
      // Clipboard fallback ignored if blocked
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#DDD6C7] bg-white px-4 py-3">
        <p className="text-xs font-semibold uppercase tracking-wider text-[#5A6472]">
          Plain Text View ({records.length} record{records.length === 1 ? "" : "s"})
        </p>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => handleCopy("all", formatAllRecordsAsText(records))}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[#DDD6C7] bg-[#FAF8F4] px-3 py-1.5 text-xs font-semibold text-[#0B1F3A] hover:border-[#C9A24B]"
          >
            {copiedId === "all" ? (
              <Check className="h-3.5 w-3.5 text-[#166534]" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            <span>{copiedId === "all" ? "Copied all" : "Copy all"}</span>
          </button>
          <button
            type="button"
            onClick={() => exportAsTxt(records)}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-[#0B1F3A] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#132C4E]"
          >
            <Download className="h-3.5 w-3.5 text-[#C9A24B]" />
            <span>Download .txt</span>
          </button>
        </div>
      </div>

      <div className="rounded-xl border border-[#DDD6C7] bg-white divide-y divide-[#EBE5D8]">
        {records.map((rec) => {
          const textBlock = formatRecordAsText(rec);
          return (
            <div key={rec.id} className="p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3">
              <pre
                onClick={() => onSelectRecord(rec)}
                className="cursor-pointer whitespace-pre-wrap font-mono text-xs sm:text-sm text-[#132238] leading-relaxed flex-1 hover:text-[#0B1F3A]"
              >
                {textBlock}
              </pre>
              <button
                type="button"
                onClick={() => handleCopy(rec.id, textBlock)}
                className="inline-flex min-h-9 shrink-0 items-center gap-1.5 self-start rounded-lg border border-[#DDD6C7] bg-[#FAF8F4] px-3 py-1.5 text-xs font-medium text-[#0B1F3A] hover:border-[#C9A24B]"
              >
                {copiedId === rec.id ? (
                  <Check className="h-3.5 w-3.5 text-[#166534]" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                <span>{copiedId === rec.id ? "Copied" : "Copy"}</span>
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

"use client";

import { FileText, Search, Table as TableIcon, Trash2 } from "lucide-react";
import {
  CertificateRecord,
  StatusFilter,
  ViewMode,
} from "@/types/certificate";
import { ExportMenu } from "./ExportMenu";

interface ResultsToolbarProps {
  records: CertificateRecord[];
  searchQuery: string;
  onSearchChange: (q: string) => void;
  statusFilter: StatusFilter;
  onStatusFilterChange: (s: StatusFilter) => void;
  viewMode: ViewMode;
  onViewModeChange: (v: ViewMode) => void;
  onRequestClearAll: () => void;
}

const STATUS_OPTIONS: StatusFilter[] = [
  "all",
  "Valid",
  "Expiring Soon",
  "Expired",
  "No Expiry",
  "Unknown",
  "review",
];

export function ResultsToolbar({
  records,
  searchQuery,
  onSearchChange,
  statusFilter,
  onStatusFilterChange,
  viewMode,
  onViewModeChange,
  onRequestClearAll,
}: ResultsToolbarProps) {
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-[#DDD6C7] bg-white p-3.5 sm:p-4">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row gap-2.5 flex-1">
          <div className="relative flex-1 max-w-md">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5A6472]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search certificate name, number, or file..."
              aria-label="Search extracted certificates"
              className="h-10 w-full rounded-lg border border-[#DDD6C7] bg-[#FAF8F4] pl-9 pr-3 text-sm text-[#132238] placeholder:text-[#7A8390] focus:border-[#0B1F3A] focus:bg-white focus:outline-none"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => onStatusFilterChange(e.target.value as StatusFilter)}
            aria-label="Filter by status"
            className="h-10 rounded-lg border border-[#DDD6C7] bg-[#FAF8F4] px-3 text-sm font-medium text-[#132238] focus:border-[#0B1F3A] focus:bg-white focus:outline-none"
          >
            {STATUS_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {opt === "all" ? "All statuses" : opt === "review" ? "Needs review" : opt}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2">
          <div
            className="inline-flex rounded-lg border border-[#DDD6C7] bg-[#F5F1E8] p-0.5"
            role="group"
            aria-label="Results view mode"
          >
            <button
              type="button"
              onClick={() => onViewModeChange("table")}
              className={`inline-flex min-h-9 items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                viewMode === "table"
                  ? "bg-[#0B1F3A] text-white"
                  : "text-[#4A5565] hover:text-[#0B1F3A]"
              }`}
            >
              <TableIcon className="h-3.5 w-3.5" />
              <span>Table</span>
            </button>
            <button
              type="button"
              onClick={() => onViewModeChange("text")}
              className={`inline-flex min-h-9 items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                viewMode === "text"
                  ? "bg-[#0B1F3A] text-white"
                  : "text-[#4A5565] hover:text-[#0B1F3A]"
              }`}
            >
              <FileText className="h-3.5 w-3.5" />
              <span>Text</span>
            </button>
          </div>

          <ExportMenu records={records} />

          <button
            type="button"
            onClick={onRequestClearAll}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-[#FCA5A5] bg-white px-3 py-2 text-xs font-semibold text-[#991B1B] hover:bg-[#FEE2E2]"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Clear all</span>
          </button>
        </div>
      </div>
    </div>
  );
}

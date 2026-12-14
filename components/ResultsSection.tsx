"use client";

import { FileSearch } from "lucide-react";
import {
  CertificateFieldKey,
  CertificateRecord,
  SortColumn,
  SortDirection,
  StatusFilter,
  ViewMode,
} from "@/types/certificate";
import { ResultsTable } from "./ResultsTable";
import { ResultsTextView } from "./ResultsTextView";
import { ResultsToolbar } from "./ResultsToolbar";

interface ResultsSectionProps {
  hydrated: boolean;
  isProcessing: boolean;
  totalRecords: number;
  filteredRecords: CertificateRecord[];
  searchQuery: string;
  onSearchChange: (q: string) => void;
  statusFilter: StatusFilter;
  onStatusFilterChange: (s: StatusFilter) => void;
  viewMode: ViewMode;
  onViewModeChange: (v: ViewMode) => void;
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
  onRequestClearAll: () => void;
}

export function ResultsSection({
  hydrated,
  isProcessing,
  totalRecords,
  filteredRecords,
  searchQuery,
  onSearchChange,
  statusFilter,
  onStatusFilterChange,
  viewMode,
  onViewModeChange,
  sortColumn,
  sortDirection,
  onSort,
  onEditField,
  onDeleteRecord,
  onSelectRecord,
  onRequestClearAll,
  unavailableFileIds,
  onDownloadSource,
  splittableFileIds,
  onDownloadPages,
}: ResultsSectionProps) {
  if (!hydrated) {
    return (
      <div className="rounded-xl border border-[#DDD6C7] bg-white p-6 space-y-3">
        <div className="h-5 w-48 animate-pulse rounded bg-[#E8E2D5]" />
        <div className="h-10 w-full animate-pulse rounded bg-[#F1ECE1]" />
        <div className="h-10 w-full animate-pulse rounded bg-[#F1ECE1]" />
      </div>
    );
  }

  if (totalRecords === 0 && isProcessing) {
    return (
      <div className="rounded-xl border border-[#DDD6C7] bg-white p-8 text-center space-y-3">
        <div className="mx-auto h-6 w-48 animate-pulse rounded bg-[#E8E2D5]" />
        <div className="mx-auto h-4 w-72 animate-pulse rounded bg-[#F1ECE1]" />
      </div>
    );
  }

  if (totalRecords === 0) {
    return (
      <section
        aria-label="Empty results state"
        className="rounded-2xl border border-[#DDD6C7] bg-white p-8 sm:p-10 text-center"
      >
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[#F5F1E8] text-[#0B1F3A]">
          <FileSearch className="h-6 w-6" aria-hidden="true" />
        </div>
        <h3 className="mt-3 font-serif text-lg font-bold text-[#0B1F3A]">
          No certificates extracted yet
        </h3>
        <p className="mt-1 text-sm text-[#5A6472] max-w-md mx-auto">
          Upload one or more PDF certificates above, or click{" "}
          <span className="font-semibold text-[#0B1F3A]">Try a sample</span>{" "}
          to test text-based, image-scanned, and multi-certificate PDFs right away.
        </p>
      </section>
    );
  }

  return (
    <section aria-label="Extracted certificates" className="space-y-4">
      <ResultsToolbar
        records={filteredRecords}
        searchQuery={searchQuery}
        onSearchChange={onSearchChange}
        statusFilter={statusFilter}
        onStatusFilterChange={onStatusFilterChange}
        viewMode={viewMode}
        onViewModeChange={onViewModeChange}
        onRequestClearAll={onRequestClearAll}
      />

      {filteredRecords.length === 0 ? (
        <div className="rounded-xl border border-[#DDD6C7] bg-white p-8 text-center">
          <p className="font-serif text-base font-bold text-[#0B1F3A]">
            No certificates match your current filter
          </p>
          <p className="mt-1 text-sm text-[#5A6472]">
            Try clearing the search query or choosing &ldquo;All statuses&rdquo;.
          </p>
        </div>
      ) : viewMode === "table" ? (
        <ResultsTable
          records={filteredRecords}
          sortColumn={sortColumn}
          sortDirection={sortDirection}
          onSort={onSort}
          onEditField={onEditField}
          onDeleteRecord={onDeleteRecord}
          unavailableFileIds={unavailableFileIds}
          onDownloadSource={onDownloadSource}
          splittableFileIds={splittableFileIds}
          onDownloadPages={onDownloadPages}
          onSelectRecord={onSelectRecord}
        />
      ) : (
        <ResultsTextView
          records={filteredRecords}
          onSelectRecord={onSelectRecord}
        />
      )}
    </section>
  );
}

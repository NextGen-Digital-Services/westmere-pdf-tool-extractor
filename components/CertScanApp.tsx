"use client";

import { useMemo, useState } from "react";
import { useCertProcessor } from "@/hooks/useCertProcessor";
import { filterAndSortRecords } from "@/lib/recordFilterSort";
import {
  CertificateRecord,
  SortColumn,
  SortDirection,
  StatusFilter,
  ViewMode,
} from "@/types/certificate";
import { ConfirmDialog } from "./ConfirmDialog";
import { MobileActionBar } from "./MobileActionBar";
import { ResultsSection } from "./ResultsSection";
import { SourceViewer } from "./SourceViewer";
import { StatsStrip } from "./StatsStrip";
import { UploadZone } from "./UploadZone";

export function CertScanApp() {
  const {
    files,
    records,
    hydrated,
    uploadNotice,
    setUploadNotice,
    isLoadingSamples,
    enqueueFiles,
    loadSamplePdfs,
    reprocessFile,
    updateRecordField,
    deleteRecord,
    clearAll,
  } = useCertProcessor();

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [viewMode, setViewMode] = useState<ViewMode>("table");
  const [sortColumn, setSortColumn] = useState<SortColumn>("index");
  const [sortDirection, setSortDirection] = useState<SortDirection>("asc");
  const [selectedRecordId, setSelectedRecordId] = useState<string | null>(null);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);

  const handleSort = (col: SortColumn) => {
    if (sortColumn === col) {
      setSortDirection((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortColumn(col);
      setSortDirection("asc");
    }
  };

  const filteredAndSorted = useMemo(
    () =>
      filterAndSortRecords(
        records,
        searchQuery,
        statusFilter,
        sortColumn,
        sortDirection
      ),
    [records, searchQuery, statusFilter, sortColumn, sortDirection]
  );

  const selectedRecord: CertificateRecord | null = useMemo(
    () => records.find((r) => r.id === selectedRecordId) ?? null,
    [records, selectedRecordId]
  );

  const selectedFileItem = useMemo(
    () => files.find((f) => f.id === selectedRecord?.fileId),
    [files, selectedRecord]
  );

  const isProcessing = files.some(
    (f) => f.status === "queued" || f.status === "reading" || f.status === "ocr"
  );

  return (
    <main className="mx-auto w-full max-w-7xl flex-1 px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      <StatsStrip files={files} records={records} hydrated={hydrated} />

      <UploadZone
        files={files}
        uploadNotice={uploadNotice}
        isLoadingSamples={isLoadingSamples}
        onDismissNotice={() => setUploadNotice(null)}
        onFilesSelected={enqueueFiles}
        onLoadSamples={loadSamplePdfs}
        onReprocessFile={reprocessFile}
      />

      <ResultsSection
        hydrated={hydrated}
        isProcessing={isProcessing}
        totalRecords={records.length}
        filteredRecords={filteredAndSorted}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        statusFilter={statusFilter}
        onStatusFilterChange={setStatusFilter}
        viewMode={viewMode}
        onViewModeChange={setViewMode}
        sortColumn={sortColumn}
        sortDirection={sortDirection}
        onSort={handleSort}
        onEditField={updateRecordField}
        onDeleteRecord={deleteRecord}
        onSelectRecord={(rec) => setSelectedRecordId(rec.id)}
        onRequestClearAll={() => setConfirmClearOpen(true)}
      />

      <SourceViewer
        key={selectedRecord?.id ?? "closed"}
        record={selectedRecord}
        fileItem={selectedFileItem}
        onClose={() => setSelectedRecordId(null)}
        onEditField={updateRecordField}
      />

      <MobileActionBar
        records={filteredAndSorted}
        viewMode={viewMode}
        onViewModeChange={setViewMode}
      />

      <ConfirmDialog
        open={confirmClearOpen}
        title="Clear all extracted data?"
        description="This will remove all uploaded PDFs and extracted certificate records from your browser session."
        confirmLabel="Clear all"
        onCancel={() => setConfirmClearOpen(false)}
        onConfirm={() => {
          setConfirmClearOpen(false);
          setSelectedRecordId(null);
          void clearAll();
        }}
      />
    </main>
  );
}

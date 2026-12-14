"use client";

import { useRef, useState } from "react";
import { motion } from "framer-motion";
import { AlertCircle, FileUp, Loader2, Sparkles, Upload, X } from "lucide-react";
import { ProcessedFileItem } from "@/types/certificate";
import { FileQueueList } from "./FileQueueList";

interface UploadZoneProps {
  files: ProcessedFileItem[];
  uploadNotice: string | null;
  isLoadingSamples: boolean;
  onDismissNotice: () => void;
  onFilesSelected: (files: File[]) => void;
  onLoadSamples: () => void;
  onReprocessFile: (fileId: string) => void;
  onDownloadFile: (file: ProcessedFileItem) => void;
  onDownloadAll: () => void;
}

export function UploadZone({
  files,
  uploadNotice,
  isLoadingSamples,
  onDismissNotice,
  onFilesSelected,
  onLoadSamples,
  onReprocessFile,
  onDownloadFile,
  onDownloadAll,
}: UploadZoneProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(e.target.files ?? []);
    if (selected.length > 0) onFilesSelected(selected);
    e.target.value = "";
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const dropped = Array.from(e.dataTransfer.files ?? []);
    if (dropped.length > 0) onFilesSelected(dropped);
  };

  return (
    <section aria-label="Upload PDF certificates">
      <motion.div
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2 }}
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={`rounded-2xl border-2 border-dashed p-6 sm:p-8 text-center transition-colors ${
          isDragging
            ? "border-[#C9A24B] bg-[#FBF7EE]"
            : "border-[#CFC6B4] bg-white hover:border-[#0B1F3A]/50"
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".pdf,application/pdf"
          multiple
          onChange={handleInputChange}
          className="sr-only"
          aria-label="Choose PDF files to extract"
        />

        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[#0B1F3A] text-[#C9A24B]">
          <FileUp className="h-6 w-6" aria-hidden="true" />
        </div>

        <h2 className="mt-3 font-serif text-lg sm:text-xl font-bold text-[#0B1F3A]">
          Drop certificate PDFs here
        </h2>
        <p className="mt-1 text-sm text-[#5A6472] max-w-xl mx-auto">
          Supports text PDFs, scanned image PDFs (automatic OCR), mixed layouts, and multi-certificate files up to 50 MB each.
        </p>

        <div className="mt-5 flex flex-col sm:flex-row items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="w-full sm:w-auto min-h-11 inline-flex items-center justify-center gap-2 rounded-xl bg-[#0B1F3A] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#132C4E] cursor-pointer"
          >
            <Upload className="h-4 w-4 text-[#C9A24B]" />
            <span>Browse PDF Files</span>
          </button>

          <button
            type="button"
            onClick={onLoadSamples}
            disabled={isLoadingSamples}
            className="w-full sm:w-auto min-h-11 inline-flex items-center justify-center gap-2 rounded-xl border border-[#C9A24B] bg-[#FAF5E8] px-5 py-2.5 text-sm font-semibold text-[#0B1F3A] hover:bg-[#F3E9D2] disabled:opacity-60 cursor-pointer"
          >
            {isLoadingSamples ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Sparkles className="h-4 w-4 text-[#A8832E]" />
            )}
            <span>{isLoadingSamples ? "Loading samples..." : "Try a sample"}</span>
          </button>
        </div>
      </motion.div>

      {uploadNotice && (
        <div
          role="alert"
          className="mt-3 flex items-start justify-between gap-3 rounded-xl border border-[#FCD34D] bg-[#FEF3C7] px-4 py-3 text-xs sm:text-sm text-[#92400E]"
        >
          <div className="flex items-start gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{uploadNotice}</span>
          </div>
          <button
            type="button"
            onClick={onDismissNotice}
            aria-label="Dismiss notice"
            className="rounded p-1 hover:bg-[#FDE68A]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <FileQueueList
        files={files}
        onReprocess={onReprocessFile}
        onDownload={onDownloadFile}
        onDownloadAll={onDownloadAll}
      />
    </section>
  );
}

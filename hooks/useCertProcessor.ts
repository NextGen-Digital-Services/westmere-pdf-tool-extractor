"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { MAX_FILE_SIZE_BYTES, SAMPLE_PDF_PATHS } from "@/lib/constants";
import { extractCertificatesFromPages } from "@/lib/fieldExtractor";
import { extractPagesFromPdfBuffer } from "@/lib/pdfProcessor";
import { normalizeEditedDateField } from "@/lib/statusUtils";
import {
  clearAllSessionData,
  loadPdfBuffer,
  loadSessionState,
  savePdfBuffer,
  saveSessionState,
} from "@/lib/storage";
import {
  CertificateFieldKey,
  CertificateRecord,
  ExtractionMode,
  ProcessedFileItem,
} from "@/types/certificate";

interface QueuedJob {
  fileId: string;
  fileName: string;
  buffer: ArrayBuffer;
}

function makeId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function useCertProcessor() {
  const [files, setFiles] = useState<ProcessedFileItem[]>([]);
  const [records, setRecords] = useState<CertificateRecord[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [uploadNotice, setUploadNotice] = useState<string | null>(null);
  const [isLoadingSamples, setIsLoadingSamples] = useState(false);

  const queueRef = useRef<QueuedJob[]>([]);
  const processingRef = useRef(false);
  const filesRef = useRef<ProcessedFileItem[]>([]);

  useEffect(() => {
    filesRef.current = files;
  }, [files]);

  // Restore session from IndexedDB on mount
  useEffect(() => {
    let active = true;
    loadSessionState().then((saved) => {
      if (!active) return;
      if (saved) {
        // Any interrupted in-progress items from prior tab close become failed/re-runnable
        const restoredFiles = saved.files.map((f) =>
          f.status === "queued" || f.status === "reading" || f.status === "ocr"
            ? {
                ...f,
                status: "failed" as const,
                error: "Interrupted before completion. Click Re-process to retry.",
              }
            : f
        );
        setFiles(restoredFiles);
        setRecords(saved.records);
      }
      setHydrated(true);
    });
    return () => {
      active = false;
    };
  }, []);

  // Persist session changes after hydration
  useEffect(() => {
    if (!hydrated) return;
    saveSessionState({ files, records });
  }, [files, records, hydrated]);

  const processNextInQueue = useCallback(async () => {
    if (processingRef.current) return;
    processingRef.current = true;

    try {
      while (queueRef.current.length > 0) {
        const nextJob = queueRef.current.shift();
        if (!nextJob) break;
        const { fileId, fileName, buffer } = nextJob;

        try {
          setFiles((prev) =>
            prev.map((f) =>
              f.id === fileId
                ? { ...f, status: "reading", error: undefined, warning: undefined }
                : f
            )
          );

          const { pages, totalPages, warning } = await extractPagesFromPdfBuffer(
            buffer,
            (prog) => {
              setFiles((prev) =>
                prev.map((f) =>
                  f.id === fileId
                    ? {
                        ...f,
                        status: prog.stage,
                        currentPage: prog.currentPage,
                        totalPages: prog.totalPages,
                      }
                    : f
                )
              );
            }
          );

          const pageModes: Record<number, ExtractionMode> = {};
          for (const p of pages) {
            pageModes[p.pageNumber] = p.mode;
          }

          const extracted = extractCertificatesFromPages(fileId, fileName, pages);

          setRecords((prev) => [
            ...prev.filter((r) => r.fileId !== fileId),
            ...extracted,
          ]);

          setFiles((prev) =>
            prev.map((f) =>
              f.id === fileId
                ? {
                    ...f,
                    status: "done",
                    totalPages,
                    currentPage: totalPages,
                    pageModes,
                    warning,
                  }
                : f
            )
          );
        } catch (err: unknown) {
          const message =
            err instanceof Error ? err.message : "Failed to process PDF.";
          setFiles((prev) =>
            prev.map((f) =>
              f.id === fileId ? { ...f, status: "failed", error: message } : f
            )
          );
        }
      }
    } finally {
      processingRef.current = false;
    }
  }, []);

  const enqueueFiles = useCallback(
    async (incoming: File[]) => {
      if (incoming.length === 0) return;
      setUploadNotice(null);

      const warnings: string[] = [];
      const existingKeys = new Set(
        filesRef.current.map((f) => `${f.fileName.toLowerCase()}::${f.fileSize}`)
      );

      const acceptedItems: ProcessedFileItem[] = [];
      const jobs: QueuedJob[] = [];

      for (const file of incoming) {
        const isPdf =
          file.type === "application/pdf" ||
          file.name.toLowerCase().endsWith(".pdf");
        if (!isPdf) {
          warnings.push(`"${file.name}" was skipped (only PDF files are supported).`);
          continue;
        }
        if (file.size === 0) {
          warnings.push(`"${file.name}" is 0 bytes and was skipped.`);
          continue;
        }
        if (file.size > MAX_FILE_SIZE_BYTES) {
          warnings.push(`"${file.name}" exceeds the 50 MB limit.`);
          continue;
        }

        const key = `${file.name.toLowerCase()}::${file.size}`;
        if (existingKeys.has(key)) {
          warnings.push(`"${file.name}" is already in the list (duplicate skipped).`);
          continue;
        }
        existingKeys.add(key);

        const buffer = await file.arrayBuffer();
        const fileId = makeId("file");
        await savePdfBuffer(fileId, buffer);

        acceptedItems.push({
          id: fileId,
          fileName: file.name,
          fileSize: file.size,
          status: "queued",
          addedAt: Date.now(),
        });
        jobs.push({ fileId, fileName: file.name, buffer });
      }

      if (warnings.length > 0) {
        setUploadNotice(warnings.join(" "));
      }

      if (acceptedItems.length > 0) {
        setFiles((prev) => [...prev, ...acceptedItems]);
        queueRef.current.push(...jobs);
        void processNextInQueue();
      }
    },
    [processNextInQueue]
  );

  const loadSamplePdfs = useCallback(async () => {
    setIsLoadingSamples(true);
    setUploadNotice(null);
    try {
      const fetchedFiles: File[] = [];
      for (const sample of SAMPLE_PDF_PATHS) {
        const res = await fetch(sample.url);
        if (!res.ok) {
          throw new Error(`Could not load sample file ${sample.name}`);
        }
        const blob = await res.blob();
        fetchedFiles.push(
          new File([blob], sample.name, { type: "application/pdf" })
        );
      }
      await enqueueFiles(fetchedFiles);
    } catch (err: unknown) {
      setUploadNotice(
        err instanceof Error ? err.message : "Failed to load sample PDFs."
      );
    } finally {
      setIsLoadingSamples(false);
    }
  }, [enqueueFiles]);

  const reprocessFile = useCallback(
    async (fileId: string) => {
      const target = filesRef.current.find((f) => f.id === fileId);
      if (!target) return;
      const buffer = await loadPdfBuffer(fileId);
      if (!buffer) {
        setFiles((prev) =>
          prev.map((f) =>
            f.id === fileId
              ? {
                  ...f,
                  status: "failed",
                  error: "Original PDF data is no longer in browser storage. Please re-upload.",
                }
              : f
          )
        );
        return;
      }

      setFiles((prev) =>
        prev.map((f) =>
          f.id === fileId
            ? { ...f, status: "queued", error: undefined, warning: undefined }
            : f
        )
      );
      queueRef.current.push({
        fileId,
        fileName: target.fileName,
        buffer,
      });
      void processNextInQueue();
    },
    [processNextInQueue]
  );

  const updateRecordField = useCallback(
    (recordId: string, field: CertificateFieldKey, newValue: string) => {
      setRecords((prev) =>
        prev.map((rec) => {
          if (rec.id !== recordId) return rec;
          const currentField = rec[field];
          if (field === "issuedDate" || field === "expiryDate") {
            return {
              ...rec,
              [field]: normalizeEditedDateField(currentField, newValue),
            };
          }
          const trimmed = newValue.trim();
          return {
            ...rec,
            [field]: {
              ...currentField,
              value: trimmed,
              edited: true,
              originalValue: currentField.originalValue ?? currentField.value,
            },
          };
        })
      );
    },
    []
  );

  const deleteRecord = useCallback((recordId: string) => {
    setRecords((prev) => prev.filter((r) => r.id !== recordId));
  }, []);

  const clearAll = useCallback(async () => {
    queueRef.current = [];
    setFiles([]);
    setRecords([]);
    setUploadNotice(null);
    await clearAllSessionData();
  }, []);

  return {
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
  };
}

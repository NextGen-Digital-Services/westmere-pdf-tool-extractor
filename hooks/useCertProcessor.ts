"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { MAX_FILE_SIZE_BYTES, SAMPLE_PDF_PATHS } from "@/lib/constants";
import {
  downloadAllAsZip,
  downloadPageRange,
  downloadSourcePdf,
  FILE_UNAVAILABLE_MESSAGE,
} from "@/lib/download";
import { warmUpOcr } from "@/lib/pdfProcessor";
import { processPdf } from "@/lib/pipeline";
import { normalizeEditedDateField } from "@/lib/statusUtils";
import {
  clearAllSessionData,
  deletePdf,
  listStoredFileIds,
  loadPdfBuffer,
  loadSessionState,
  savePdfBlob,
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
  const recordsRef = useRef<CertificateRecord[]>([]);

  useEffect(() => {
    filesRef.current = files;
    recordsRef.current = records;
  }, [files, records]);

  // Restore session from IndexedDB on mount
  useEffect(() => {
    let active = true;
    Promise.all([loadSessionState(), listStoredFileIds()]).then(([saved, storedIds]) => {
      if (!active) return;
      if (saved) {
        // Any interrupted in-progress items from prior tab close become failed/re-runnable
        const restoredFiles = saved.files.map((f) => ({
          ...f,
          fileStored: storedIds.has(f.id),
          ...(f.status === "queued" || f.status === "reading" || f.status === "ocr"
            ? {
                status: "failed" as const,
                error: "Interrupted before completion. Click Re-process to retry.",
              }
            : {}),
        }));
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

          const { pages, records: extracted, totalPages, warning } = await processPdf(
            fileId,
            fileName,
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
          const debugPageText: Record<number, string> = {};
          for (const p of pages) {
            pageModes[p.pageNumber] = p.mode;
            debugPageText[p.pageNumber] = p.rawText;
          }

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
                    debugPageText,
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
      const keyOf = (name: string, size: number) => `${name.toLowerCase()}::${size}`;
      const existing = new Map(
        filesRef.current.map((f) => [keyOf(f.fileName, f.fileSize), f])
      );
      const existingKeys = new Set(existing.keys());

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

        const key = keyOf(file.name, file.size);
        const previous = existing.get(key);
        if (previous && previous.fileStored === false) {
          // Uploading again brings back a missing original without losing edits.
          if ((await savePdfBlob(previous.id, file)) === "ok") {
            setFiles((prev) =>
              prev.map((f) => (f.id === previous.id ? { ...f, fileStored: true } : f))
            );
            if (!recordsRef.current.some((r) => r.fileId === previous.id)) {
              jobs.push({
                fileId: previous.id,
                fileName: file.name,
                buffer: await file.arrayBuffer(),
              });
            }
            continue;
          }
        }
        if (existingKeys.has(key)) {
          warnings.push(`"${file.name}" is already in the list (duplicate skipped).`);
          continue;
        }
        existingKeys.add(key);

        const buffer = await file.arrayBuffer();
        const fileId = makeId("file");
        const saved = await savePdfBlob(fileId, file);
        if (saved !== "ok") {
          warnings.push(
            saved === "full"
              ? `Browser storage is full, so the original of "${file.name}" was not kept and cannot be downloaded later. Use Clear all to free space.`
              : `The original of "${file.name}" could not be stored in this browser and cannot be downloaded later.`
          );
        }

        acceptedItems.push({
          id: fileId,
          fileName: file.name,
          fileSize: file.size,
          status: "queued",
          addedAt: Date.now(),
          fileStored: saved === "ok",
        });
        jobs.push({ fileId, fileName: file.name, buffer });
      }

      if (warnings.length > 0) {
        setUploadNotice(warnings.join(" "));
      }

      if (acceptedItems.length > 0) {
        setFiles((prev) => [...prev, ...acceptedItems]);
      }
      if (jobs.length > 0) {
        warmUpOcr();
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
    const target = recordsRef.current.find((r) => r.id === recordId);
    setRecords((prev) => prev.filter((r) => r.id !== recordId));
    if (!target) return;
    const stillUsed = recordsRef.current.some(
      (r) => r.id !== recordId && r.fileId === target.fileId
    );
    if (!stillUsed) {
      void deletePdf(target.fileId);
      setFiles((prev) =>
        prev.map((f) => (f.id === target.fileId ? { ...f, fileStored: false } : f))
      );
    }
  }, []);

  const downloadSource = useCallback(async (fileId: string, fileName: string) => {
    if (await downloadSourcePdf(fileId, fileName)) return;
    setUploadNotice(FILE_UNAVAILABLE_MESSAGE);
    setFiles((prev) =>
      prev.map((f) => (f.id === fileId ? { ...f, fileStored: false } : f))
    );
  }, []);

  const downloadAll = useCallback(async () => {
    const stored = filesRef.current.filter((f) => f.fileStored !== false);
    const missing = await downloadAllAsZip(stored);
    if (missing > 0) {
      setUploadNotice(
        `${missing} original file(s) are no longer available and are not in the ZIP.`
      );
    }
  }, []);

  const downloadPages = useCallback(async (record: CertificateRecord) => {
    const result = await downloadPageRange(
      record.fileId,
      record.fileName,
      record.pageNumber,
      record.pageEndNumber ?? record.pageNumber
    );
    if (result === "missing") setUploadNotice(FILE_UNAVAILABLE_MESSAGE);
    if (result === "failed") {
      setUploadNotice(
        `"${record.fileName}" is protected or damaged and cannot be split. Download the full file instead.`
      );
    }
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
    downloadSource,
    downloadAll,
    downloadPages,
    clearAll,
  };
}

import { extractPageRange } from "./pdfProcessor";
import { loadPdfBlob } from "./storage";
import { createZip } from "./zip";

export const FILE_UNAVAILABLE_MESSAGE = "Original file not available. Please upload again.";

export function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Hands back the original, unchanged PDF. Returns false if it is gone. */
export async function downloadSourcePdf(fileId: string, fileName: string): Promise<boolean> {
  const blob = await loadPdfBlob(fileId);
  if (!blob) return false;
  triggerDownload(blob, fileName);
  return true;
}

/** All stored originals in one ZIP. Returns how many files were missing. */
export async function downloadAllAsZip(
  files: Array<{ id: string; fileName: string }>
): Promise<number> {
  const loaded = await Promise.all(
    files.map(async (f) => ({ name: f.fileName, blob: await loadPdfBlob(f.id) }))
  );
  const available = loaded.filter((f): f is { name: string; blob: Blob } => f.blob !== null);
  if (available.length > 0) {
    triggerDownload(await createZip(available), "certscan-source-files.zip");
  }
  return loaded.length - available.length;
}

/** A new PDF holding only one certificate's pages. The original is untouched. */
export async function downloadPageRange(
  fileId: string,
  fileName: string,
  from: number,
  to: number
): Promise<"ok" | "missing" | "failed"> {
  const blob = await loadPdfBlob(fileId);
  if (!blob) return "missing";
  try {
    const bytes = await extractPageRange(await blob.arrayBuffer(), from, to);
    const stem = fileName.replace(/\.pdf$/i, "");
    const range = from === to ? `p${from}` : `pp${from}-${to}`;
    triggerDownload(
      new Blob([bytes as BlobPart], { type: "application/pdf" }),
      `${stem} (${range}).pdf`
    );
    return "ok";
  } catch {
    // Password-locked or malformed PDFs cannot be rewritten.
    return "failed";
  }
}

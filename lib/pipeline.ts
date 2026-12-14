import { extractCertificatesFromPages, pagesNeedingOcr } from "./fieldExtractor";
import {
  extractPagesFromPdfBuffer,
  ocrGraphicsOnPage,
  PdfProcessProgress,
} from "./pdfProcessor";
import {
  CertificateRecord,
  ExtractedPageContent,
} from "@/types/certificate";

export interface PipelineOutput {
  pages: ExtractedPageContent[];
  records: CertificateRecord[];
  totalPages: number;
  warning?: string;
}

/**
 * Reads a PDF and extracts its certificates. When a text page yields no
 * certificate number or name, the value may be drawn as graphics, so that
 * page is also read with OCR and extraction is run again.
 */
export async function processPdf(
  fileId: string,
  fileName: string,
  buffer: ArrayBuffer,
  onProgress?: (progress: PdfProcessProgress) => void
): Promise<PipelineOutput> {
  const output = await extractPagesFromPdfBuffer(buffer, onProgress);
  const { pages, totalPages } = output;
  let { warning } = output;
  const done = new Set<number>();

  const readGraphics = async (pageNumbers: number[]) => {
    for (const pageNumber of pageNumbers) {
      const page = pages.find((p) => p.pageNumber === pageNumber);
      if (!page || page.mode !== "text" || done.has(pageNumber)) continue;
      done.add(pageNumber);
      onProgress?.({ stage: "ocr", currentPage: pageNumber, totalPages: pages.length });
      const extra = await ocrGraphicsOnPage(buffer, page);
      page.tokens = [...page.tokens, ...extra];
      page.rawText = `${page.rawText}\n[OCR] ${extra.map((t) => t.text).join(" ")}`;
    }
  };
  const extract = () => extractCertificatesFromPages(fileId, fileName, pages);

  let records: CertificateRecord[];
  try {
    await readGraphics(pagesNeedingOcr(pages));
    records = extract();
    const incomplete = records
      .filter((r) => !r.certificateNo.value || !r.certificateName.value)
      .map((r) => r.pageNumber)
      .filter((n) => !done.has(n));
    if (incomplete.length > 0) {
      await readGraphics(incomplete);
      records = extract();
    }
  } catch {
    records = extract();
    const note = "OCR could not run, so text drawn as images was not read. Check your connection and re-process.";
    warning = warning ? `${warning} ${note}` : note;
  }

  return { pages, records, totalPages, warning };
}

import {
  MAX_PAGES_PER_PDF,
  MIN_NATIVE_TEXT_CHARS,
  OCR_RENDER_SCALE,
} from "./constants";
import { preprocessCanvasForOcr } from "./ocrPreprocess";
import { ExtractedPageContent, PageWordToken } from "@/types/certificate";

type PdfJsModule = typeof import("pdfjs-dist");
type TesseractWorker = import("tesseract.js").Worker;

let pdfJsPromise: Promise<PdfJsModule> | null = null;
let ocrWorkerPromise: Promise<TesseractWorker> | null = null;

async function getPdfJs(): Promise<PdfJsModule> {
  if (!pdfJsPromise) {
    pdfJsPromise = import("pdfjs-dist").then((mod) => {
      if (typeof window !== "undefined") {
        mod.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
      }
      return mod;
    });
  }
  return pdfJsPromise;
}

async function getOcrWorker(): Promise<TesseractWorker> {
  if (!ocrWorkerPromise) {
    ocrWorkerPromise = (async () => {
      const { createWorker } = await import("tesseract.js");
      const worker = await createWorker("eng", 1);
      return worker;
    })().catch((err) => {
      ocrWorkerPromise = null;
      throw err;
    });
  }
  return ocrWorkerPromise;
}

/** Starts loading OCR early so the first file that needs it does not wait. */
export function warmUpOcr(): void {
  getOcrWorker().catch(() => {
    // Reported when a page actually needs OCR
  });
}

export async function terminateOcrWorker(): Promise<void> {
  if (ocrWorkerPromise) {
    try {
      const worker = await ocrWorkerPromise;
      await worker.terminate();
    } catch {
      // Ignore cleanup errors
    } finally {
      ocrWorkerPromise = null;
    }
  }
}

export interface PdfProcessProgress {
  stage: "reading" | "ocr";
  currentPage: number;
  totalPages: number;
}

export interface PdfExtractionOutput {
  pages: ExtractedPageContent[];
  totalPages: number;
  warning?: string;
}

function normalizeTextItems(
  pdfjs: PdfJsModule,
  items: Array<unknown>,
  viewport: { width: number; height: number; transform: number[] }
): { rawText: string; tokens: PageWordToken[] } {
  const tokens: PageWordToken[] = [];
  const textParts: string[] = [];

  for (const rawItem of items) {
    const item = rawItem as {
      str?: string;
      transform?: number[];
      width?: number;
      height?: number;
    };
    if (typeof item.str !== "string" || !item.transform) continue;
    const trimmed = item.str.trim();
    if (!trimmed) continue;

    textParts.push(trimmed);

    const tx = pdfjs.Util.transform(viewport.transform, item.transform);
    const fontHeight = Math.max(
      6,
      Math.hypot(tx[2], tx[3]) || item.height || 12
    );
    const boxWidth = Math.max(2, item.width || trimmed.length * fontHeight * 0.5);
    const leftX = tx[4];
    const topY = tx[5] - fontHeight;

    // Split multi-word text items proportionally across horizontal width for tighter boxes
    const words = trimmed.split(/\s+/).filter(Boolean);
    if (words.length <= 1) {
      tokens.push({
        text: trimmed,
        x: Math.max(0, Math.min(1, leftX / viewport.width)),
        y: Math.max(0, Math.min(1, topY / viewport.height)),
        w: Math.max(0.005, Math.min(1, boxWidth / viewport.width)),
        h: Math.max(0.008, Math.min(1, fontHeight / viewport.height)),
        fontSize: fontHeight,
      });
    } else {
      const totalChars = words.reduce((s, w) => s + w.length, 0) + (words.length - 1);
      let cursorChar = 0;
      for (const word of words) {
        const wordStartFrac = cursorChar / Math.max(1, totalChars);
        const wordLenFrac = word.length / Math.max(1, totalChars);
        tokens.push({
          text: word,
          x: Math.max(
            0,
            Math.min(1, (leftX + boxWidth * wordStartFrac) / viewport.width)
          ),
          y: Math.max(0, Math.min(1, topY / viewport.height)),
          w: Math.max(
            0.004,
            Math.min(1, (boxWidth * wordLenFrac) / viewport.width)
          ),
          h: Math.max(0.008, Math.min(1, fontHeight / viewport.height)),
          fontSize: fontHeight,
        });
        cursorChar += word.length + 1;
      }
    }
  }

  return { rawText: textParts.join(" "), tokens };
}

/** Renders one page and reads it with Tesseract, returning positioned words. */
async function recognizePage(
  page: import("pdfjs-dist").PDFPageProxy
): Promise<{ text: string; tokens: PageWordToken[] }> {
  const viewport = page.getViewport({ scale: OCR_RENDER_SCALE });
  const rawCanvas = document.createElement("canvas");
  rawCanvas.width = Math.ceil(viewport.width);
  rawCanvas.height = Math.ceil(viewport.height);
  const rawCtx = rawCanvas.getContext("2d");
  if (!rawCtx) {
    throw new Error("Canvas 2D context is unavailable in this browser.");
  }

  rawCtx.fillStyle = "#ffffff";
  rawCtx.fillRect(0, 0, rawCanvas.width, rawCanvas.height);
  await page.render({ canvas: rawCanvas, canvasContext: rawCtx, viewport }).promise;

  const canvas = preprocessCanvasForOcr(rawCanvas);
  const worker = await getOcrWorker();
  const result = await worker.recognize(canvas, undefined, { blocks: true, text: true });

  const tokens: PageWordToken[] = [];
  for (const block of result.data.blocks ?? []) {
    for (const para of block.paragraphs) {
      for (const line of para.lines) {
        for (const word of line.words) {
          const text = word.text.trim();
          if (!text) continue;
          const { x0, y0, x1, y1 } = word.bbox;
          const height = Math.max(4, y1 - y0);
          tokens.push({
            text,
            x: Math.max(0, Math.min(1, x0 / canvas.width)),
            y: Math.max(0, Math.min(1, y0 / canvas.height)),
            w: Math.max(0.004, Math.min(1, (x1 - x0) / canvas.width)),
            h: Math.max(0.008, Math.min(1, height / canvas.height)),
            fontSize: height / OCR_RENDER_SCALE,
            ocrConfidence: word.confidence,
          });
        }
      }
    }
  }

  // Release canvas memory
  rawCanvas.width = 0;
  rawCanvas.height = 0;
  canvas.width = 0;
  canvas.height = 0;
  return { text: result.data.text || "", tokens };
}

/**
 * OCR for the parts of a text page that are drawn as graphics (stamped numbers,
 * header images). Returns only words that do not overlap the text layer.
 */
export async function ocrGraphicsOnPage(
  buffer: ArrayBuffer,
  page: ExtractedPageContent
): Promise<PageWordToken[]> {
  const pdfjs = await getPdfJs();
  const loadingTask = pdfjs.getDocument({
    data: new Uint8Array(buffer.slice(0)),
    useSystemFonts: true,
  });
  const pdfDoc = await loadingTask.promise;
  try {
    const { tokens } = await recognizePage(await pdfDoc.getPage(page.pageNumber));
    return tokens
      .filter(
        (o) =>
          !page.tokens.some(
            (t) =>
              o.x + o.w / 2 >= t.x &&
              o.x + o.w / 2 <= t.x + t.w &&
              o.y + o.h / 2 >= t.y - 0.003 &&
              o.y + o.h / 2 <= t.y + t.h + 0.003
          )
      )
      .map((o) => ({ ...o, ocr: true }));
  } finally {
    await pdfDoc.cleanup();
    await loadingTask.destroy();
  }
}

export async function extractPagesFromPdfBuffer(
  buffer: ArrayBuffer,
  onProgress?: (progress: PdfProcessProgress) => void
): Promise<PdfExtractionOutput> {
  if (buffer.byteLength === 0) {
    throw new Error("The uploaded file is empty (0 bytes).");
  }

  const pdfjs = await getPdfJs();
  let loadingTask: import("pdfjs-dist").PDFDocumentLoadingTask;
  let pdfDoc: import("pdfjs-dist").PDFDocumentProxy;

  try {
    loadingTask = pdfjs.getDocument({
      data: new Uint8Array(buffer.slice(0)),
      useSystemFonts: true,
    });
    pdfDoc = await loadingTask.promise;
  } catch (err: unknown) {
    const errorObj = err as { name?: string; message?: string };
    if (errorObj?.name === "PasswordException") {
      throw new Error(
        "This PDF is password-protected. Please remove the password and upload again."
      );
    }
    throw new Error(
      "Could not open this PDF. The file may be corrupted or in an unsupported format."
    );
  }

  try {
    const totalPages = pdfDoc.numPages;
    if (totalPages === 0) {
      throw new Error("This PDF contains 0 pages.");
    }

    const pagesToProcess = Math.min(totalPages, MAX_PAGES_PER_PDF);
    const warning =
      totalPages > MAX_PAGES_PER_PDF
        ? `Processed first ${MAX_PAGES_PER_PDF} of ${totalPages} pages (page cap applied for browser stability).`
        : undefined;

    const pages: ExtractedPageContent[] = [];

    for (let pageNum = 1; pageNum <= pagesToProcess; pageNum++) {
      onProgress?.({
        stage: "reading",
        currentPage: pageNum,
        totalPages: pagesToProcess,
      });

      const page = await pdfDoc.getPage(pageNum);
      const viewport = page.getViewport({ scale: 1.0 });
      const textContent = await page.getTextContent();
      const { rawText, tokens } = normalizeTextItems(
        pdfjs,
        textContent.items,
        viewport
      );

      const meaningfulChars = rawText.replace(/\s+/g, "").length;
      if (meaningfulChars >= MIN_NATIVE_TEXT_CHARS) {
        pages.push({
          pageNumber: pageNum,
          mode: "text",
          width: viewport.width,
          height: viewport.height,
          rawText,
          tokens,
        });
        page.cleanup();
        continue;
      }

      // Automatic OCR fallback for scanned / image-only pages
      onProgress?.({
        stage: "ocr",
        currentPage: pageNum,
        totalPages: pagesToProcess,
      });

      const ocr = await recognizePage(page);

      pages.push({
        pageNumber: pageNum,
        mode: "ocr",
        width: viewport.width,
        height: viewport.height,
        rawText: ocr.text,
        tokens: ocr.tokens,
      });

      page.cleanup();
    }

    return { pages, totalPages, warning };
  } finally {
    await pdfDoc.cleanup();
    await loadingTask.destroy();
  }
}

export async function renderPdfPageToCanvas(
  buffer: ArrayBuffer,
  pageNumber: number,
  targetScale: number,
  canvas: HTMLCanvasElement
): Promise<{ numPages: number; pageWidth: number; pageHeight: number }> {
  const pdfjs = await getPdfJs();
  const loadingTask = pdfjs.getDocument({
    data: new Uint8Array(buffer.slice(0)),
    useSystemFonts: true,
  });
  const pdfDoc = await loadingTask.promise;

  try {
    const safePage = Math.max(1, Math.min(pageNumber, pdfDoc.numPages));
    const page = await pdfDoc.getPage(safePage);
    const viewport = page.getViewport({ scale: targetScale });

    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Could not acquire canvas context.");
    }

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    await page.render({
      canvas,
      canvasContext: ctx,
      viewport,
    }).promise;

    page.cleanup();
    return {
      numPages: pdfDoc.numPages,
      pageWidth: viewport.width,
      pageHeight: viewport.height,
    };
  } finally {
    await pdfDoc.cleanup();
    await loadingTask.destroy();
  }
}

/**
 * Builds a new PDF holding only pages `from` to `to` (1-based). PDF.js is used
 * because issuers often encrypt certificates to restrict editing.
 */
export async function extractPageRange(
  buffer: ArrayBuffer,
  from: number,
  to: number
): Promise<Uint8Array> {
  const pdfjs = await getPdfJs();
  const loadingTask = pdfjs.getDocument({ data: new Uint8Array(buffer.slice(0)) });
  const pdfDoc = await loadingTask.promise;
  try {
    const bytes = await pdfDoc.extractPages([
      { document: null, includePages: [[from - 1, to - 1]] },
    ]);
    if (!bytes) throw new Error("Could not extract these pages.");
    return bytes;
  } finally {
    await loadingTask.destroy();
  }
}

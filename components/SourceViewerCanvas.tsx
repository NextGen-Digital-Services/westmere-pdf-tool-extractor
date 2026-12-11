"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { renderPdfPageToCanvas } from "@/lib/pdfProcessor";
import { loadPdfBuffer } from "@/lib/storage";
import { CertificateFieldKey, NormalizedBox } from "@/types/certificate";

export interface FieldHighlight {
  key: CertificateFieldKey;
  label: string;
  box?: NormalizedBox;
}

interface SourceViewerCanvasProps {
  fileId: string;
  pageNumber: number;
  zoom: number;
  fitWidthTrigger: number;
  highlights: FieldHighlight[];
  activeField: CertificateFieldKey | null;
  onTotalPagesKnown: (numPages: number) => void;
}

export function SourceViewerCanvas({
  fileId,
  pageNumber,
  zoom,
  fitWidthTrigger,
  highlights,
  activeField,
  onTotalPagesKnown,
}: SourceViewerCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dims, setDims] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  const [fitScale, setFitScale] = useState<number>(1);

  useEffect(() => {
    let cancelled = false;

    async function render() {
      setLoading(true);
      setError(null);
      try {
        const buffer = await loadPdfBuffer(fileId);
        if (!buffer) {
          throw new Error("PDF data is unavailable in browser storage.");
        }
        const canvas = canvasRef.current;
        if (!canvas) return;

        // Compute responsive scale from container width on fitWidthTrigger or first render
        let effectiveScale = zoom;
        if (fitWidthTrigger > 0 && containerRef.current) {
          const probeCanvas = document.createElement("canvas");
          const base = await renderPdfPageToCanvas(buffer, pageNumber, 1.0, probeCanvas);
          if (cancelled) return;
          const availW = Math.max(260, containerRef.current.clientWidth - 24);
          const computedFit = Math.min(2.2, Math.max(0.45, availW / base.pageWidth));
          setFitScale(computedFit);
          effectiveScale = computedFit * zoom;
        } else {
          effectiveScale = fitScale * zoom;
        }

        const result = await renderPdfPageToCanvas(
          buffer,
          pageNumber,
          effectiveScale,
          canvas
        );
        if (cancelled) return;
        onTotalPagesKnown(result.numPages);
        setDims({ w: result.pageWidth, h: result.pageHeight });
      } catch (err: unknown) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Could not render page.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void render();
    return () => {
      cancelled = true;
    };
  }, [fileId, pageNumber, zoom, fitWidthTrigger, fitScale, onTotalPagesKnown]);

  const pageHighlights = highlights.filter(
    (h) => h.box && h.box.pageNumber === pageNumber
  );

  return (
    <div
      ref={containerRef}
      className="relative flex-1 overflow-auto bg-[#E4DEC9] p-3 flex justify-center items-start"
    >
      {loading && (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-[#E4DEC9]/75">
          <div className="flex items-center gap-2 rounded-lg bg-[#0B1F3A] px-3 py-2 text-xs font-medium text-white shadow">
            <Loader2 className="h-4 w-4 animate-spin text-[#C9A24B]" />
            <span>Rendering page {pageNumber}...</span>
          </div>
        </div>
      )}

      {error ? (
        <div className="my-12 rounded-xl border border-[#FCA5A5] bg-[#FEE2E2] px-4 py-3 text-sm text-[#991B1B]">
          {error}
        </div>
      ) : (
        <div
          className="relative shadow-md bg-white shrink-0"
          style={{ width: dims.w || "auto", height: dims.h || "auto" }}
        >
          <canvas ref={canvasRef} className="block" />
          {dims.w > 0 &&
            pageHighlights.map((item) => {
              const b = item.box!;
              const isSelected = activeField === item.key;
              return (
                <div
                  key={item.key}
                  title={item.label}
                  style={{
                    left: `${b.x * 100}%`,
                    top: `${b.y * 100}%`,
                    width: `${b.w * 100}%`,
                    height: `${b.h * 100}%`,
                  }}
                  className={`pointer-events-none absolute rounded-xs transition-all ${
                    isSelected
                      ? "border-2 border-[#0B1F3A] bg-[#C9A24B]/35 ring-2 ring-[#C9A24B]"
                      : "border border-[#C9A24B] bg-[#C9A24B]/20"
                  }`}
                />
              );
            })}
        </div>
      )}
    </div>
  );
}

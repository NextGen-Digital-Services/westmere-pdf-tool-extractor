"use client";

import {
  ChevronLeft,
  ChevronRight,
  Maximize2,
  ZoomIn,
  ZoomOut,
} from "lucide-react";

interface SourceViewerControlsProps {
  pageNumber: number;
  totalPages: number;
  zoom: number;
  onPrevPage: () => void;
  onNextPage: () => void;
  onZoomOut: () => void;
  onZoomIn: () => void;
  onFitWidth: () => void;
}

export function SourceViewerControls({
  pageNumber,
  totalPages,
  zoom,
  onPrevPage,
  onNextPage,
  onZoomOut,
  onZoomIn,
  onFitWidth,
}: SourceViewerControlsProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DDD6C7] bg-[#FAF8F4] px-3 py-2">
      <div className="flex items-center gap-1">
        <button
          type="button"
          disabled={pageNumber <= 1}
          onClick={onPrevPage}
          aria-label="Previous page"
          className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-[#DDD6C7] bg-white px-2.5 text-xs font-medium text-[#0B1F3A] disabled:opacity-40"
        >
          <ChevronLeft className="h-4 w-4" />
          <span className="hidden sm:inline">Prev</span>
        </button>
        <span className="px-2 text-xs font-semibold text-[#132238] tabular-nums">
          {pageNumber} / {totalPages}
        </span>
        <button
          type="button"
          disabled={pageNumber >= totalPages}
          onClick={onNextPage}
          aria-label="Next page"
          className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-[#DDD6C7] bg-white px-2.5 text-xs font-medium text-[#0B1F3A] disabled:opacity-40"
        >
          <span className="hidden sm:inline">Next</span>
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>

      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={onZoomOut}
          aria-label="Zoom out"
          className="inline-flex min-h-9 min-w-9 items-center justify-center rounded-lg border border-[#DDD6C7] bg-white text-[#0B1F3A]"
        >
          <ZoomOut className="h-4 w-4" />
        </button>
        <span className="w-12 text-center text-xs font-semibold tabular-nums">
          {Math.round(zoom * 100)}%
        </span>
        <button
          type="button"
          onClick={onZoomIn}
          aria-label="Zoom in"
          className="inline-flex min-h-9 min-w-9 items-center justify-center rounded-lg border border-[#DDD6C7] bg-white text-[#0B1F3A]"
        >
          <ZoomIn className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={onFitWidth}
          aria-label="Fit to width"
          className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-[#DDD6C7] bg-white px-2.5 text-xs font-medium text-[#0B1F3A]"
        >
          <Maximize2 className="h-3.5 w-3.5" />
          <span>Fit</span>
        </button>
      </div>
    </div>
  );
}

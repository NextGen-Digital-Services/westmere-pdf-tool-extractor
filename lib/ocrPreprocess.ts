/**
 * Applies lightweight grayscale and contrast enhancement on a rendered PDF page canvas
 * to improve Tesseract OCR accuracy on scans and camera photos.
 */
export function preprocessCanvasForOcr(sourceCanvas: HTMLCanvasElement): HTMLCanvasElement {
  const width = sourceCanvas.width;
  const height = sourceCanvas.height;
  const output = document.createElement("canvas");
  output.width = width;
  output.height = height;

  const ctx = output.getContext("2d");
  if (!ctx) return sourceCanvas;

  ctx.drawImage(sourceCanvas, 0, 0);
  const imageData = ctx.getImageData(0, 0, width, height);
  const data = imageData.data;

  // Light contrast boost (~1.12) around mid-tone 128 to sharpen text without clipping anti-aliased serifs
  const contrast = 1.12;
  const intercept = 128 * (1 - contrast);

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const gray = 0.299 * r + 0.587 * g + 0.114 * b;
    let adjusted = gray * contrast + intercept;
    if (adjusted < 0) adjusted = 0;
    else if (adjusted > 255) adjusted = 255;

    data[i] = adjusted;
    data[i + 1] = adjusted;
    data[i + 2] = adjusted;
  }

  ctx.putImageData(imageData, 0, 0);
  return output;
}

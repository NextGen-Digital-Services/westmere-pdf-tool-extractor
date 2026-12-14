import { NormalizedBox, PageWordToken } from "@/types/certificate";

export interface VisualSegment {
  text: string;
  x: number;
  y: number;
  w: number;
  h: number;
  fontSize: number;
  tokens: PageWordToken[];
}

export interface VisualLine extends VisualSegment {
  segments: VisualSegment[];
}

// CJK ideographs, CJK punctuation and full-width forms. Output is clean English.
const CJK = /[⺀-鿿豈-﫿＀-￯]/g;

export function mergeBoxes(
  tokens: PageWordToken[],
  pageNumber: number
): NormalizedBox | undefined {
  if (tokens.length === 0) return undefined;
  const minX = Math.min(...tokens.map((t) => t.x));
  const minY = Math.min(...tokens.map((t) => t.y));
  const maxX = Math.max(...tokens.map((t) => t.x + t.w));
  const maxY = Math.max(...tokens.map((t) => t.y + t.h));
  return {
    pageNumber,
    x: Math.max(0, minX - 0.004),
    y: Math.max(0, minY - 0.004),
    w: Math.min(1, maxX - minX + 0.008),
    h: Math.min(1, maxY - minY + 0.008),
  };
}

function cleanTokens(tokens: PageWordToken[]): PageWordToken[] {
  const cleaned: PageWordToken[] = [];
  for (const token of tokens) {
    const text = token.text.replace(CJK, " ").replace(/\s+/g, " ").trim();
    if (!text) continue;
    // Table borders, leftover brackets from removed Chinese text, etc.
    if (/^[|│┃┆┇┊┋—–_=~•·`°()（）\[\]《》、。,]+$/.test(text)) continue;
    if (/^[^A-Za-z0-9:]+$/.test(text) && token.h > 0.045) continue;
    cleaned.push(text === token.text ? token : { ...token, text });
  }
  return cleaned;
}

function makeSegment(tokens: PageWordToken[]): VisualSegment {
  const minX = Math.min(...tokens.map((t) => t.x));
  const minY = Math.min(...tokens.map((t) => t.y));
  const maxX = Math.max(...tokens.map((t) => t.x + t.w));
  const maxY = Math.max(...tokens.map((t) => t.y + t.h));

  let text = "";
  tokens.forEach((token, i) => {
    if (i > 0) {
      const prev = tokens[i - 1];
      if (token.x - (prev.x + prev.w) > 0.0025) text += " ";
    }
    text += token.text;
  });

  return {
    text: text.replace(/\s+/g, " ").trim(),
    x: minX,
    y: minY,
    w: maxX - minX,
    h: maxY - minY,
    fontSize: tokens.reduce((s, t) => s + (t.fontSize || 12), 0) / tokens.length,
    tokens,
  };
}

/** Groups positioned words into visual rows, and rows into table-cell segments. */
export function buildVisualLines(tokens: PageWordToken[]): VisualLine[] {
  const sorted = cleanTokens(tokens).sort((a, b) => a.y - b.y || a.x - b.x);
  const rows: PageWordToken[][] = [];

  for (const token of sorted) {
    const centerY = token.y + token.h * 0.5;
    let placed = false;
    for (let i = rows.length - 1; i >= 0; i--) {
      const row = rows[i];
      const rowCenter = row.reduce((s, r) => s + r.y + r.h * 0.5, 0) / row.length;
      const rowHeight = row.reduce((s, r) => s + (r.h || 0.015), 0) / row.length;
      const tolerance = Math.max(0.006, 0.6 * Math.min(rowHeight, token.h || 0.015));
      if (Math.abs(centerY - rowCenter) <= tolerance) {
        row.push(token);
        placed = true;
        break;
      }
      if (centerY - rowCenter > 0.05) break;
    }
    if (!placed) rows.push([token]);
  }

  return rows
    .map((row) => {
      row.sort((a, b) => a.x - b.x);
      const groups: PageWordToken[][] = [[row[0]]];
      for (let i = 1; i < row.length; i++) {
        const prev = row[i - 1];
        if (row[i].x - (prev.x + prev.w) > 0.042) groups.push([row[i]]);
        else groups[groups.length - 1].push(row[i]);
      }
      const segments = groups.map(makeSegment);
      return {
        ...makeSegment(row),
        text: segments.map((s) => s.text).join("   "),
        segments,
      };
    })
    .sort((a, b) => a.y - b.y);
}

/** Tightest run of tokens covering `target`, used for highlight boxes. */
export function findTokens(tokens: PageWordToken[], target: string): PageWordToken[] {
  const wanted = target.replace(/\s+/g, "").toLowerCase();
  if (!wanted) return tokens;
  let best: PageWordToken[] | null = null;
  for (let start = 0; start < tokens.length; start++) {
    let acc = "";
    for (let end = start; end < tokens.length; end++) {
      acc += tokens[end].text.replace(/\s+/g, "").toLowerCase();
      if (acc.includes(wanted)) {
        const run = tokens.slice(start, end + 1);
        if (!best || run.length < best.length) best = run;
        break;
      }
    }
  }
  return best ?? tokens;
}

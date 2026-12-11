import { findDatesInText, parseFlexibleDate } from "./dateParser";
import {
  CertificateRecord,
  ConfidenceLevel,
  ExtractedField,
  ExtractedPageContent,
  NormalizedBox,
  PageWordToken,
} from "@/types/certificate";

interface VisualSegment {
  text: string;
  x: number;
  y: number;
  w: number;
  h: number;
  fontSize: number;
  tokens: PageWordToken[];
}

interface VisualLine {
  y: number;
  h: number;
  fontSize: number;
  text: string;
  x: number;
  w: number;
  segments: VisualSegment[];
  tokens: PageWordToken[];
}

interface CandidateMatch {
  value: string;
  isoValue?: string;
  confidence: ConfidenceLevel;
  score: number;
  box?: NormalizedBox;
}

const NOT_FOUND_FIELD: ExtractedField = {
  value: "",
  confidence: "Low",
  edited: false,
};

function mergeBoxes(tokens: PageWordToken[], pageNumber: number): NormalizedBox | undefined {
  if (tokens.length === 0) return undefined;
  let minX = 1;
  let minY = 1;
  let maxX = 0;
  let maxY = 0;
  for (const t of tokens) {
    if (t.x < minX) minX = t.x;
    if (t.y < minY) minY = t.y;
    if (t.x + t.w > maxX) maxX = t.x + t.w;
    if (t.y + t.h > maxY) maxY = t.y + t.h;
  }
  return {
    pageNumber,
    x: Math.max(0, minX - 0.004),
    y: Math.max(0, minY - 0.004),
    w: Math.min(1, maxX - minX + 0.008),
    h: Math.min(1, maxY - minY + 0.008),
  };
}

function isBorderNoiseToken(t: PageWordToken): boolean {
  const txt = t.text.trim();
  if (!txt) return true;
  if (/^[|│┃┆┇┊┋—–_=~•·`°]+$/.test(txt)) return true;
  if (/^[^A-Za-z0-9:]+$/.test(txt) && t.h > 0.045) return true;
  if (t.w < 0.01 && t.h < 0.01 && /^[°•·\[\]()*+=~^]{1,2}$/.test(txt)) {
    return true;
  }
  const inOuterMargin =
    t.x < 0.07 || t.x + t.w > 0.93 || t.y < 0.05 || t.y + t.h > 0.95;
  if (inOuterMargin && /^[^A-Za-z0-9]{1,3}$/.test(txt)) return true;
  return false;
}

function buildVisualLines(tokens: PageWordToken[]): VisualLine[] {
  const cleanTokens = tokens
    .filter((t) => !isBorderNoiseToken(t))
    .sort((a, b) => a.y - b.y || a.x - b.x);

  if (cleanTokens.length === 0) return [];

  const rows: PageWordToken[][] = [];
  for (const tok of cleanTokens) {
    const tokCenterY = tok.y + tok.h * 0.5;
    let placed = false;
    for (let i = rows.length - 1; i >= 0; i--) {
      const row = rows[i];
      const refCenterY =
        row.reduce((s, r) => s + r.y + r.h * 0.5, 0) / row.length;
      const refH =
        row.reduce((s, r) => s + (r.h || 0.015), 0) / row.length;
      const tolerance = Math.max(0.012, 0.6 * Math.min(refH, tok.h || 0.015));
      if (Math.abs(tokCenterY - refCenterY) <= tolerance) {
        row.push(tok);
        placed = true;
        break;
      }
      if (tokCenterY - refCenterY > 0.05) break;
    }
    if (!placed) {
      rows.push([tok]);
    }
  }

  const lines: VisualLine[] = [];
  for (const row of rows) {
    row.sort((a, b) => a.x - b.x);
    const segments: VisualSegment[] = [];
    let currentSegTokens: PageWordToken[] = [row[0]];

    for (let i = 1; i < row.length; i++) {
      const prev = row[i - 1];
      const curr = row[i];
      const gap = curr.x - (prev.x + prev.w);
      if (gap > 0.042) {
        segments.push(makeSegment(currentSegTokens));
        currentSegTokens = [curr];
      } else {
        currentSegTokens.push(curr);
      }
    }
    segments.push(makeSegment(currentSegTokens));

    const allText = segments.map((s) => s.text).join("   ");
    const minX = Math.min(...row.map((t) => t.x));
    const minY = Math.min(...row.map((t) => t.y));
    const maxX = Math.max(...row.map((t) => t.x + t.w));
    const maxY = Math.max(...row.map((t) => t.y + t.h));
    const avgFont =
      row.reduce((sum, t) => sum + (t.fontSize || 12), 0) / row.length;

    lines.push({
      y: minY,
      h: maxY - minY,
      fontSize: avgFont,
      text: allText,
      x: minX,
      w: maxX - minX,
      segments,
      tokens: row,
    });
  }

  lines.sort((a, b) => a.y - b.y);
  return lines;
}

function makeSegment(tokens: PageWordToken[]): VisualSegment {
  const minX = Math.min(...tokens.map((t) => t.x));
  const minY = Math.min(...tokens.map((t) => t.y));
  const maxX = Math.max(...tokens.map((t) => t.x + t.w));
  const maxY = Math.max(...tokens.map((t) => t.y + t.h));
  const avgFont =
    tokens.reduce((sum, t) => sum + (t.fontSize || 12), 0) / tokens.length;

  let text = "";
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (i > 0) {
      const prev = tokens[i - 1];
      const gap = t.x - (prev.x + prev.w);
      if (gap > 0.0025) text += " ";
    }
    text += t.text;
  }

  return {
    text: text.replace(/\s+/g, " ").trim(),
    x: minX,
    y: minY,
    w: maxX - minX,
    h: maxY - minY,
    fontSize: avgFont,
    tokens,
  };
}

function findTokensMatchingSubstring(
  tokens: PageWordToken[],
  target: string
): PageWordToken[] {
  const cleanTarget = target.replace(/\s+/g, "").toLowerCase();
  if (!cleanTarget) return tokens;

  // Try sliding window over tokens to find tight bounding box
  for (let start = 0; start < tokens.length; start++) {
    let acc = "";
    const matched: PageWordToken[] = [];
    for (let end = start; end < tokens.length; end++) {
      acc += tokens[end].text.replace(/\s+/g, "").toLowerCase();
      matched.push(tokens[end]);
      if (acc === cleanTarget || acc.includes(cleanTarget)) {
        return matched;
      }
      if (acc.length > cleanTarget.length + 12) break;
    }
  }
  return tokens;
}

function cleanCertNumberOcr(raw: string): { value: string; wasCleaned: boolean } {
  let wasCleaned = false;
  const parts = raw.split(/([/-])/);
  const cleanedParts = parts.map((part) => {
    if (part === "/" || part === "-") return part;
    // Only apply OCR digit repair inside segments that already contain at least one digit
    if (/\d/.test(part)) {
      const repaired = part
        .replace(/[Oo]/g, "0")
        .replace(/[lI|]/g, "1")
        .replace(/[Ss]/g, "5");
      if (repaired !== part) wasCleaned = true;
      return repaired;
    }
    return part;
  });
  return { value: cleanedParts.join(""), wasCleaned };
}

function isValidCertNumberCandidate(raw: string): boolean {
  const trimmed = raw.trim().replace(/^[:#.\-\s]+|[:.,;\s]+$/g, "");
  if (trimmed.length < 3 || trimmed.length > 48) return false;
  if (!/[A-Za-z0-9]/.test(trimmed)) return false;
  // Must have at least 2 digits, or 1 digit with >= 4 chars
  const digitCount = (trimmed.match(/\d/g) || []).length;
  if (digitCount < 2 && !(digitCount === 1 && trimmed.length >= 4)) return false;
  // Reject pure dates
  if (parseFlexibleDate(trimmed) !== null) return false;
  // Reject obvious common words
  if (/^(page|valid|date|issue|expiry|from|until|none|null)$/i.test(trimmed)) {
    return false;
  }
  return true;
}

const CERT_NO_LABELS: Array<{ regex: RegExp; weight: number }> = [
  { regex: /\b(?:certificate\s*(?:number|no\.?|#|id))\b/i, weight: 100 },
  { regex: /\b(?:cert\.?\s*(?:number|no\.?|#|id))\b/i, weight: 95 },
  { regex: /\b(?:credential\s*(?:id|no\.?|number))\b/i, weight: 90 },
  { regex: /\b(?:registration\s*(?:number|no\.?|#)|reg\.?\s*(?:number|no\.?|#))\b/i, weight: 85 },
  { regex: /\b(?:licen[cs]e\s*(?:number|no\.?|#))\b/i, weight: 82 },
  { regex: /\b(?:attestation\s*(?:number|no\.?|#)|permit\s*(?:number|no\.?|#))\b/i, weight: 80 },
  { regex: /\b(?:serial\s*(?:number|no\.?|#)|document\s*(?:number|no\.?|#)|doc\.?\s*(?:no\.?|#))\b/i, weight: 75 },
  { regex: /\b(?:reference\s*(?:number|no\.?|#)|ref\.?\s*(?:no\.?|#)|id\s*(?:number|no\.?))\b/i, weight: 70 },
  { regex: /(?<!sl\.?\s)(?<!s\.?\s)(?<!page\s)(?<!tel\.?\s)(?<!phone\s)(?<!fax\s)(?<!plot\s)(?<!house\s)(?<!box\s)(?<!bldg\.?\s)\bno\.?\s*[:#]/i, weight: 58 },
];

const STOP_AT_NEXT_LABEL =
  /\b(?:date\s*of\s*issue|issue\s*date|issued|valid\s*from|expiry|expiration|valid\s*until|valid\s*till|valid\s*upto|validity|certificate\s*name|course\s*name|name\s*of|page\s*\d)/i;

function extractCertificateNo(
  lines: VisualLine[],
  pageNumber: number
): CandidateMatch | null {
  let best: CandidateMatch | null = null;

  for (let li = 0; li < lines.length; li++) {
    const line = lines[li];

    for (let si = 0; si < line.segments.length; si++) {
      const seg = line.segments[si];

      for (const { regex, weight } of CERT_NO_LABELS) {
        const match = seg.text.match(regex);
        if (!match || match.index === undefined) continue;

        const afterLabel = seg.text
          .slice(match.index + match[0].length)
          .replace(/^[\s:.\-#]+/, "");

        const stopMatch = afterLabel.match(STOP_AT_NEXT_LABEL);
        const boundedAfter = stopMatch && stopMatch.index !== undefined
          ? afterLabel.slice(0, stopMatch.index).trim()
          : afterLabel.trim();

        // Check same segment after label
        const tokenMatch = boundedAfter.match(/^([A-Za-z0-9][A-Za-z0-9/_.-]{1,42})/);
        if (tokenMatch && isValidCertNumberCandidate(tokenMatch[1])) {
          const cleaned = cleanCertNumberOcr(tokenMatch[1].replace(/[.,;]+$/, ""));
          const matchedTokens = findTokensMatchingSubstring(seg.tokens, tokenMatch[1]);
          const score = weight + 20;
          if (!best || score > best.score) {
            best = {
              value: cleaned.value,
              confidence: weight >= 80 && !cleaned.wasCleaned ? "High" : "Medium",
              score,
              box: mergeBoxes(matchedTokens, pageNumber),
            };
          }
          continue;
        }

        // Check next segment on the same visual line
        if (si + 1 < line.segments.length && !boundedAfter) {
          const nextSeg = line.segments[si + 1];
          const nextToken = nextSeg.text.match(/^([A-Za-z0-9][A-Za-z0-9/_.-]{1,42})/);
          if (nextToken && isValidCertNumberCandidate(nextToken[1])) {
            const cleaned = cleanCertNumberOcr(nextToken[1].replace(/[.,;]+$/, ""));
            const matchedTokens = findTokensMatchingSubstring(nextSeg.tokens, nextToken[1]);
            const score = weight + 15;
            if (!best || score > best.score) {
              best = {
                value: cleaned.value,
                confidence: weight >= 80 && !cleaned.wasCleaned ? "High" : "Medium",
                score,
                box: mergeBoxes(matchedTokens, pageNumber),
              };
            }
            continue;
          }
        }

        // Check vertically below label (next 1-2 lines)
        if (!boundedAfter) {
          for (let ni = li + 1; ni < Math.min(lines.length, li + 3); ni++) {
            const belowLine = lines[ni];
            const dy = belowLine.y - (seg.y + seg.h);
            if (dy < 0 || dy > 0.065) continue;

            for (const belowSeg of belowLine.segments) {
              const horizDist = Math.abs(belowSeg.x - seg.x);
              const overlaps =
                belowSeg.x <= seg.x + seg.w + 0.05 &&
                belowSeg.x + belowSeg.w >= seg.x - 0.05;
              if (!overlaps && horizDist > 0.14) continue;

              const belowToken = belowSeg.text.match(/^([A-Za-z0-9][A-Za-z0-9/_.-]{1,42})/);
              if (belowToken && isValidCertNumberCandidate(belowToken[1])) {
                const cleaned = cleanCertNumberOcr(belowToken[1].replace(/[.,;]+$/, ""));
                const matchedTokens = findTokensMatchingSubstring(
                  belowSeg.tokens,
                  belowToken[1]
                );
                const score = weight + 10;
                if (!best || score > best.score) {
                  best = {
                    value: cleaned.value,
                    confidence: weight >= 75 && !cleaned.wasCleaned ? "High" : "Medium",
                    score,
                    box: mergeBoxes(matchedTokens, pageNumber),
                  };
                }
              }
            }
          }
        }
      }
    }
  }

  if (best) return best;

  // Low-confidence fallback: prominent alphanumeric code with slash or dash and >= 4 digits
  for (const line of lines) {
    for (const seg of line.segments) {
      const codeMatch = seg.text.match(/\b([A-Z]{2,8}[-/][A-Z0-9/-]{3,24})\b/);
      if (codeMatch) {
        const digits = (codeMatch[1].match(/\d/g) || []).length;
        if (digits >= 4 && isValidCertNumberCandidate(codeMatch[1])) {
          const cleaned = cleanCertNumberOcr(codeMatch[1]);
          const matchedTokens = findTokensMatchingSubstring(seg.tokens, codeMatch[1]);
          return {
            value: cleaned.value,
            confidence: "Low",
            score: 35,
            box: mergeBoxes(matchedTokens, pageNumber),
          };
        }
      }
    }
  }

  return null;
}

const ISSUED_DATE_LABELS: Array<{ regex: RegExp; weight: number }> = [
  { regex: /\b(?:date\s*of\s*issue|issue\s*date|issued\s*date|date\s*issued)\b/i, weight: 100 },
  { regex: /\b(?:date\s*of\s*certification|certified\s*on|issued\s*on|awarded\s*on)\b/i, weight: 95 },
  { regex: /\b(?:valid\s*from|effective\s*date|commencement\s*date)\b/i, weight: 90 },
  { regex: /\b(?:issued|completion\s*date)\b/i, weight: 75 },
];

const EXPIRY_DATE_LABELS: Array<{ regex: RegExp; weight: number }> = [
  { regex: /\b(?:date\s*of\s*expir(?:y|ation)|expir(?:y|ation)\s*date)\b/i, weight: 100 },
  { regex: /\b(?:valid\s*(?:until|till|up\s*to|upto|through|thru)|expires\s*on)\b/i, weight: 96 },
  { regex: /\b(?:renewal\s*date|due\s*date)\b/i, weight: 82 },
  { regex: /\b(?:expires|expir(?:y|ation)|validity)\b/i, weight: 78 },
];

function extractDateByLabels(
  lines: VisualLine[],
  pageNumber: number,
  labels: Array<{ regex: RegExp; weight: number }>,
  preferSecondInRange: boolean
): CandidateMatch | null {
  let best: CandidateMatch | null = null;

  for (let li = 0; li < lines.length; li++) {
    const line = lines[li];
    for (let si = 0; si < line.segments.length; si++) {
      const seg = line.segments[si];

      for (const { regex, weight } of labels) {
        const match = seg.text.match(regex);
        if (!match || match.index === undefined) continue;

        const afterLabel = seg.text.slice(match.index + match[0].length);
        const datesInAfter = findDatesInText(afterLabel);

        if (datesInAfter.length > 0) {
          const picked =
            preferSecondInRange && datesInAfter.length >= 2
              ? datesInAfter[1]
              : datesInAfter[0];
          const matchedTokens = findTokensMatchingSubstring(seg.tokens, picked.raw);
          const conf: ConfidenceLevel =
            weight >= 85 && !picked.parsed.wasCleaned ? "High" : "Medium";
          const score = weight + 20;
          if (!best || score > best.score) {
            best = {
              value: picked.parsed.display,
              isoValue: picked.parsed.iso,
              confidence: conf,
              score,
              box: mergeBoxes(matchedTokens, pageNumber),
            };
          }
          continue;
        }

        // Next segment on same line
        if (si + 1 < line.segments.length) {
          const nextSeg = line.segments[si + 1];
          const datesNext = findDatesInText(nextSeg.text);
          if (datesNext.length > 0) {
            const picked =
              preferSecondInRange && datesNext.length >= 2
                ? datesNext[1]
                : datesNext[0];
            const matchedTokens = findTokensMatchingSubstring(nextSeg.tokens, picked.raw);
            const conf: ConfidenceLevel =
              weight >= 85 && !picked.parsed.wasCleaned ? "High" : "Medium";
            const score = weight + 14;
            if (!best || score > best.score) {
              best = {
                value: picked.parsed.display,
                isoValue: picked.parsed.iso,
                confidence: conf,
                score,
                box: mergeBoxes(matchedTokens, pageNumber),
              };
            }
            continue;
          }
        }

        // Line directly below
        for (let ni = li + 1; ni < Math.min(lines.length, li + 3); ni++) {
          const belowLine = lines[ni];
          const dy = belowLine.y - (seg.y + seg.h);
          if (dy < 0 || dy > 0.065) continue;

          for (const belowSeg of belowLine.segments) {
            const horizDist = Math.abs(belowSeg.x - seg.x);
            const overlaps =
              belowSeg.x <= seg.x + seg.w + 0.05 &&
              belowSeg.x + belowSeg.w >= seg.x - 0.05;
            if (!overlaps && horizDist > 0.14) continue;

            const datesBelow = findDatesInText(belowSeg.text);
            if (datesBelow.length > 0) {
              const picked =
                preferSecondInRange && datesBelow.length >= 2
                  ? datesBelow[1]
                  : datesBelow[0];
              const matchedTokens = findTokensMatchingSubstring(
                belowSeg.tokens,
                picked.raw
              );
              const conf: ConfidenceLevel =
                weight >= 85 && !picked.parsed.wasCleaned ? "High" : "Medium";
              const score = weight + 10;
              if (!best || score > best.score) {
                best = {
                  value: picked.parsed.display,
                  isoValue: picked.parsed.iso,
                  confidence: conf,
                  score,
                  box: mergeBoxes(matchedTokens, pageNumber),
                };
              }
            }
          }
        }
      }
    }
  }

  return best;
}

function extractDates(
  lines: VisualLine[],
  pageNumber: number
): { issued: CandidateMatch | null; expiry: CandidateMatch | null } {
  // Check explicit "Valid from <d1> to <d2>" or "Validity: <d1> - <d2>" range first
  const issued = extractDateByLabels(lines, pageNumber, ISSUED_DATE_LABELS, false);
  let expiry = extractDateByLabels(lines, pageNumber, EXPIRY_DATE_LABELS, true);

  // If Issued was found via "Valid From X to Y" and Expiry is missing, inspect that same line for second date
  if (issued && !expiry) {
    for (const line of lines) {
      if (/\b(?:valid\s*from|validity)\b/i.test(line.text)) {
        const dates = findDatesInText(line.text);
        if (dates.length >= 2) {
          const second = dates[1];
          const matchedTokens = findTokensMatchingSubstring(line.tokens, second.raw);
          expiry = {
            value: second.parsed.display,
            isoValue: second.parsed.iso,
            confidence: !second.parsed.wasCleaned ? "High" : "Medium",
            score: 90,
            box: mergeBoxes(matchedTokens, pageNumber),
          };
          break;
        }
      }
    }
  }

  return { issued, expiry };
}

const EXPLICIT_NAME_LABELS =
  /\b(?:certificate\s*name|course\s*name|program(?:me)?\s*name|certification\s*title|qualification|document\s*title|title)\b/i;

const CERT_NAME_KEYWORDS =
  /\b(?:certificate|certification|diploma|licen[cs]e|permit|attestation|accreditation|iso\s*\d+|compliance|safety|completion|training|competency|achievement)\b/i;

const NAME_REJECT_LINE =
  /^(?:this\s+is\s+to\s+certify|awarded\s+to|presented\s+to|granted\s+to|issued\s+to|page\s*\d+|www\.|http|tel:|fax:|email:|certificate\s*no|date\s*of|issued\s*on|expir)/i;

function extractCertificateName(
  lines: VisualLine[],
  pageNumber: number
): CandidateMatch | null {
  // 1. Check explicit label first
  for (let li = 0; li < lines.length; li++) {
    const line = lines[li];
    for (let si = 0; si < line.segments.length; si++) {
      const seg = line.segments[si];
      const m = seg.text.match(EXPLICIT_NAME_LABELS);
      if (m && m.index !== undefined) {
        const after = seg.text
          .slice(m.index + m[0].length)
          .replace(/^[\s:.-]+/, "")
          .trim();
        if (after.length >= 4) {
          return {
            value: after,
            confidence: "High",
            score: 140,
            box: mergeBoxes(seg.tokens, pageNumber),
          };
        }
        if (si + 1 < line.segments.length) {
          const nextSeg = line.segments[si + 1];
          if (nextSeg.text.length >= 4) {
            return {
              value: nextSeg.text,
              confidence: "High",
              score: 135,
              box: mergeBoxes(nextSeg.tokens, pageNumber),
            };
          }
        }
      }
    }
  }

  // 2. Heading detection using font size, position, and certificate keywords
  const fontSizes = lines
    .map((l) => l.fontSize)
    .filter((f) => f > 0)
    .sort((a, b) => a - b);
  const medianFont =
    fontSizes.length > 0 ? fontSizes[Math.floor(fontSizes.length / 2)] : 12;

  let bestIdx = -1;
  let bestScore = -Infinity;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const txt = line.text.trim();
    if (txt.length < 5 || txt.length > 95) continue;
    if (NAME_REJECT_LINE.test(txt)) continue;
    if (/^\d[\d\s./-]*$/.test(txt)) continue;
    if (findDatesInText(txt).length > 0 && !CERT_NAME_KEYWORDS.test(txt)) continue;

    let score = 0;
    const sizeRatio = line.fontSize / (medianFont || 12);
    score += Math.min(sizeRatio, 3.2) * 28;

    if (CERT_NAME_KEYWORDS.test(txt)) score += 45;
    if (/\bcertificate\s+of\b|\bcertificate$/i.test(txt)) score += 20;
    if (line.y >= 0.05 && line.y <= 0.5) score += 18;
    else if (line.y > 0.65) score -= 25;

    // Slight boost for uppercase or title-case headings
    const words = txt.split(/\s+/);
    if (words.length >= 2 && words.length <= 10) score += 10;
    if (txt === txt.toUpperCase() && /[A-Z]{4,}/.test(txt)) score += 8;

    // Penalize lines containing colons (usually key: value metadata)
    if (txt.includes(":") && !/ISO\s*\d+:\d+/i.test(txt)) score -= 35;

    if (score > bestScore) {
      bestScore = score;
      bestIdx = i;
    }
  }

  if (bestIdx === -1 || bestScore < 42) return null;

  const primary = lines[bestIdx];
  let combinedText = primary.text.trim();
  let combinedTokens = [...primary.tokens];

  const isTitleContinuation = (
    cand: VisualLine,
    ref: VisualLine,
    gapY: number
  ): boolean => {
    const txt = cand.text.trim();
    const similarSize =
      cand.fontSize >= ref.fontSize * 0.72 &&
      cand.fontSize <= ref.fontSize * 1.45;
    const goodLength = txt.length >= 3 && txt.length <= 75;
    const notMetadata =
      !NAME_REJECT_LINE.test(txt) &&
      (!txt.includes(":") || /ISO\s*\d+:\d+/i.test(txt)) &&
      findDatesInText(txt).length === 0;
    return gapY >= -0.008 && gapY <= 0.075 && similarSize && goodLength && notMetadata;
  };

  // Merge immediately preceding title line (e.g. "ISO 9001:2015 Quality Management" above "System Certificate")
  if (bestIdx - 1 >= 0) {
    const prev = lines[bestIdx - 1];
    const gapAbove = primary.y - (prev.y + prev.h);
    if (isTitleContinuation(prev, primary, gapAbove)) {
      combinedText = `${prev.text.trim()} ${combinedText}`.replace(/\s+/g, " ");
      combinedTokens = [...prev.tokens, ...combinedTokens];
    }
  }

  // Merge immediately following title lines (up to 2 lines, e.g. "Fire Safety Compliance" + "Certificate")
  let lastMerged = primary;
  for (let offset = 1; offset <= 2 && bestIdx + offset < lines.length; offset++) {
    const next = lines[bestIdx + offset];
    const gapBelow = next.y - (lastMerged.y + lastMerged.h);
    if (
      isTitleContinuation(next, lastMerged, gapBelow) &&
      (CERT_NAME_KEYWORDS.test(combinedText) ||
        CERT_NAME_KEYWORDS.test(next.text) ||
        /^(?:certificate\s*of|iso\s*\d+)/i.test(combinedText))
    ) {
      combinedText = `${combinedText} ${next.text.trim()}`.replace(/\s+/g, " ");
      combinedTokens = [...combinedTokens, ...next.tokens];
      lastMerged = next;
    } else {
      break;
    }
  }

  const hasKeyword = CERT_NAME_KEYWORDS.test(combinedText);
  const sizeRatio = primary.fontSize / (medianFont || 12);
  let confidence: ConfidenceLevel = "Low";
  if (hasKeyword && (sizeRatio >= 1.25 || bestScore >= 95)) {
    confidence = "High";
  } else if (hasKeyword || sizeRatio >= 1.35) {
    confidence = "Medium";
  }

  return {
    value: combinedText,
    confidence,
    score: bestScore,
    box: mergeBoxes(combinedTokens, pageNumber),
  };
}

interface PageExtractionDraft {
  pageNumber: number;
  mode: ExtractedPageContent["mode"];
  name: CandidateMatch | null;
  certNo: CandidateMatch | null;
  issued: CandidateMatch | null;
  expiry: CandidateMatch | null;
}

function toExtractedField(
  match: CandidateMatch | null,
  isDate = false
): ExtractedField {
  if (!match) return { ...NOT_FOUND_FIELD };
  return {
    value: match.value,
    isoValue: isDate ? match.isoValue : undefined,
    confidence: match.confidence,
    edited: false,
    box: match.box,
    originalValue: match.value,
  };
}

function buildRecord(
  fileId: string,
  fileName: string,
  draft: PageExtractionDraft,
  pageEndNumber?: number
): CertificateRecord {
  return {
    id: `${fileId}-p${draft.pageNumber}-${Math.random().toString(36).slice(2, 7)}`,
    fileId,
    fileName,
    pageNumber: draft.pageNumber,
    pageEndNumber,
    extractionMode: draft.mode,
    certificateName: toExtractedField(draft.name),
    certificateNo: toExtractedField(draft.certNo),
    issuedDate: toExtractedField(draft.issued, true),
    expiryDate: toExtractedField(draft.expiry, true),
    createdAt: Date.now(),
  };
}

/**
 * Extracts certificate records from an ordered list of PDF pages.
 * Automatically returns one record per certificate for multi-certificate PDFs,
 * or merges continuation pages when all pages belong to a single certificate.
 */
export function extractCertificatesFromPages(
  fileId: string,
  fileName: string,
  pages: ExtractedPageContent[]
): CertificateRecord[] {
  const drafts: PageExtractionDraft[] = pages.map((page) => {
    const lines = buildVisualLines(page.tokens);
    const certNo = extractCertificateNo(lines, page.pageNumber);
    const { issued, expiry } = extractDates(lines, page.pageNumber);
    const name = extractCertificateName(lines, page.pageNumber);
    return {
      pageNumber: page.pageNumber,
      mode: page.mode,
      name,
      certNo,
      issued,
      expiry,
    };
  });

  const nonEmptyDrafts = drafts.filter(
    (d) => d.name || d.certNo || d.issued || d.expiry
  );

  // If nothing at all was found across the PDF, emit one empty record for page 1
  if (nonEmptyDrafts.length === 0) {
    const firstPage = drafts[0] ?? {
      pageNumber: 1,
      mode: "text" as const,
      name: null,
      certNo: null,
      issued: null,
      expiry: null,
    };
    return [buildRecord(fileId, fileName, firstPage)];
  }

  // Group pages into certificate records:
  // Start a new certificate when a page has its own certNo (different from active certNo)
  // OR has its own distinct certificate heading + at least one date while active already has a date/certNo.
  const records: CertificateRecord[] = [];
  let activeDraft: PageExtractionDraft | null = null;
  let activeEndPage: number | undefined;

  for (const draft of nonEmptyDrafts) {
    if (!activeDraft) {
      activeDraft = { ...draft };
      activeEndPage = undefined;
      continue;
    }

    const hasDistinctCertNo =
      Boolean(draft.certNo) &&
      (!activeDraft.certNo ||
        draft.certNo!.value.toLowerCase() !== activeDraft.certNo.value.toLowerCase());

    const hasNewTitleAndDates =
      Boolean(draft.name) &&
      Boolean(draft.issued || draft.expiry) &&
      Boolean(activeDraft.certNo || activeDraft.issued || activeDraft.expiry);

    if (hasDistinctCertNo || hasNewTitleAndDates) {
      records.push(buildRecord(fileId, fileName, activeDraft, activeEndPage));
      activeDraft = { ...draft };
      activeEndPage = undefined;
    } else {
      // Continuation page belonging to the current certificate
      activeEndPage = draft.pageNumber;
      if (!activeDraft.name && draft.name) activeDraft.name = draft.name;
      if (!activeDraft.certNo && draft.certNo) activeDraft.certNo = draft.certNo;
      if (!activeDraft.issued && draft.issued) activeDraft.issued = draft.issued;
      if (!activeDraft.expiry && draft.expiry) activeDraft.expiry = draft.expiry;
    }
  }

  if (activeDraft) {
    records.push(buildRecord(fileId, fileName, activeDraft, activeEndPage));
  }

  return records;
}

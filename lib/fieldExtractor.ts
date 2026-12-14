import rules from "@/config/certificate-rules.json";
import { OCR_MIN_WORD_CONFIDENCE } from "./constants";
import { findDatesInText, parseFlexibleDate, ParsedDate } from "./dateParser";
import { buildVisualLines, findTokens, mergeBoxes, VisualLine, VisualSegment } from "./layout";
import {
  CertificateRecord,
  ConfidenceLevel,
  ExtractedField,
  ExtractedPageContent,
} from "@/types/certificate";

interface PageInfo {
  page: ExtractedPageContent;
  lines: VisualLine[];
  /** Lines above the first endorsement heading. */
  body: VisualLine[];
  /** Lines from the first endorsement heading down. */
  endorsements: VisualLine[];
  isAttachment: boolean;
}

interface TitleMatch {
  key: string;
  noExpiryByDefault: boolean;
  field: ExtractedField;
}

const re = (source: string) => new RegExp(source, "i");
const ATTACHMENT = rules.attachmentHeadings.map(re);
const ENDORSEMENT = rules.endorsementHeadings.map(re);
const NUMBER_LABELS = rules.certificateNumberLabels.map(re);
const FORBIDDEN_CONTEXT = re(rules.forbiddenNumberContexts);
const E_REFERENCE = new RegExp(rules.electronicReferencePattern);
const VESSEL_LABELS = rules.vesselIdLabels.map(re);
const ISSUE_LABELS = rules.issueDateLabels.map(re);
const ISSUE_FALLBACK = rules.fallbackIssueDateLabels.map(re);
const EXPIRY_LABELS = rules.expiryDateLabels.map(re);
const NO_EXPIRY = re(rules.noExpiryPhrases);
const REJECTED_NAMES = rules.rejectedNameLines.map(re);
const NAME_KEYWORDS = /\b(?:certificate|certification|diploma|licen[cs]e|permit|document|record|attestation|accreditation)\b/i;

export const NO_EXPIRY_VALUE = "No expiry";

function field(
  value: string,
  confidence: ConfidenceLevel,
  rule: string,
  extra: Partial<ExtractedField> = {}
): ExtractedField {
  return { value, confidence, edited: false, originalValue: value, rule, ...extra };
}

function missing(rule: string): ExtractedField {
  return { value: "", confidence: "Low", edited: false, rule };
}

function normalize(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function analyzePage(page: ExtractedPageContent): PageInfo {
  const lines = buildVisualLines(page.tokens);
  const cut = lines.findIndex((l) => l.segments.some((s) => ENDORSEMENT.some((r) => r.test(s.text))));
  return {
    page,
    lines,
    body: cut === -1 ? lines : lines.slice(0, cut),
    endorsements: cut === -1 ? [] : lines.slice(cut),
    isAttachment: lines.some(
      (l) => l.y < 0.35 && l.segments.some((s) => ATTACHMENT.some((r) => r.test(s.text.trim())))
    ),
  };
}

/* ------------------------------------------------------------------ Name */

function findDictionaryTitle(info: PageInfo): TitleMatch | null {
  let best: { score: number; match: TitleMatch } | null = null;
  const head = info.body.filter((l) => l.y < 0.45);

  head.forEach((line, i) => {
    const next = head[i + 1];
    const candidates: VisualSegment[] = [line, ...line.segments];
    if (next && next.y - (line.y + line.h) < 0.03) {
      candidates.push({
        ...line,
        text: `${line.text} ${next.text}`,
        tokens: [...line.tokens, ...next.tokens],
      });
    }

    for (const cand of candidates) {
      if (/[:.]\s*$/.test(cand.text)) continue;
      const norm = normalize(cand.text).replace(/^(?:\d+ )?(?:the )?/, "");
      for (const title of rules.titles) {
        const alias = title.aliases.find(
          (a) =>
            norm.includes(a) &&
            (a.length >= norm.length * 0.8 || (norm.startsWith(a) && norm.length - a.length <= 20))
        );
        if (!alias) continue;
        const score = cand.fontSize * 1000 - cand.y * 100 + alias.length - cand.tokens.length * 0.01;
        if (best && score <= best.score) continue;
        best = {
          score,
          match: {
            key: title.name,
            noExpiryByDefault: Boolean(title.noExpiryByDefault),
            field: field(title.name, info.page.mode === "ocr" ? "Medium" : "High", "title dictionary", {
              box: mergeBoxes(cand.tokens, info.page.pageNumber),
            }),
          },
        };
      }
    }
  });

  return (best as { match: TitleMatch } | null)?.match ?? null;
}

function cleanTitleText(text: string): string {
  return text
    .replace(/^\s*\d{1,2}\s*[).]\s*/, "")
    .replace(/\s+/g, " ")
    .trim();
}

function isRejectedName(text: string): boolean {
  const t = cleanTitleText(text);
  if (REJECTED_NAMES.some((r) => r.test(t))) return true;
  if (findDatesInText(t).length > 0) return true;
  if (/^\d[\d\s./-]*$/.test(t)) return true;
  return t.includes(":") && !/ISO\s*\d+:\d+/i.test(t);
}

/** Heading of the first page, used only when no dictionary title matches. */
function findHeadingTitle(info: PageInfo): TitleMatch | null {
  const { lines, page } = info;
  const make = (name: string, confidence: ConfidenceLevel, rule: string, tokens: VisualLine["tokens"]): TitleMatch => ({
    key: normalize(name),
    noExpiryByDefault: false,
    field: field(name, confidence, rule, { box: mergeBoxes(tokens, page.pageNumber) }),
  });

  for (const line of lines) {
    for (const seg of line.segments) {
      const m = seg.text.match(/\b(?:course|certificate|program(?:me)?)\s*(?:name|title)\s*:\s*(.{4,})$/i);
      if (m) return make(cleanTitleText(m[1]), "High", "explicit name label", seg.tokens);
    }
  }

  const sizes = lines.map((l) => l.fontSize).sort((a, b) => a - b);
  const median = sizes[Math.floor(sizes.length / 2)] || 12;
  const usable = (l: VisualLine) =>
    l.text.length >= 5 && l.text.length <= 95 && !isRejectedName(l.text);

  let bestIdx = -1;
  let bestScore = 0;
  lines.forEach((line, i) => {
    if (line.y > 0.5 || !usable(line) || !NAME_KEYWORDS.test(line.text)) return;
    let score = Math.min(line.fontSize / median, 3.2) * 28 + 40;
    if (/\bcertificate\s+of\b|\bcertificat(?:e|ion)$/i.test(line.text)) score += 20;
    if (score > bestScore) {
      bestScore = score;
      bestIdx = i;
    }
  });
  if (bestIdx === -1) return null;

  const primary = lines[bestIdx];
  const parts = [primary];
  const joins = (a: VisualLine, b: VisualLine, other: VisualLine) =>
    b.y - (a.y + a.h) <= 0.04 &&
    other.fontSize >= primary.fontSize * 0.72 &&
    other.fontSize <= primary.fontSize * 1.45 &&
    other.text.length <= 75 &&
    !isRejectedName(other.text);

  const prev = lines[bestIdx - 1];
  if (prev && joins(prev, primary, prev)) parts.unshift(prev);
  for (let i = bestIdx + 1; i <= bestIdx + 2 && lines[i]; i++) {
    if (!joins(parts[parts.length - 1], lines[i], lines[i])) break;
    parts.push(lines[i]);
  }

  const name = cleanTitleText(parts.map((p) => p.text).join(" "));
  const confidence: ConfidenceLevel = primary.fontSize >= median * 1.25 ? "High" : "Medium";
  return make(name, confidence, "page heading", parts.flatMap((p) => p.tokens));
}

/* ------------------------------------------------------------ Numbers */

function cleanCertNumber(raw: string): { value: string; repaired: boolean } {
  let repaired = false;
  const value = raw
    .replace(/[.,;]+$/, "")
    .split(/([/-])/)
    .map((part) => {
      // Only repair OCR slips inside runs that are clearly numeric.
      const digits = (part.match(/\d/g) || []).length;
      if (!digits || digits * 2 < part.length) return part;
      const fixed = part.replace(/[Oo]/g, "0").replace(/[lI|]/g, "1").replace(/[Ss]/g, "5");
      // Letters after digits (e.g. "072800S") are kept unless the run is otherwise numeric.
      if (fixed !== part && /^\d+$/.test(fixed)) {
        repaired = true;
        return fixed;
      }
      return part;
    })
    .join("");
  return { value, repaired };
}

function isNumberCandidate(raw: string): boolean {
  const t = raw.replace(/[.,;:]+$/, "");
  if (t.length < 3 || t.length > 48) return false;
  const digits = (t.match(/\d/g) || []).length;
  if (digits < 2 && !(digits === 1 && t.length >= 4)) return false;
  return parseFlexibleDate(t) === null;
}

function firstToken(text: string): string | null {
  const m = text.replace(/^[\s:.\-#]+/, "").match(/^([A-Za-z0-9][A-Za-z0-9/_.-]{1,42})/);
  return m && isNumberCandidate(m[1]) ? m[1].replace(/[.,;]+$/, "") : null;
}

interface NumberHit {
  raw: string;
  seg: VisualSegment;
  score: number;
}

/** Value after a label: same cell, next cell on the row, or the cell below. */
function valueNear(
  lines: VisualLine[],
  li: number,
  si: number,
  after: string,
  accept: (text: string) => string | null
): NumberHit | null {
  const line = lines[li];
  const seg = line.segments[si];
  const rest = after.replace(/^[\s:.\-#]+/, "").trim();
  if (rest) {
    const raw = accept(rest);
    return raw ? { raw, seg, score: 20 } : null;
  }
  const nextSeg = line.segments[si + 1];
  if (nextSeg) {
    const raw = accept(nextSeg.text);
    if (raw) return { raw, seg: nextSeg, score: 15 };
  }
  for (const below of lines.slice(li + 1, li + 3)) {
    const dy = below.y - (seg.y + seg.h);
    if (dy < -0.005 || dy > 0.065) continue;
    for (const cell of below.segments) {
      if (cell.x > seg.x + seg.w + 0.05 || cell.x + cell.w < seg.x - 0.05) continue;
      const raw = accept(cell.text);
      if (raw) return { raw, seg: cell, score: 10 };
    }
  }
  return null;
}

function findVesselId(pages: PageInfo[]): string | undefined {
  const accept = (text: string) => text.match(/^[\s:.]*([A-Z]{1,4}-?\d{3,9})\b/)?.[1] ?? null;
  for (const { lines } of pages) {
    for (let li = 0; li < lines.length; li++) {
      for (let si = 0; si < lines[li].segments.length; si++) {
        for (const label of VESSEL_LABELS) {
          const m = lines[li].segments[si].text.match(label);
          if (!m) continue;
          const after = lines[li].segments[si].text.slice((m.index ?? 0) + m[0].length);
          const hit = valueNear(lines, li, si, after, accept);
          if (hit) return hit.raw;
        }
      }
    }
  }
  return undefined;
}

function findCertificateNo(pages: PageInfo[], vesselId?: string): ExtractedField {
  let best: (NumberHit & { info: PageInfo; labelled: boolean }) | null = null;

  for (const info of pages) {
    if (info.isAttachment) continue;
    const lines = info.body;
    for (let li = 0; li < lines.length; li++) {
      for (let si = 0; si < lines[li].segments.length; si++) {
        const seg = lines[li].segments[si];
        let hit: NumberHit | null = null;
        let labelled = false;

        NUMBER_LABELS.forEach((label, rank) => {
          const m = seg.text.match(label);
          if (hit || !m || FORBIDDEN_CONTEXT.test(seg.text.slice(0, m.index))) return;
          const found = valueNear(lines, li, si, seg.text.slice((m.index ?? 0) + m[0].length), firstToken);
          if (found) {
            hit = { ...found, score: found.score + 100 - rank };
            labelled = true;
          }
        });

        if (!hit) {
          const reference = seg.text.split(/\s+/).find((w) => E_REFERENCE.test(w));
          if (reference) hit = { raw: reference, seg, score: 60 };
        }

        const candidate = hit as NumberHit | null;
        if (!candidate || candidate.raw === vesselId) continue;
        if (!best || candidate.score > best.score) best = { ...candidate, info, labelled };
      }
    }
  }

  if (!best) return missing("no labelled certificate number");
  const cleaned = cleanCertNumber(best.raw);
  const fromOcr = best.info.page.mode === "ocr" || best.seg.tokens.some((t) => t.ocr);
  const matched = findTokens(best.seg.tokens, best.raw);
  // A misread number is worse than a flagged one: stray punctuation or a
  // hesitant OCR word sends the value to review.
  const doubtful =
    fromOcr &&
    (/[._]/.test(cleaned.value) ||
      matched.some((t) => (t.ocrConfidence ?? 100) < OCR_MIN_WORD_CONFIDENCE));
  const confidence: ConfidenceLevel = doubtful
    ? "Low"
    : best.labelled && !cleaned.repaired && !fromOcr
      ? "High"
      : "Medium";
  return field(
    cleaned.value,
    confidence,
    `${best.labelled ? "number label" : "e-certificate reference code"}${fromOcr ? " (OCR)" : ""}`,
    { box: mergeBoxes(matched, best.info.page.pageNumber) }
  );
}

/* -------------------------------------------------------------- Dates */

interface DateHit {
  parsed: ParsedDate;
  raw: string;
  seg: VisualSegment;
  score: number;
  info: PageInfo;
  /** The label text that led to this date. */
  label: string;
}

function findDate(
  pages: PageInfo[],
  labels: RegExp[],
  pick: "first" | "last"
): DateHit | null {
  let best: DateHit | null = null;

  for (const info of pages) {
    const lines = info.body;
    for (let li = 0; li < lines.length; li++) {
      const line = lines[li];
      labels.forEach((label, rank) => {
        const m = line.text.match(label);
        if (!m) return;
        const after = line.text.slice((m.index ?? 0) + m[0].length);
        const choose = (text: string) => {
          const dates = findDatesInText(text);
          return dates.length ? dates[pick === "first" ? 0 : Math.min(1, dates.length - 1)] : null;
        };

        let found = choose(after);
        let seg: VisualSegment = line;
        let bonus = 20;
        if (!found) {
          // Label and value in different table rows: look directly underneath.
          const anchor = line.segments.find((s) => label.test(s.text)) ?? line;
          for (const below of lines.slice(li + 1, li + 3)) {
            const dy = below.y - (anchor.y + anchor.h);
            if (dy < -0.005 || dy > 0.045) continue;
            const cell = below.segments.find(
              (c) => c.x <= anchor.x + anchor.w + 0.05 && c.x + c.w >= anchor.x - 0.05 && choose(c.text)
            );
            if (cell) {
              found = choose(cell.text);
              seg = cell;
              bonus = 8;
              break;
            }
          }
        }
        if (!found) return;
        const score = 100 - rank + bonus - (info.isAttachment ? 50 : 0);
        if (!best || score > best.score) {
          best = { parsed: found.parsed, raw: found.raw, seg, score, info, label: m[0] };
        }
      });
    }
  }
  return best;
}

function dateField(hit: DateHit, confidence: ConfidenceLevel, rule: string): ExtractedField {
  const fromOcr = hit.info.page.mode === "ocr";
  const level: ConfidenceLevel =
    confidence === "High" && (hit.parsed.wasCleaned || fromOcr) ? "Medium" : confidence;
  return field(hit.parsed.display, level, rule, {
    isoValue: hit.parsed.iso,
    box: mergeBoxes(findTokens(hit.seg.tokens, hit.raw), hit.info.page.pageNumber),
  });
}

function findIssued(pages: PageInfo[]): ExtractedField {
  const hit = findDate(pages, ISSUE_LABELS, "first");
  if (hit) {
    const validFrom = /valid\s*from|effective\s*date/i.test(hit.label);
    return dateField(hit, validFrom ? "Medium" : "High", validFrom ? "valid-from label" : "issue date label");
  }
  const fallback = findDate(pages, ISSUE_FALLBACK, "first");
  if (fallback) return dateField(fallback, "Low", "survey completion date (no issue label)");
  return missing("no issue date label");
}

function findExpiry(pages: PageInfo[], title: TitleMatch | null): ExtractedField {
  const allLines = pages.flatMap((p) => p.body);
  if (allLines.some((l) => NO_EXPIRY.test(l.text))) {
    return field(NO_EXPIRY_VALUE, "High", "no-expiry wording");
  }

  const hit = findDate(pages, EXPIRY_LABELS, "last");
  if (hit) {
    const extended = pages.some((p) =>
      p.endorsements.some((l) => /valid\s*until/i.test(l.text) && findDatesInText(l.text).length > 0)
    );
    return dateField(
      hit,
      extended ? "Low" : "High",
      extended ? "expiry label; an extension endorsement is filled in" : "expiry date label"
    );
  }

  // Only infer "No expiry" when the document never talks about expiry at all.
  const mentionsExpiry = allLines.some((l) => /\b(?:valid\s*(?:until|till|to|from)|expir\w*|validity)\b/i.test(l.text));
  if (title?.noExpiryByDefault && !mentionsExpiry) {
    const fromOcr = pages.some((p) => p.page.mode === "ocr");
    return field(NO_EXPIRY_VALUE, fromOcr ? "Low" : "Medium", "certificate type has no expiry and none is printed", {
      note: "none printed",
    });
  }
  return missing("no expiry date label");
}

/** Expiry before issue, or an issue date in the future, is kept but flagged. */
function checkDates(issued: ExtractedField, expiry: ExtractedField): void {
  const now = new Date();
  const tomorrow = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate() + 1))
    .toISOString()
    .slice(0, 10);
  if (issued.isoValue && issued.isoValue > tomorrow) {
    issued.confidence = "Low";
    issued.rule += "; date is in the future";
  }
  if (issued.isoValue && expiry.isoValue && expiry.isoValue <= issued.isoValue) {
    issued.confidence = "Low";
    expiry.confidence = "Low";
    expiry.rule += "; not after the issue date";
  }
}

/* ----------------------------------------------------------- Documents */

const CERTIFICATE_WORD = /\b(?:certificate|certification|diploma|licen[cs]e)\b/i;

/** The title a later page would need in order to start a new certificate. */
function findSplitTitle(info: PageInfo): TitleMatch | null {
  const known = findDictionaryTitle(info);
  if (known) return known;
  const heading = findHeadingTitle(info);
  return heading && CERTIFICATE_WORD.test(heading.field.value) ? heading : null;
}

/**
 * Text pages that carry a new certificate title but no readable number. The
 * number may be drawn as graphics, so these are OCR'd before splitting.
 */
export function pagesNeedingOcr(pages: ExtractedPageContent[]): number[] {
  const wanted: number[] = [];
  let currentKey = "";
  pages.map(analyzePage).forEach((info) => {
    if (info.isAttachment) return;
    const title = findSplitTitle(info);
    if (!title || title.key === currentKey) return;
    currentKey = title.key;
    if (info.page.mode === "text" && !findCertificateNo([info]).value) {
      wanted.push(info.page.pageNumber);
    }
  });
  return wanted;
}

interface CertificateGroup {
  pages: PageInfo[];
  /** Another certificate title seen here that could not be split off. */
  otherTitle?: string;
}

/** One file is one certificate unless a later page starts a different one. */
function splitCertificates(pages: PageInfo[]): CertificateGroup[] {
  const groups: CertificateGroup[] = [];
  let title: TitleMatch | null = null;
  let number = "";

  for (const info of pages) {
    const attachment = info.isAttachment || (info.body.length === 0 && info.endorsements.length > 0);
    const pageTitle = attachment ? null : findSplitTitle(info);
    const pageNumber = attachment ? "" : findCertificateNo([info]).value.toLowerCase();

    const startsNew =
      groups.length === 0 ||
      (pageTitle !== null &&
        pageNumber !== "" &&
        pageNumber !== number &&
        (number !== "" || pageTitle.key !== title?.key));

    if (startsNew) {
      groups.push({ pages: [info] });
      title = pageTitle;
      number = pageNumber;
    } else {
      const group = groups[groups.length - 1];
      group.pages.push(info);
      // A different title without its own number is not split, but never hidden.
      if (pageTitle && title && pageTitle.key !== title.key && pageNumber === "" && findDictionaryTitle(info)) {
        group.otherTitle = pageTitle.field.value;
      }
      title ??= pageTitle;
      number ||= pageNumber;
    }
  }
  return groups;
}

export function extractCertificatesFromPages(
  fileId: string,
  fileName: string,
  pages: ExtractedPageContent[]
): CertificateRecord[] {
  return splitCertificates(pages.map(analyzePage)).map(({ pages: group, otherTitle }) => {
    const main = group.filter((p) => !p.isAttachment);
    const searchable = main.length ? main : group;
    const title =
      searchable.map(findDictionaryTitle).find(Boolean) ?? findHeadingTitle(searchable[0]);
    const vesselId = findVesselId(group);
    const issuedDate = findIssued(group);
    const expiryDate = findExpiry(searchable, title ?? null);
    checkDates(issuedDate, expiryDate);
    const certificateName = title?.field ?? missing("no acceptable title");
    if (otherTitle) {
      certificateName.confidence = "Low";
      certificateName.note = `file also contains: ${otherTitle}`;
    }

    const first = group[0].page.pageNumber;
    const last = group[group.length - 1].page.pageNumber;
    return {
      id: `${fileId}-p${first}-${Math.random().toString(36).slice(2, 7)}`,
      fileId,
      fileName,
      pageNumber: first,
      pageEndNumber: last > first ? last : undefined,
      extractionMode: group[0].page.mode,
      certificateName,
      certificateNo: findCertificateNo(group, vesselId),
      issuedDate,
      expiryDate,
      vesselId,
      createdAt: Date.now(),
    };
  });
}

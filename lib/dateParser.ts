import rules from "@/config/certificate-rules.json";

export interface ParsedDate {
  display: string; // DD MMM YYYY
  iso: string; // YYYY-MM-DD
  wasCleaned: boolean;
}

const MONTHS_SHORT = rules.dates.months.map((names) => {
  const short = names.find((n) => n.length === 3) ?? names[0].slice(0, 3);
  return short[0].toUpperCase() + short.slice(1);
});

const MONTH_MAP: Record<string, number> = Object.fromEntries(
  rules.dates.months.flatMap((names, i) => names.map((name) => [name, i + 1]))
);

function cleanNumericToken(token: string): { value: string; changed: boolean } {
  const cleaned = token
    .replace(/[Oo]/g, "0")
    .replace(/[lI|]/g, "1")
    .replace(/[Ss]/g, "5");
  return { value: cleaned, changed: cleaned !== token };
}

function cleanMonthToken(token: string): { month: number | null; changed: boolean } {
  const lower = token.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (MONTH_MAP[lower]) {
    return { month: MONTH_MAP[lower], changed: false };
  }
  const fixed = lower
    .replace(/^0/, "o")
    .replace(/^5/, "s")
    .replace(/1/g, "l")
    .replace(/0/g, "o");
  if (MONTH_MAP[fixed]) {
    return { month: MONTH_MAP[fixed], changed: fixed !== lower };
  }
  return { month: null, changed: false };
}

function expandTwoDigitYear(yr: number): number {
  if (yr >= 100) return yr;
  return yr >= 70 ? 1900 + yr : 2000 + yr;
}

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (year < 1950 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const dt = new Date(Date.UTC(year, month - 1, day));
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day
  );
}

function formatParsed(year: number, month: number, day: number, wasCleaned: boolean): ParsedDate | null {
  if (!isValidCalendarDate(year, month, day)) return null;
  const dd = String(day).padStart(2, "0");
  const mm = String(month).padStart(2, "0");
  const mmm = MONTHS_SHORT[month - 1];
  return {
    display: `${dd} ${mmm} ${year}`,
    iso: `${year}-${mm}-${dd}`,
    wasCleaned,
  };
}

type Part = "D" | "M" | "Y" | "MONTH";

// Characters OCR commonly returns in place of digits.
const DIGIT = "[0-9OoIl|Ss]";
const PART_PATTERN: Record<Part, string> = {
  D: `${DIGIT}{1,2}`,
  M: `${DIGIT}{1,2}`,
  Y: `(?:${DIGIT}{4}|${DIGIT}{2})`,
  MONTH: `(?:${Object.keys(MONTH_MAP)
    .sort((a, b) => b.length - a.length)
    .map((name) => name.replace(/o/g, "[o0]").replace(/l/g, "[l1]").replace(/^s/, "[s5]"))
    .join("|")})`,
};

/** Each configured format, e.g. "D MONTH Y", becomes one pattern. */
const FORMATS = rules.dates.formats.map((format) => {
  const parts = format.split(/[\s-]+/) as Part[];
  const separator = parts.includes("MONTH") ? "[\\s,./-]+" : "[-/.]";
  // A leading year in an all-numeric date must have four digits.
  const patterns = parts.map((part, i) =>
    part === "Y" && i === 0 ? `${DIGIT}{4}` : PART_PATTERN[part]
  );
  return { parts, source: patterns.map((p) => `(${p})`).join(separator) };
});

const ANCHORED = FORMATS.map((f) => ({ ...f, regex: new RegExp(`^${f.source}$`, "i") }));
const DATE_CANDIDATE_REGEX = new RegExp(
  `\\b(?:${FORMATS.map((f) => f.source.replace(/\((?!\?)/g, "(?:")).join("|")})\\b`,
  "gi"
);

/**
 * Parses a date in any format listed in the rules file. Ambiguous numeric
 * dates are read day first unless the second number cannot be a month.
 */
export function parseFlexibleDate(raw: string): ParsedDate | null {
  if (!raw) return null;
  const trimmed = raw
    .trim()
    .replace(/(\d)\s?(st|nd|rd|th)\b/gi, "$1")
    .replace(/\s+/g, " ");

  for (const { parts, regex } of ANCHORED) {
    const match = trimmed.match(regex);
    if (!match) continue;

    let day = NaN;
    let month = NaN;
    let year = NaN;
    let cleaned = false;
    parts.forEach((part, i) => {
      const token = match[i + 1];
      if (part === "MONTH") {
        const result = cleanMonthToken(token);
        month = result.month ?? NaN;
        cleaned ||= result.changed;
        return;
      }
      const result = cleanNumericToken(token);
      cleaned ||= result.changed;
      if (part === "D") day = Number(result.value);
      else if (part === "M") month = Number(result.value);
      else year = expandTwoDigitYear(Number(result.value));
    });

    const numericDayMonth = !parts.includes("MONTH") && parts[0] !== "Y";
    if (numericDayMonth) {
      if (!rules.dates.dayFirst) [day, month] = [month, day];
      if (month > 12 && day <= 12) [day, month] = [month, day];
    }
    if ([day, month, year].some(Number.isNaN)) continue;
    return formatParsed(year, month, day, cleaned);
  }
  return null;
}

export interface DateMatchInText {
  raw: string;
  parsed: ParsedDate;
  startIndex: number;
  endIndex: number;
}

/**
 * Finds all valid date expressions inside a line of text.
 */
export function findDatesInText(text: string): DateMatchInText[] {
  const results: DateMatchInText[] = [];
  const prepared = text.replace(/(\d)(st|nd|rd|th)\b/gi, "$1  ");
  DATE_CANDIDATE_REGEX.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = DATE_CANDIDATE_REGEX.exec(prepared)) !== null) {
    const parsed = parseFlexibleDate(match[0]);
    if (parsed) {
      results.push({
        raw: text.slice(match.index, match.index + match[0].length),
        parsed,
        startIndex: match.index,
        endIndex: match.index + match[0].length,
      });
    }
  }
  return results;
}

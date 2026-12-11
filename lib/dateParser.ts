export interface ParsedDate {
  display: string; // DD MMM YYYY
  iso: string; // YYYY-MM-DD
  wasCleaned: boolean;
}

const MONTHS_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

const MONTH_MAP: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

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

/**
 * Parses a date string from multiple international, ISO, and text-month formats.
 * Assumes DD/MM (Indian/UAE convention) when ambiguous, unless second part > 12.
 */
export function parseFlexibleDate(raw: string): ParsedDate | null {
  if (!raw) return null;
  const trimmed = raw
    .trim()
    .replace(/(\d)(st|nd|rd|th)\b/gi, "$1")
    .replace(/\s+/g, " ");

  // 1. ISO: YYYY-MM-DD, YYYY/MM/DD, YYYY.MM.DD
  const isoMatch = trimmed.match(/^([0-9OoIl|Ss]{4})[-/.]([0-9OoIl|Ss]{1,2})[-/.]([0-9OoIl|Ss]{1,2})$/);
  if (isoMatch) {
    const y = cleanNumericToken(isoMatch[1]);
    const m = cleanNumericToken(isoMatch[2]);
    const d = cleanNumericToken(isoMatch[3]);
    const year = Number(y.value);
    const month = Number(m.value);
    const day = Number(d.value);
    if (!Number.isNaN(year) && !Number.isNaN(month) && !Number.isNaN(day)) {
      return formatParsed(year, month, day, y.changed || m.changed || d.changed);
    }
  }

  // 2. Numeric D/M/Y or M/D/Y with /, -, .
  const numMatch = trimmed.match(
    /^([0-9OoIl|Ss]{1,2})[-/.]([0-9OoIl|Ss]{1,2})[-/.]([0-9OoIl|Ss]{2,4})$/
  );
  if (numMatch) {
    const p1 = cleanNumericToken(numMatch[1]);
    const p2 = cleanNumericToken(numMatch[2]);
    const p3 = cleanNumericToken(numMatch[3]);
    const a = Number(p1.value);
    const b = Number(p2.value);
    const yRaw = Number(p3.value);
    if (!Number.isNaN(a) && !Number.isNaN(b) && !Number.isNaN(yRaw)) {
      const year = expandTwoDigitYear(yRaw);
      const changed = p1.changed || p2.changed || p3.changed;
      // Assume DD/MM unless second part > 12 (then MM/DD)
      let day = a;
      let month = b;
      if (b > 12 && a <= 12) {
        month = a;
        day = b;
      }
      return formatParsed(year, month, day, changed);
    }
  }

  // 3. Day Month Year: "12 March 2024", "12-Mar-24", "12 Mar, 2024"
  const dmyText = trimmed.match(
    /^([0-9OoIl|Ss]{1,2})[\s,/-]+([A-Za-z0-9]{3,10})[\s,/-]+([0-9OoIl|Ss]{2,4})$/
  );
  if (dmyText) {
    const d = cleanNumericToken(dmyText[1]);
    const m = cleanMonthToken(dmyText[2]);
    const y = cleanNumericToken(dmyText[3]);
    if (m.month !== null) {
      const day = Number(d.value);
      const year = expandTwoDigitYear(Number(y.value));
      if (!Number.isNaN(day) && !Number.isNaN(year)) {
        return formatParsed(year, m.month, day, d.changed || m.changed || y.changed);
      }
    }
  }

  // 4. Month Day Year: "March 12, 2024", "Mar 12 2024"
  const mdyText = trimmed.match(
    /^([A-Za-z0-9]{3,10})[\s,/-]+([0-9OoIl|Ss]{1,2})[\s,/-]+([0-9OoIl|Ss]{2,4})$/
  );
  if (mdyText) {
    const m = cleanMonthToken(mdyText[1]);
    const d = cleanNumericToken(mdyText[2]);
    const y = cleanNumericToken(mdyText[3]);
    if (m.month !== null) {
      const day = Number(d.value);
      const year = expandTwoDigitYear(Number(y.value));
      if (!Number.isNaN(day) && !Number.isNaN(year)) {
        return formatParsed(year, m.month, day, m.changed || d.changed || y.changed);
      }
    }
  }

  // 5. Year Month Day: "2024 Mar 12"
  const ymdText = trimmed.match(
    /^([0-9OoIl|Ss]{4})[\s,/-]+([A-Za-z0-9]{3,10})[\s,/-]+([0-9OoIl|Ss]{1,2})$/
  );
  if (ymdText) {
    const y = cleanNumericToken(ymdText[1]);
    const m = cleanMonthToken(ymdText[2]);
    const d = cleanNumericToken(ymdText[3]);
    if (m.month !== null) {
      const year = Number(y.value);
      const day = Number(d.value);
      if (!Number.isNaN(year) && !Number.isNaN(day)) {
        return formatParsed(year, m.month, day, y.changed || m.changed || d.changed);
      }
    }
  }

  return null;
}

export interface DateMatchInText {
  raw: string;
  parsed: ParsedDate;
  startIndex: number;
  endIndex: number;
}

const DATE_CANDIDATE_REGEX =
  /\b(?:[0-9OoIl|Ss]{4}[-/.][0-9OoIl|Ss]{1,2}[-/.][0-9OoIl|Ss]{1,2}|[0-9OoIl|Ss]{1,2}[-/.][0-9OoIl|Ss]{1,2}[-/.][0-9OoIl|Ss]{2,4}|[0-9OoIl|Ss]{1,2}(?:st|nd|rd|th)?[\s,/-]+(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?|0ct|5ep|Ju1)[\s,/-]+[0-9OoIl|Ss]{2,4}|(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?|0ct|5ep|Ju1)[\s,/-]+[0-9OoIl|Ss]{1,2}(?:st|nd|rd|th)?[\s,/-]+[0-9OoIl|Ss]{2,4})\b/gi;

/**
 * Finds all valid date expressions inside a line of text.
 */
export function findDatesInText(text: string): DateMatchInText[] {
  const results: DateMatchInText[] = [];
  DATE_CANDIDATE_REGEX.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = DATE_CANDIDATE_REGEX.exec(text)) !== null) {
    const parsed = parseFlexibleDate(match[0]);
    if (parsed) {
      results.push({
        raw: match[0],
        parsed,
        startIndex: match.index,
        endIndex: match.index + match[0].length,
      });
    }
  }
  return results;
}

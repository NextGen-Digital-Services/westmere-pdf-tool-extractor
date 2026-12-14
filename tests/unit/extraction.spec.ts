import { expect, test } from "playwright/test";
import { findDatesInText, parseFlexibleDate } from "../../lib/dateParser";
import { extractCertificatesFromPages, pagesNeedingOcr } from "../../lib/fieldExtractor";
import { computeCertificateStatus, normalizeEditedDateField, recordNeedsReview } from "../../lib/statusUtils";
import { ExtractedPageContent, PageWordToken } from "../../types/certificate";

/** A line of the page: plain text, or [x, text] cells for table-like rows. */
type Line = string | Array<[number, string]>;

function page(pageNumber: number, lines: Line[], mode: "text" | "ocr" = "text"): ExtractedPageContent {
  const tokens: PageWordToken[] = [];
  lines.forEach((line, row) => {
    const cells: Array<[number, string]> = typeof line === "string" ? [[0.1, line]] : line;
    for (const [start, text] of cells) {
      let x = start;
      for (const word of text.split(" ").filter(Boolean)) {
        const w = word.length * 0.008;
        tokens.push({ text: word, x, y: 0.08 + row * 0.035, w, h: 0.014, fontSize: row === 0 ? 18 : 10 });
        x += w + 0.006;
      }
    }
  });
  return { pageNumber, mode, width: 595, height: 842, rawText: "", tokens };
}

const extract = (...pages: ExtractedPageContent[]) => extractCertificatesFromPages("f", "t.pdf", pages);
const one = (...lines: Line[]) => extract(page(1, lines))[0];
const LOAD_LINE = "INTERNATIONAL LOAD LINE CERTIFICATE";

test.describe("dates", () => {
  for (const raw of [
    "18 July 2027", "18 Jul 2027", "18/07/2027", "18.07.2027", "18-07-2027", "2027-07-18",
    "July 18, 2027", "18th July 2027", "18-Jul-27", "2027/07/18",
  ]) {
    test(`reads ${raw}`, () => expect(parseFlexibleDate(raw)?.iso).toBe("2027-07-18"));
  }
  test("day comes first", () => expect(parseFlexibleDate("03/04/2027")?.iso).toBe("2027-04-03"));
  test("swaps when the second number cannot be a month", () =>
    expect(parseFlexibleDate("07/18/2027")?.iso).toBe("2027-07-18"));
  test("repairs OCR slips", () => {
    expect(parseFlexibleDate("l8/O7/2O27")?.iso).toBe("2027-07-18");
    expect(parseFlexibleDate("18 0ct 2027")?.iso).toBe("2027-10-18");
  });
  test("rejects impossible dates", () => expect(parseFlexibleDate("31 February 2027")).toBeNull());
  test("skips a footnote number before the date", () =>
    expect(findDatesInText("valid until 3) 18 July 2027").map((d) => d.parsed.iso)).toEqual(["2027-07-18"]));

  for (const label of ["Date of issue", "Issued on", "Issue Date", "Issued at Mumbai on"]) {
    test(`issued label: ${label}`, () =>
      expect(one(LOAD_LINE, `${label}: 5 March 2026`).issuedDate.value).toBe("05 Mar 2026"));
  }
  for (const label of ["Date of expiry", "Expiry date", "Valid until", "Valid to", "Expires on", "This certificate is valid until"]) {
    test(`expiry label: ${label}`, () =>
      expect(one(LOAD_LINE, `${label}: 5 March 2031`).expiryDate.value).toBe("05 Mar 2031"));
  }
  test("label and value in different table cells", () => {
    const r = one(LOAD_LINE, [[0.1, "Date of issue"], [0.6, "5 March 2026"]], [[0.1, "Valid until"]], [[0.1, "4 March 2031"]]);
    expect([r.issuedDate.value, r.expiryDate.value]).toEqual(["05 Mar 2026", "04 Mar 2031"]);
  });
  test("survey completion date is only a fallback, flagged", () => {
    const only = one(LOAD_LINE, "Completion date of the survey: 1 June 2025");
    expect([only.issuedDate.value, only.issuedDate.confidence]).toEqual(["01 Jun 2025", "Low"]);
    const both = one(LOAD_LINE, "Completion date of the survey: 1 June 2025", "Date of issue: 9 June 2025");
    expect(both.issuedDate.value).toBe("09 Jun 2025");
  });
  test("endorsement dates are not the expiry date", () => {
    const r = one(LOAD_LINE, "Valid until 5 March 2031", "Endorsement for annual surveys", "Valid until 1 April 2027");
    expect(r.expiryDate.value).toBe("05 Mar 2031");
  });
  test("expiry before issue is kept but flagged", () => {
    const r = one(LOAD_LINE, "Date of issue: 5 March 2026", "Valid until 4 March 2020");
    expect([r.expiryDate.value, r.expiryDate.confidence, r.issuedDate.confidence]).toEqual(["04 Mar 2020", "Low", "Low"]);
  });
  test("an issue date in the future is flagged", () =>
    expect(one(LOAD_LINE, "Date of issue: 5 March 2090").issuedDate.confidence).toBe("Low"));
});

test.describe("certificate number", () => {
  for (const label of ["Certificate No.", "Certificate Number", "Report No.", "Document No.", "Serial No.", "Reference No."]) {
    test(`label: ${label}`, () => expect(one(LOAD_LINE, `${label} AB-12345`).certificateNo.value).toBe("AB-12345"));
  }
  test("value on the next line", () =>
    expect(one(LOAD_LINE, "Certificate No.", "AB-12345").certificateNo.value).toBe("AB-12345"));
  test("value in the next cell", () =>
    expect(one(LOAD_LINE, [[0.1, "Certificate No."], [0.6, "AB-12345"]]).certificateNo.value).toBe("AB-12345"));
  for (const line of ["IMO Number: 9747297", "Official No: HK-6333", "Registration No: 55821", "Call Sign: VRY77", "Form No. RS/C1"]) {
    test(`never takes: ${line}`, () => {
      const r = one(LOAD_LINE, line);
      expect(r.certificateNo.value).toBe("");
      expect(recordNeedsReview(r)).toBe(true);
    });
  }
  test("ship ID is kept separately and never used", () => {
    const r = one(LOAD_LINE, "Official Number HK-6333", "Certificate No. HK-6333");
    expect([r.vesselId, r.certificateNo.value]).toEqual(["HK-6333", ""]);
  });
  test("a doubtful OCR number is flagged", () => {
    const r = extract(page(1, [LOAD_LINE, "Certificate No. 26Z.G072800-OPP"], "ocr"))[0];
    expect(r.certificateNo.confidence).toBe("Low");
  });
});

test.describe("certificate name", () => {
  test("dictionary match ignores case, spacing, line breaks and Chinese text", () => {
    expect(one("Minimum   safe MANNING certificate 最低安全人手編配證明書").certificateName.value).toBe("Minimum Safe Manning Certificate");
    expect(one("INTERNATIONAL OIL POLLUTION", "PREVENTION CERTIFICATE").certificateName.value).toBe(
      "International Oil Pollution Prevention Certificate"
    );
  });
  test("country line is not part of the title", () =>
    expect(one("Hong Kong, China", LOAD_LINE).certificateName.value).toBe("International Load Line Certificate"));
  for (const junk of ["FORM 1", "Hong Kong, China", "This certificate is valid until 3) 18 July 2027", "I hereby confirm the above"]) {
    test(`rejects: ${junk}`, () => {
      const r = one(junk, "Some other words");
      expect(r.certificateName.value).toBe("");
      expect(recordNeedsReview(r)).toBe(true);
    });
  }
  test("unknown title uses the heading", () =>
    expect(one("Crane Inspection Certificate", "Date of issue: 5 March 2026").certificateName.value).toBe("Crane Inspection Certificate"));
});

test.describe("one file = one certificate", () => {
  const first = page(1, [LOAD_LINE, "Certificate No. LL-1001", "Date of issue: 5 March 2026"]);
  test("supplement and endorsement pages attach to the parent", () => {
    const records = extract(
      first,
      page(2, ["Form A", "Supplement to the International Load Line Certificate", "Supplement No. SUP-9"]),
      page(3, ["Endorsement for annual surveys", "Date: 1 April 2027"])
    );
    expect(records).toHaveLength(1);
    expect([records[0].pageNumber, records[0].pageEndNumber]).toEqual([1, 3]);
  });
  test("new title with a different number splits", () => {
    const records = extract(first, page(2, ["MARITIME LABOUR CERTIFICATE", "Certificate No. MLC-2002"]));
    expect(records.map((r) => r.certificateNo.value)).toEqual(["LL-1001", "MLC-2002"]);
  });
  test("same number on a later page does not split", () =>
    expect(extract(first, page(2, [LOAD_LINE, "Certificate No. LL-1001"]))).toHaveLength(1));
  test("a second title without a number is flagged, not hidden", () => {
    const records = extract(first, page(2, ["MARITIME LABOUR CERTIFICATE", "Some text"]));
    expect(records).toHaveLength(1);
    expect(records[0].certificateName.confidence).toBe("Low");
    expect(records[0].certificateName.note).toContain("Maritime Labour");
  });
  test("a later title without a readable number is sent to OCR", () =>
    expect(pagesNeedingOcr([first, page(2, ["MARITIME LABOUR CERTIFICATE", "Some text"])])).toEqual([2]));
});

test.describe("status and editing", () => {
  const status = (value: string, iso?: string) =>
    computeCertificateStatus({ value, isoValue: iso, confidence: "High", edited: false });
  const inDays = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
  test("all five statuses", () => {
    expect(status("x", inDays(200))).toBe("Valid");
    expect(status("x", inDays(60))).toBe("Expiring Soon");
    expect(status("x", inDays(-5))).toBe("Expired");
    expect(status("No expiry")).toBe("No Expiry");
    expect(status("")).toBe("Unknown");
  });
  test("until further notice gives No Expiry", () => {
    const r = one(LOAD_LINE, "Valid until further notice");
    expect([r.expiryDate.value, computeCertificateStatus(r.expiryDate)]).toEqual(["No expiry", "No Expiry"]);
  });
  test("a type without expiry is not assumed when expiry is mentioned", () =>
    expect(one("Certificate of Registry", "Validity: see attached").expiryDate.value).toBe(""));
  test("edited values are marked and drive status", () => {
    const edited = normalizeEditedDateField({ value: "", confidence: "Low", edited: false }, "1/1/2020");
    expect([edited.value, edited.edited, computeCertificateStatus(edited)]).toEqual(["01 Jan 2020", true, "Expired"]);
  });
});

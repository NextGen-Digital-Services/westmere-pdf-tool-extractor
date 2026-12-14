/**
 * End-to-end test in a real browser.
 *
 *   npm run dev            (in another terminal)
 *   npm run test:e2e
 *
 * CERT_PDF_DIR    folder holding the files listed in tests/expected.json
 * CERT_SCAN_DIR   optional folder with image-only copies named "scan-<file>"
 * BASE_URL        default http://localhost:3000
 */
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { chromium } from "playwright";

const BASE = process.env.BASE_URL || "http://localhost:3000";
const PDF_DIR = process.env.CERT_PDF_DIR || path.join(os.homedir(), "Downloads");
const SCAN_DIR = process.env.CERT_SCAN_DIR;
const SHOTS = path.resolve("test-output");
const expected = JSON.parse(fs.readFileSync("tests/expected.json", "utf8"));
const FIELDS = ["certificateName", "certificateNo", "issuedDate", "expiryDate"];

fs.mkdirSync(SHOTS, { recursive: true });
let failures = 0;
const check = (ok, label, detail = "") => {
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${detail ? `  ${detail}` : ""}`);
};
const sha = (file) => createHash("sha256").update(fs.readFileSync(file)).digest("hex");

const browser = await chromium.launch({ channel: "chrome" });

async function openApp() {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    acceptDownloads: true,
  });
  const page = await context.newPage();
  page.on("pageerror", (err) => check(false, "page error", err.message));
  await page.goto(BASE, { waitUntil: "networkidle", timeout: 180000 });
  await page.waitForTimeout(1000);
  return { context, page };
}

async function upload(page, paths, doneCount) {
  const started = Date.now();
  await page.locator('input[type="file"]').first().setInputFiles(paths);
  await page.waitForFunction(
    (n) => (document.body.innerText.match(/· Done \(/g) || []).length >= n,
    doneCount,
    { timeout: 600000 }
  );
  await page.waitForTimeout(600);
  return (Date.now() - started) / 1000;
}

const readState = (page) =>
  page.evaluate(
    () =>
      new Promise((resolve) => {
        const open = indexedDB.open("certscan_db_v1");
        open.onsuccess = () => {
          const tx = open.result.transaction(["app_state", "pdf_blobs"]);
          const state = tx.objectStore("app_state").get("session");
          const keys = tx.objectStore("pdf_blobs").getAllKeys();
          tx.oncomplete = () =>
            resolve({ records: state.result?.records ?? [], blobCount: keys.result.length });
        };
      })
  );

const rows = (page) => page.locator("tbody tr");
const rowFor = (page, file) => rows(page).filter({ hasText: file });

async function checkRecords(page, prefix, label) {
  const { records } = await readState(page);
  check(records.length === expected.length, `${label}: ${expected.length} files give ${expected.length} rows`, `got ${records.length}`);
  let correct = 0;
  for (const exp of expected) {
    const rec = records.find((r) => r.fileName === prefix + exp.file);
    if (!rec) {
      check(false, `${label}: ${exp.file} has a row`);
      continue;
    }
    const range = [rec.pageNumber, rec.pageEndNumber ?? rec.pageNumber];
    check(String(range) === String(exp.pages), `${label}: ${exp.file} pages ${exp.pages.join("-")}`);
    for (const key of FIELDS) {
      const ok = rec[key].value === exp[key];
      // A wrong value is acceptable only if it is flagged for review.
      const flagged = !rec[key].value || rec[key].confidence === "Low";
      if (ok) correct++;
      const detail = `= "${rec[key].value}" [${rec[key].confidence}]`;
      if (!ok && flagged && label === "scanned") {
        console.log(`REVIEW ${label}: ${exp.file} ${key}  ${detail} expected "${exp[key]}" (shown with Review badge)`);
      } else {
        check(ok, `${label}: ${exp.file} ${key}`, ok ? detail : `${detail} expected "${exp[key]}"`);
      }
    }
    const status = await rows(page).filter({ hasText: prefix + exp.file }).locator("td").nth(6).innerText();
    check(status.trim() === exp.status, `${label}: ${exp.file} status`, `= ${status.trim()}`);
  }
  console.log(`      ${label}: ${correct}/${expected.length * FIELDS.length} fields correct`);
}

async function checkDownload(page, button, source, label) {
  const [download] = await Promise.all([page.waitForEvent("download"), button.click()]);
  const file = await download.path();
  check(
    download.suggestedFilename() === path.basename(source) && sha(file) === sha(source),
    label,
    `${download.suggestedFilename()} (${fs.statSync(file).size} bytes)`
  );
}

/* ---------------- the four certificates ---------------- */
const sources = expected.map((e) => path.join(PDF_DIR, e.file));
{
  const { context, page } = await openApp();
  for (let i = 0; i < sources.length; i++) {
    const seconds = await upload(page, sources[i], i + 1);
    check(i === 2 || seconds < 5, `speed: ${expected[i].file}`, `${seconds.toFixed(1)}s${i === 2 ? " (includes OCR start-up)" : ""}`);
  }
  await checkRecords(page, "", "text PDFs");
  await page.screenshot({ path: path.join(SHOTS, "1-results.png"), fullPage: true });

  const counters = await page.locator('[aria-label="Extraction summary"]').innerText();
  const flat = counters.replace(/\s+/g, " ");
  check(
    /4 Files processed/.test(flat) && /4 Certificates found/.test(flat) && /1 Valid/.test(flat) && /3 No expiry/.test(flat) && /0 Unknown/.test(flat),
    "counters match the table",
    flat
  );
  const badgeRows = await rows(page).filter({ hasText: "Review" }).count();
  check(flat.includes(`${badgeRows} Needs review`), "Needs review count matches badges", `${badgeRows} row(s)`);

  for (const [i, exp] of expected.entries()) {
    await checkDownload(page, rowFor(page, exp.file).getByRole("button", { name: /Download source PDF/ }), sources[i], `download from row: ${exp.file}`);
  }
  const queue = page.locator('[aria-label="Uploaded files queue"]');
  await checkDownload(page, queue.getByRole("button", { name: /Download source PDF/ }).first(), sources[0], "download from Processing Queue");

  await page.reload({ waitUntil: "networkidle" });
  await rows(page).first().waitFor();
  await checkDownload(page, rowFor(page, expected[3].file).getByRole("button", { name: /Download source PDF/ }), sources[3], "download after refresh");

  // Source viewer: highlights on the page where each value was found
  for (const [i, exp] of expected.entries()) {
    await rowFor(page, exp.file).getByRole("button", { name: /View source/ }).click();
    const dialog = page.getByRole("dialog");
    if (i === 3) await dialog.getByText("Expiry Date", { exact: true }).click();
    await page.waitForTimeout(2500);
    check((await dialog.locator("canvas + div").count()) > 0, `viewer highlights: ${exp.file}`);
    await page.screenshot({ path: path.join(SHOTS, `2-viewer-${i + 1}.png`) });
    await dialog.getByRole("button", { name: "Close source viewer" }).click();
  }

  // Edit, then re-process must ask first
  const iopp = rowFor(page, expected[3].file);
  await iopp.locator("td").nth(3).getByRole("button").click();
  await page.keyboard.press("Control+a");
  await page.keyboard.type("EDITED-123");
  await page.keyboard.press("Enter");
  check((await iopp.innerText()).includes("Edited"), "edited value is marked Edited");
  await queue.getByRole("button", { name: "Re-process" }).nth(3).click();
  check(await page.getByText("Overwrite edited values?").isVisible(), "re-process asks before overwriting");
  await page.getByRole("button", { name: "Cancel" }).click();
  check((await iopp.innerText()).includes("EDITED-123"), "cancel keeps the edit");

  // Delete row removes the stored file; uploading again restores it
  await rowFor(page, expected[0].file).getByRole("button", { name: /Delete certificate/ }).click();
  await page.waitForTimeout(600);
  check((await readState(page)).blobCount === 3, "delete row removes its stored file");
  const gone = queue.getByRole("button", { name: /Original file not available/ });
  check((await gone.count()) === 1 && (await gone.isDisabled()), "download disabled when original is gone");
  await page.screenshot({ path: path.join(SHOTS, "3-after-delete.png"), fullPage: true });
  await page.locator('input[type="file"]').first().setInputFiles(sources[0]);
  await rowFor(page, expected[0].file).waitFor({ timeout: 60000 });
  await page.waitForTimeout(600);
  check((await readState(page)).blobCount === 4, "uploading again restores the file");

  await page.getByRole("button", { name: "Clear all" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Clear all" }).click();
  await page.waitForTimeout(800);
  const cleared = await readState(page);
  check(cleared.blobCount === 0 && cleared.records.length === 0, "Clear all removes rows and stored files");
  await context.close();
}

/* ---------------- image-only (scanned) copies ---------------- */
if (SCAN_DIR) {
  const { context, page } = await openApp();
  const scans = expected.map((e) => path.join(SCAN_DIR, `scan-${e.file}`));
  const seconds = await upload(page, scans, scans.length);
  console.log(`      scanned copies took ${seconds.toFixed(0)}s for 14 pages`);
  await checkRecords(page, "scan-", "scanned");
  await page.screenshot({ path: path.join(SHOTS, "4-scanned.png"), fullPage: true });
  await context.close();
}

/* ---------------- bundled samples (regression) ---------------- */
{
  const { context, page } = await openApp();
  await page.getByRole("button", { name: "Try a sample" }).click();
  await page.waitForFunction(() => (document.body.innerText.match(/· Done \(/g) || []).length >= 3, null, { timeout: 300000 });
  await page.waitForTimeout(600);
  const { records } = await readState(page);
  const got = records
    .map((r) => [r.certificateName.value, r.certificateNo.value, r.issuedDate.value, r.expiryDate.value].join(" | "))
    .sort();
  const want = [
    "Electrical Safety & Lockout/Tagout Certification | ESL-2026-3318 | 01 Jun 2026 | 31 May 2028",
    "Fire Safety Compliance Certificate | FSC-DXB-2026-00941 | 20 Jan 2026 | 19 Jan 2027",
    "ISO 9001:2015 Quality Management System Certificate | ISO-9001/2025/48291 | 15 Mar 2025 | 14 Mar 2028",
    // Labelled "Reg. No": the PRD says a registration number is never a certificate number.
    "Occupational First Aid Certificate |  | 10 Jan 2024 | 09 Jan 2026",
  ];
  check(JSON.stringify(got) === JSON.stringify(want), "sample PDFs extract as before", JSON.stringify(got) === JSON.stringify(want) ? "" : `\n${got.join("\n")}`);
  await page.screenshot({ path: path.join(SHOTS, "5-samples.png"), fullPage: true });
  await context.close();
}

/* ---------------- two certificates inside one file ---------------- */
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), "certscan-e2e-"));
const openPdf = (data) => getDocument({ data: new Uint8Array(data), verbosity: 0 }).promise;
const pageTexts = async (data) => {
  const doc = await openPdf(data);
  const texts = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const content = await (await doc.getPage(p)).getTextContent();
    texts.push(content.items.map((i) => i.str).join(" "));
  }
  return texts;
};
async function merge(name, paths) {
  const [first, ...rest] = paths.map((p) => new Uint8Array(fs.readFileSync(p)));
  const doc = await openPdf(first);
  const bytes = await doc.extractPages([
    { document: null },
    ...rest.map((document) => ({ document })),
  ]);
  const target = path.join(TMP, name);
  fs.writeFileSync(target, bytes);
  return target;
}
const brief = (r) => `${r.pageNumber}-${r.pageEndNumber ?? r.pageNumber}:${r.certificateNo.value}:${r.issuedDate.value}:${r.expiryDate.value}`;
async function saved(button, page) {
  const [download] = await Promise.all([page.waitForEvent("download"), button.click()]);
  return { name: download.suggestedFilename(), data: fs.readFileSync(await download.path()) };
}

for (const combo of [
  { name: "iopp-plus-csr.pdf", parts: [3, 0], want: ["1-8:26ZG072800-OPP:18 Jun 2026:18 Jul 2027", "9-10:SRCSR-00029570:24 Jun 2026:No expiry"] },
  { name: "registry-plus-manning.pdf", parts: [1, 2], want: ["1-2:SRCOR-00020818:17 Jun 2026:No expiry", "3-4:CSMSM-00012269:17 Jun 2026:No expiry"] },
]) {
  const { context, page } = await openApp();
  const file = await merge(combo.name, combo.parts.map((i) => sources[i]));
  await upload(page, file, 1);
  const { records, blobCount } = await readState(page);
  const got = records.map(brief);
  check(JSON.stringify(got) === JSON.stringify(combo.want), `${combo.name}: split into two certificates`, got.join(" , "));
  check(blobCount === 1, `${combo.name}: one stored original for both rows`);

  const full = page.getByRole("button", { name: /Download source PDF/ });
  for (let i = 1; i < 3; i++) {
    const got = await saved(full.nth(i), page);
    check(got.name === combo.name && got.data.equals(fs.readFileSync(file)), `${combo.name}: row ${i} downloads the full original`);
  }
  const part = await saved(rows(page).nth(1).getByRole("button", { name: /this certificate only/ }), page);
  const [from, to] = combo.want[1].split(":")[0].split("-").map(Number);
  const partText = await pageTexts(part.data);
  const wholeText = (await pageTexts(fs.readFileSync(file))).slice(from - 1, to);
  check(JSON.stringify(partText) === JSON.stringify(wholeText), `${combo.name}: split PDF holds exactly that certificate's pages`, `${part.name}, ${partText.length} pages`);

  await rows(page).first().getByRole("button", { name: /Delete certificate/ }).click();
  await page.waitForTimeout(600);
  check((await readState(page)).blobCount === 1, `${combo.name}: file kept while another row uses it`);
  await context.close();
}

/* ---------------- ZIP of all originals ---------------- */
{
  const { context, page } = await openApp();
  const requests = [];
  context.on("request", (r) => requests.push(r));
  await upload(page, sources, 4);
  const zip = await saved(page.getByRole("button", { name: /Download all/ }), page);
  const entries = [];
  for (let at = 0; zip.data.readUInt32LE(at) === 0x04034b50; ) {
    const size = zip.data.readUInt32LE(at + 18);
    const nameLength = zip.data.readUInt16LE(at + 26);
    const start = at + 30 + nameLength;
    entries.push({ name: zip.data.toString("utf8", at + 30, at + 30 + nameLength), data: zip.data.subarray(start, start + size) });
    at = start + size;
  }
  fs.writeFileSync(path.join(SHOTS, zip.name), zip.data);
  check(
    entries.length === 4 && sources.every((s) => entries.some((e) => e.name === path.basename(s) && e.data.equals(fs.readFileSync(s)))),
    "ZIP holds the four unchanged originals",
    zip.name
  );

  // Exports, text view and debug view
  await page.getByRole("button", { name: "Export" }).click();
  const csv = await saved(page.getByRole("button", { name: /CSV/i }).or(page.getByRole("menuitem", { name: /CSV/i })).first(), page);
  const header = csv.data.toString("utf8").split("\r\n")[0];
  check(header.includes("Page") && header.includes("Needs Review") && csv.data.toString().includes("Pages 1-8"), "CSV export has page range and review flag");

  const uploads = requests.filter((r) => r.method() !== "GET" || r.postData());
  check(uploads.length === 0, "nothing is uploaded while processing", `${requests.length} requests, all GET`);

  await page.goto(`${BASE}?debug=1`, { waitUntil: "networkidle" });
  await rows(page).first().waitFor();
  await rows(page).first().getByRole("button", { name: /View source/ }).click();
  check((await page.getByRole("dialog").getByText(/^Rule:/).count()) === 4, "debug view shows the rule for each field");
  await page.getByRole("button", { name: "Close source viewer" }).click();

  // Edit all four fields: kept after refresh and used for status
  const today = new Date();
  const soon = new Date(today.getTime() + 45 * 86400000);
  const fmt = (d) => `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`;
  const edit = async (row, column, value) => {
    await rows(page).nth(row).locator("td").nth(column).getByRole("button").click();
    await page.keyboard.press("Control+a");
    if (value) await page.keyboard.type(value);
    else await page.keyboard.press("Delete");
    await page.keyboard.press("Enter");
  };
  await edit(0, 2, "My Certificate");
  await edit(0, 3, "NUM-42");
  await edit(0, 4, "1/2/2020");
  await edit(0, 5, fmt(soon));
  await edit(1, 5, "1/1/2021");
  await edit(2, 5, "");
  await page.waitForTimeout(800);
  await page.reload({ waitUntil: "networkidle" });
  await rows(page).first().waitFor();
  const text = await rows(page).first().innerText();
  check(["My Certificate", "NUM-42", "01 Feb 2020", "Expiring Soon"].every((v) => text.includes(v)) && (text.match(/Edited/g) || []).length === 4, "four edited fields are kept and drive the status");
  const flat = (await page.locator('[aria-label="Extraction summary"]').innerText()).replace(/\s+/g, " ");
  check(/1 Valid 1 Expiring soon 1 Expired 0 No expiry 1 Unknown 1 Needs review/.test(flat), "counters follow every status", flat);
  await page.screenshot({ path: path.join(SHOTS, "6-statuses.png"), fullPage: true });
  await page.getByRole("button", { name: "Text", exact: true }).click();
  check((await page.locator("pre").nth(2).innerText()).includes("Expiry Date: Not found [Review]"), "text view shows the review flag");
  await page.getByRole("button", { name: "Table", exact: true }).click();

  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(500);
  check(await page.locator("article").first().getByRole("button", { name: /Download source PDF/ }).isVisible(), "mobile card has the download button");
  await page.screenshot({ path: path.join(SHOTS, "7-mobile.png"), fullPage: true });
  await context.close();
}

/* ---------------- storage full ---------------- */
{
  const context = await browser.newContext();
  await context.addInitScript(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args) {
      if (this.name === "pdf_blobs") throw new DOMException("full", "QuotaExceededError");
      return put.apply(this, args);
    };
  });
  const page = await context.newPage();
  await page.goto(BASE, { waitUntil: "networkidle" });
  await page.waitForTimeout(1000);
  await upload(page, sources[0], 1);
  check(await page.getByText(/storage is full/i).isVisible(), "storage full shows a clear message");
  check(await page.getByRole("button", { name: /Original file not available/ }).first().isDisabled(), "storage full disables download");
  check((await rows(page).count()) === 1, "extraction still works when storage is full");
  await context.close();
}

/* ---------------- 10-page scanned PDF speed ---------------- */
if (SCAN_DIR) {
  const { context, page } = await openApp();
  const file = await merge("scan-10-pages.pdf", [3, 0].map((i) => path.join(SCAN_DIR, `scan-${expected[i].file}`)));
  const seconds = await upload(page, file, 1);
  check(seconds < 60, "scanned 10-page PDF under 60 seconds", `${seconds.toFixed(0)}s`);
  const { records } = await readState(page);
  check(records.length === 2, "scanned 10-page file splits into two certificates", records.map(brief).join(" , "));
  await context.close();
}
fs.rmSync(TMP, { recursive: true, force: true });

await browser.close();
console.log(failures ? `\n${failures} check(s) failed` : "\nAll checks passed");
process.exit(failures ? 1 : 0);

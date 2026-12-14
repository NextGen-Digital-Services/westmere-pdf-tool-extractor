/**
 * Scores extraction on your own certificate set (the PRD's 90% target).
 *
 *   npm run test:accuracy -- <folder of PDFs> <expected.json>
 *
 * expected.json has the same shape as tests/expected.json. Needs a running app
 * (BASE_URL, default http://localhost:3000).
 */
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";

const [dir, expectedPath] = process.argv.slice(2);
if (!dir || !expectedPath) {
  console.error("Usage: npm run test:accuracy -- <folder of PDFs> <expected.json>");
  process.exit(2);
}
const expected = JSON.parse(fs.readFileSync(expectedPath, "utf8"));
const FIELDS = ["certificateName", "certificateNo", "issuedDate", "expiryDate"];
const files = [...new Set(expected.map((e) => e.file))];

const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage();
await page.goto(process.env.BASE_URL || "http://localhost:3000", { waitUntil: "networkidle" });
await page.waitForTimeout(1000);
await page.locator('input[type="file"]').first().setInputFiles(files.map((f) => path.join(dir, f)));
await page.waitForFunction(
  (n) => (document.body.innerText.match(/· Done \(|· Failed/g) || []).length >= n,
  files.length,
  { timeout: 0 }
);
await page.waitForTimeout(800);
const records = await page.evaluate(
  () =>
    new Promise((resolve) => {
      const open = indexedDB.open("certscan_db_v1");
      open.onsuccess = () => {
        const req = open.result.transaction("app_state").objectStore("app_state").get("session");
        req.onsuccess = () => resolve(req.result?.records ?? []);
      };
    })
);
await browser.close();

let correct = 0;
let flagged = 0;
let silent = 0;
for (const exp of expected) {
  const rec = records.find(
    (r) => r.fileName === exp.file && (!exp.pages || r.pageNumber === exp.pages[0])
  );
  for (const key of FIELDS) {
    const field = rec?.[key];
    if (field && field.value === exp[key]) correct++;
    else if (field && (!field.value || field.confidence === "Low")) {
      flagged++;
      console.log(`review  ${exp.file} ${key}: "${field.value}" expected "${exp[key]}"`);
    } else {
      silent++;
      console.log(`WRONG   ${exp.file} ${key}: "${field?.value ?? "(no row)"}" expected "${exp[key]}"`);
    }
  }
}
const total = expected.length * FIELDS.length;
console.log(`\nRows: ${records.length} (expected ${expected.length})`);
console.log(`Correct ${correct}/${total} (${((100 * correct) / total).toFixed(1)}%), flagged for review ${flagged}, wrong without a flag ${silent}`);
process.exit(correct / total >= 0.9 && silent === 0 ? 0 : 1);

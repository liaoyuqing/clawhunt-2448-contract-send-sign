// 用 pdf.js 读取示例合同 PDF 的真实页数，结果写入 docs/checks/pdf-pages.log。
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const pdfPath = path.join(root, "public", "contracts", "contract-sample.pdf");

const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
const data = new Uint8Array(readFileSync(pdfPath));
const document = await pdfjs.getDocument({ data, useSystemFonts: false }).promise;
const firstPage = await document.getPage(1);
const viewport = firstPage.getViewport({ scale: 1 });

const lines = [
  "file | page_count | page_1_size_pt | source",
  `public/contracts/contract-sample.pdf | ${document.numPages} | ${viewport.width.toFixed(2)}x${viewport.height.toFixed(2)} | pdf.js ${pdfjs.version}`,
];

mkdirSync(path.join(root, "docs", "checks"), { recursive: true });
writeFileSync(path.join(root, "docs", "checks", "pdf-pages.log"), `${lines.join("\n")}\n`, "utf8");
console.log(lines.join("\n"));

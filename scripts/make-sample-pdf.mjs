// 生成仅用于演示的虚构合同 PDF（3 页，英文正文避免嵌入中文字体）。
// 纯 Node 实现，不引入额外依赖；输出 public/contracts/contract-sample.pdf。
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

const PAGE_WIDTH = 595.28;
const PAGE_HEIGHT = 841.89;

const PAGES = [
  {
    heading: "Membership Space Lease Contract",
    subtitle: "Contract No. HT-2026-0088  |  Fictional data for demonstration",
    lines: [
      "Lessor: Harborview Membership Space Operations (fictional)",
      "Lessee: Xingyu Creative Technology Co., Ltd. (fictional)",
      "Premises: Tower B, Floor 12, Unit 1203",
      "Lease term: 2026-03-01 to 2029-02-28 (36 months)",
      "Monthly rent: CNY 48,600.00 (tax included)",
      "Annual rent: CNY 583,200.00",
    ],
  },
  {
    heading: "Article 3  Payment and Deposit",
    subtitle: "Contract No. HT-2026-0088  |  Page 2 of 3",
    lines: [
      "3.1  The Lessee shall pay the first quarter rent within 5 working days",
      "     after this contract takes effect.",
      "3.2  Deposit: two months rent, CNY 97,200.00, refundable within 15",
      "     working days after the premises are returned in good condition.",
      "3.3  Total contract amount: CNY 1,749,600.00 for 36 months.",
      "3.4  Late payment attracts 0.05% per day of the outstanding amount.",
    ],
  },
  {
    heading: "Article 9  Signature Page",
    subtitle: "Contract No. HT-2026-0088  |  Page 3 of 3",
    lines: [
      "The Lessee signs first with a personal signature and a company seal.",
      "The Lessor confirms and seals afterwards on the e-signature platform.",
      "",
      "Lessee representative: ____________________   Date: ____________",
      "Lessor representative: ____________________   Date: ____________",
    ],
  },
];

function escapeText(text) {
  return text.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

function buildContentStream(page, index) {
  const parts = [];
  parts.push("q");
  parts.push("0.06 0.10 0.16 rg");
  parts.push(`0 ${PAGE_HEIGHT - 64} 6 64 re f`);
  parts.push("Q");
  parts.push("BT");
  parts.push("/F1 20 Tf");
  parts.push(`64 ${PAGE_HEIGHT - 118} Td`);
  parts.push(`(${escapeText(page.heading)}) Tj`);
  parts.push("ET");
  parts.push("BT");
  parts.push("/F1 10 Tf");
  parts.push(`64 ${PAGE_HEIGHT - 140} Td`);
  parts.push(`0.33 0.38 0.45 rg (${escapeText(page.subtitle)}) Tj`);
  parts.push("ET");
  parts.push("0.80 0.84 0.89 RG");
  parts.push("0.8 w");
  parts.push(`64 ${PAGE_HEIGHT - 156} m 531 ${PAGE_HEIGHT - 156} l S`);

  page.lines.forEach((line, lineIndex) => {
    if (!line) return;
    const y = PAGE_HEIGHT - 200 - lineIndex * 26;
    parts.push("BT");
    parts.push("/F1 12 Tf");
    parts.push("0.12 0.16 0.22 rg");
    parts.push(`64 ${y} Td`);
    parts.push(`(${escapeText(line)}) Tj`);
    parts.push("ET");
  });

  parts.push("BT");
  parts.push("/F1 9 Tf");
  parts.push("0.45 0.50 0.56 rg");
  parts.push(`64 48 Td`);
  parts.push(`(Fictional sample contract for UI demonstration - page ${index + 1} of ${PAGES.length}) Tj`);
  parts.push("ET");

  return parts.join("\n");
}

const objects = [];
function addObject(body) {
  objects.push(body);
  return objects.length;
}

addObject("<< /Type /Catalog /Pages 2 0 R >>");
addObject("<< /Type /Pages /Kids [] /Count 0 >>");
addObject("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");

const pageObjectNumbers = [];
PAGES.forEach((page, index) => {
  const content = Buffer.from(buildContentStream(page, index), "latin1");
  const pageNumber = addObject("");
  pageObjectNumbers.push(pageNumber);
  const contentNumber = addObject(
    `<< /Length ${content.length} >>\nstream\n${content.toString("latin1")}\nendstream`,
  );
  objects[pageNumber - 1] =
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_WIDTH.toFixed(2)} ${PAGE_HEIGHT.toFixed(2)}] ` +
    `/Resources << /Font << /F1 3 0 R >> >> /Contents ${contentNumber} 0 R >>`;
});

objects[1] = `<< /Type /Pages /Kids [${pageObjectNumbers.map((n) => `${n} 0 R`).join(" ")}] /Count ${PAGES.length} >>`;

const header = Buffer.from("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n", "latin1");
const chunks = [header];
let offset = header.length;
const offsets = [];

objects.forEach((body, index) => {
  offsets.push(offset);
  const chunk = Buffer.from(`${index + 1} 0 obj\n${body}\nendobj\n`, "latin1");
  chunks.push(chunk);
  offset += chunk.length;
});

const xrefOffset = offset;
let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
offsets.forEach((value) => {
  xref += `${String(value).padStart(10, "0")} 00000 n \n`;
});
xref += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
chunks.push(Buffer.from(xref, "latin1"));

const outputDir = path.resolve(import.meta.dirname, "..", "public", "contracts");
mkdirSync(outputDir, { recursive: true });
const outputPath = path.join(outputDir, "contract-sample.pdf");
writeFileSync(outputPath, Buffer.concat(chunks));
console.log(`wrote ${outputPath} (${PAGES.length} pages)`);

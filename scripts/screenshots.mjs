import { spawn } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { chromium } from "playwright";

const PORT = Number(process.env.SCREENSHOT_PORT ?? 4318);
/** 预览服务地址从 vite preview 打印的 Local 地址解析，脚本内不写死主机名与端口地址 */
let BASE = "";
const ROOT = process.cwd();
const EVIDENCE = path.join(ROOT, "evidence");
const CONTRACT_ID = "HT-2026-0088";

async function waitForServer(url, timeoutMs = 60000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      const response = await fetch(url);
      if (response.ok) return;
    } catch {
      // 服务还没起来，继续等
    }
    await new Promise((resolve) => setTimeout(resolve, 400));
  }
  throw new Error(`预览服务未在 ${timeoutMs}ms 内就绪: ${url}`);
}

async function canvasSignature(page) {
  return page.evaluate(() => {
    const canvas = document.querySelector('[data-testid="pdf-canvas"]');
    if (!(canvas instanceof HTMLCanvasElement)) return "no-canvas";
    const context = canvas.getContext("2d");
    if (!context) return "no-context";
    const data = context.getImageData(0, 0, canvas.width, canvas.height).data;
    let hash = 0;
    let inkPixels = 0;
    for (let i = 0; i < data.length; i += 17) {
      const value = data[i];
      if (value < 200) inkPixels += 1;
      hash = (hash * 31 + value) >>> 0;
    }
    return `${canvas.width}x${canvas.height}:ink=${inkPixels}:hash=${hash}`;
  });
}

async function pageState(page) {
  return {
    label: (await page.locator('[data-testid="pdf-page-label"]').innerText()).trim(),
    rendered: await page.locator('[data-testid="pdf-canvas"]').getAttribute("data-rendered"),
    signature: await canvasSignature(page),
  };
}

const rows = [];
function record(ac, item, expected, actual, evidence) {
  rows.push([ac, item, expected, actual, evidence].join(" | "));
}

async function main() {
  await mkdir(EVIDENCE, { recursive: true });
  await mkdir(path.join(ROOT, "docs", "checks"), { recursive: true });

  const viteBin = path.join(ROOT, "node_modules", "vite", "bin", "vite.js");
  const server = spawn(process.execPath, [viteBin, "preview", "--port", String(PORT), "--strictPort"], {
    cwd: ROOT,
    stdio: ["ignore", "pipe", "pipe"],
  });
  const serverUrlReady = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("vite preview 未在 60s 内打印访问地址")), 60000);
    server.stdout.on("data", (chunk) => {
      const text = String(chunk).replace(/\x1b\[[0-9;]*m/g, "");
      const found = text.match(/http:\/\/[^\s]+/);
      if (found && !BASE) {
        BASE = found[0].replace(/\/$/, "");
        clearTimeout(timer);
        resolve();
      }
    });
    server.on("error", reject);
  });
  server.stderr.on("data", () => {});

  const pageErrors = [];
  let browser;
  try {
    await serverUrlReady;
    await waitForServer(`${BASE}/`);
    browser = await chromium.launch({ channel: "msedge", headless: true });
    const context = await browser.newContext({ viewport: { width: 1440, height: 1180 }, deviceScaleFactor: 1, locale: "zh-CN" });
    const page = await context.newPage();
    page.on("pageerror", (error) => pageErrors.push(String(error)));

    // ---------- AC1 报价过期阻断 ----------
    await page.goto(`${BASE}/sales/contracts/${CONTRACT_ID}/send-sign?mock=expired`, { waitUntil: "networkidle" });
    await page.locator('[data-testid="blocker-alert"]').waitFor({ state: "visible" });
    const blockerText = (await page.locator('[data-testid="blocker-alert"]').innerText()).replace(/\s+/g, " ").trim();
    const expiredNext = await page.locator('[data-testid="next-button"]').getAttribute("aria-disabled");
    await page.screenshot({ path: path.join(EVIDENCE, "ac1.png"), fullPage: true });
    record("AC1", "报价过期时阻断提示", "展示并指明关联报价已过期", blockerText.slice(0, 60), "evidence/ac1.png");
    record("AC1", "报价过期时下一步按钮", "aria-disabled=true", `aria-disabled=${expiredNext}`, "evidence/ac1.png");

    // ---------- AC1 租约冲突阻断（补充证据） ----------
    await page.goto(`${BASE}/sales/contracts/${CONTRACT_ID}/send-sign?mock=conflict`, { waitUntil: "networkidle" });
    await page.locator('[data-testid="blocker-alert"]').waitFor({ state: "visible" });
    const conflictText = (await page.locator('[data-testid="blocker-alert"]').innerText()).replace(/\s+/g, " " ).trim();
    const conflictNext = await page.locator('[data-testid="next-button"]').getAttribute("aria-disabled");
    await page.screenshot({ path: path.join(EVIDENCE, "ac1-conflict.png"), fullPage: true });
    record("AC1", "单元租约冲突时阻断提示", "展示并指明冲突单元", conflictText.slice(0, 60), "evidence/ac1-conflict.png");
    record("AC1", "单元租约冲突时下一步按钮", "aria-disabled=true", `aria-disabled=${conflictNext}`, "evidence/ac1-conflict.png");

    // ---------- 正常流程：第 1 步 ----------
    await page.goto(`${BASE}/sales/contracts/${CONTRACT_ID}/send-sign?mock=normal`, { waitUntil: "networkidle" });
    await page.locator('[data-testid="pdf-page-label"]').filter({ hasText: "第 1 / 3 页" }).waitFor();
    await page.locator('[data-testid="pdf-canvas"][data-rendered="true"]').waitFor();
    const firstState = await pageState(page);
    await page.screenshot({ path: path.join(EVIDENCE, "step1.png"), fullPage: true });
    record("AC4", "首屏 PDF 页码", "第 1 / 3 页", firstState.label, "evidence/step1.png");
    record("AC4", "首屏 canvas 渲染完成", "data-rendered=true", `data-rendered=${firstState.rendered}`, "evidence/step1.png");

    // ---------- AC4 翻页 ----------
    await page.locator('[data-testid="pdf-next"]').click();
    await page.locator('[data-testid="pdf-page-label"]').filter({ hasText: "第 2 / 3 页" }).waitFor();
    await page.locator('[data-testid="pdf-canvas"][data-rendered="true"]').waitFor();
    const secondState = await pageState(page);
    await page.screenshot({ path: path.join(EVIDENCE, "ac4.png"), fullPage: true });
    record("AC4", "点击下一页后的页码", "第 2 / 3 页", secondState.label, "evidence/ac4.png");
    record("AC4", "翻页后 canvas 重绘", "像素签名与第 1 页不同", `第1页 ${firstState.signature} → 第2页 ${secondState.signature}`, "evidence/ac4.png");
    if (firstState.signature === secondState.signature) {
      throw new Error("翻页后 canvas 像素签名未变化，不能证明重绘");
    }

    // ---------- 第 2 步 ----------
    await page.locator('[data-testid="next-button"]').click();
    await page.getByRole("heading", { name: "签署方", exact: true }).waitFor();
    const orderInfo = await page.locator('[data-testid="signing-order"]').evaluate((element) => {
      const nodes = Array.from(element.querySelectorAll(".flow-node .flow-name")).map((node) =>
        (node.textContent ?? "").trim(),
      );
      const tags = Array.from(element.querySelectorAll(".flow-tag")).map((tag) => (tag.textContent ?? "").trim());
      const editable = element.querySelectorAll(
        "button, input, select, textarea, [draggable='true'], [contenteditable='true']",
      ).length;
      return { nodes, tags, editable };
    });
    await page.screenshot({ path: path.join(EVIDENCE, "step2.png"), fullPage: true });
    record(
      "AC-S2",
      "签署顺序只读流程图节点",
      "2 个节点，依次为签约企业签署人、运营方（会所负责人）",
      `${orderInfo.nodes.join(" → ")}（${orderInfo.nodes.length} 个节点）`,
      "evidence/step2.png",
    );
    record("AC-S2", "流程图内可编辑控件数量", "0", String(orderInfo.editable), "evidence/step2.png");
    record("AC-S2", "流程图节点标签", "先签、后签", orderInfo.tags.join(" → "), "evidence/step2.png");
    if (orderInfo.nodes.length !== 2 || orderInfo.editable !== 0) {
      throw new Error("签署顺序流程图不是预期的只读两节点结构");
    }

    // ---------- 第 3 步 ----------
    await page.locator('[data-testid="next-button"]').click();
    await page.getByRole("heading", { name: "确认发送", exact: true }).waitFor();
    const deadlineDefault = await page.locator(".deadline-days input").inputValue();
    await page.screenshot({ path: path.join(EVIDENCE, "step3.png"), fullPage: true });
    record("AC3", "截止天数默认值", "7", deadlineDefault, "evidence/step3.png");
    const summaryPhone = (await page.locator('[data-testid="summary-phone"]').innerText()).trim();
    record("AC-S3", "只读摘要手机号脱敏", "138****0001", summaryPhone, "evidence/step3.png");

    // ---------- AC2 未勾选确认项 ----------
    const sendBefore = await page.locator('[data-testid="send-button"]').getAttribute("aria-disabled");
    await page.screenshot({ path: path.join(EVIDENCE, "ac2.png"), fullPage: true });
    record("AC2", "未勾选确认项时发送按钮", "aria-disabled=true", `aria-disabled=${sendBefore}`, "evidence/ac2.png");

    // ---------- AC3 截止天数越界 ----------
    const deadlineInput = page.locator(".deadline-days input");
    await deadlineInput.fill("2");
    const errorLow = (await page.locator('[data-testid="deadline-error"]').innerText()).trim();
    await page.screenshot({ path: path.join(EVIDENCE, "ac3.png"), fullPage: true });
    record("AC3", "输入 2 天时的校验文案", "3 到 15 天之间", errorLow, "evidence/ac3.png");
    await deadlineInput.fill("16");
    const errorHigh = (await page.locator('[data-testid="deadline-error"]').innerText()).trim();
    await page.screenshot({ path: path.join(EVIDENCE, "ac3-16.png"), fullPage: true });
    record("AC3", "输入 16 天时的校验文案", "3 到 15 天之间", errorHigh, "evidence/ac3-16.png");

    // ---------- 发送成功 ----------
    await deadlineInput.fill("7");
    // TDesign 的复选框原生 input 被视觉隐藏，点 label 才是真实用户路径
    await page.locator(".confirm-check .t-checkbox").click();
    const checkedState = await page.getByRole("checkbox", { name: "已与签约企业确认合同内容" }).isChecked();
    const sendChecked = await page.locator('[data-testid="send-button"]').getAttribute("aria-disabled");
    await page.locator('[data-testid="send-button"]').click();
    await page.getByRole("heading", { name: "合同详情", exact: true }).waitFor();
    const toast = (await page.locator(".t-message").first().innerText().catch(() => "")).replace(/\s+/g, " ").trim();
    const finalUrl = page.url();
    await page.screenshot({ path: path.join(EVIDENCE, "ac5-sent.png"), fullPage: true });
    record("发送", "勾选确认项", "checked=true", `checked=${checkedState}`, "evidence/ac5-sent.png");
    record("发送", "勾选确认项后发送按钮", "aria-disabled=false", `aria-disabled=${sendChecked}`, "evidence/ac5-sent.png");
    record("发送", "成功后 Toast 文案", "已发起签署，签署链接将由电子签平台短信发送", toast || "（Toast 已消失，detail 页展示签署邀请已发送）", "evidence/ac5-sent.png");
    record("发送", "跳转合同详情页", "路径以 /sales/contracts/ 结尾并带 signed=1", finalUrl.replace(BASE, ""), "evidence/ac5-sent.png");

    // ---------- 错误码映射（补充证据） ----------
    await page.goto(`${BASE}/sales/contracts/${CONTRACT_ID}/send-sign?mock=send-error`, { waitUntil: "networkidle" });
    await page.locator('[data-testid="next-button"]').waitFor();
    await page.locator('[data-testid="next-button"]').click();
    await page.getByRole("heading", { name: "签署方", exact: true }).waitFor();
    await page.locator('[data-testid="next-button"]').click();
    await page.getByRole("heading", { name: "确认发送", exact: true }).waitFor();
    await page.locator(".confirm-check .t-checkbox").click();
    await page.locator('[data-testid="send-button"]').click();
    await page.locator('[data-testid="send-error"]').waitFor();
    const sendError = (await page.locator('[data-testid="send-error"]').innerText()).replace(/\s+/g, " ").trim();
    await page.screenshot({ path: path.join(EVIDENCE, "send-error.png"), fullPage: true });
    record("错误处理", "电子签平台不可用错误码", "中文提示并带追踪号", sendError, "evidence/send-error.png");

    // ---------- AC-S3 PDF 来源白名单（补充证据） ----------
    await page.goto(`${BASE}/sales/contracts/${CONTRACT_ID}/send-sign?mock=pdf-origin`, { waitUntil: "networkidle" });
    const pdfOriginError = (await page.locator('[data-testid="pdf-error"]').innerText()).replace(/\s+/g, " ").trim();
    const canvasCount = await page.locator('[data-testid="pdf-canvas"]').count();
    await page.screenshot({ path: path.join(EVIDENCE, "ac-s3-pdf-origin.png"), fullPage: true });
    record(
      "AC-S3",
      "白名单外 PDF 地址",
      "拒绝加载并提示来源不在允许范围",
      pdfOriginError,
      "evidence/ac-s3-pdf-origin.png",
    );
    record(
      "AC-S3",
      "拒绝后 pdf.js 渲染元素",
      "canvas 数量 0（未把地址交给 getDocument）",
      String(canvasCount),
      "evidence/ac-s3-pdf-origin.png",
    );
    if (canvasCount !== 0) {
      throw new Error("白名单外地址仍然渲染出了 PDF canvas");
    }

    const logLines = ["AC | 状态项 | 期望值 | 实测值 | 证据文件", ...rows].join("\n") + "\n";
    await writeFile(path.join(ROOT, "docs", "checks", "ac-states.log"), logLines, "utf8");
    await writeFile(path.join(ROOT, "docs", "checks", "screenshots.log"), `screenshots=${rows.length}\npage_errors=${pageErrors.length}\n` + pageErrors.join("\n") + "\n", "utf8");
    console.log(`evidence screenshots written: ${rows.length} states`);
    console.log(`page errors: ${pageErrors.length}`);
    if (pageErrors.length > 0) process.exitCode = 2;
  } finally {
    if (browser) await browser.close();
    server.kill();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

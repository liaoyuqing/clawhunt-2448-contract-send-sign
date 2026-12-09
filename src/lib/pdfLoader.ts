import type { PdfDocumentLike } from "../components/contract/pdfTypes";
import { assertAllowedPdfUrl, parseAllowedOrigins } from "./pdfSource";

/**
 * pdf.js 加载入口。worker 由 Vite 以 ?url 方式产出独立资源文件并交给 pdf.js，
 * 因此开发与构建产物都不依赖第三方 CDN。
 */
export async function loadPdfDocument(src: string): Promise<PdfDocumentLike> {
  // 双保险：即使调用方绕过 PdfPreview，也不会把未通过白名单的地址交给 pdf.js
  const appOrigin = typeof window !== "undefined" && window.location ? window.location.origin : "";
  assertAllowedPdfUrl(src, appOrigin, parseAllowedOrigins(import.meta.env.VITE_ALLOWED_PDF_ORIGINS));
  const pdfjs = await import("pdfjs-dist");
  const workerUrl = (await import("pdfjs-dist/build/pdf.worker.min.mjs?url")).default;
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
  const document = await pdfjs.getDocument({ url: src }).promise;
  return document as unknown as PdfDocumentLike;
}

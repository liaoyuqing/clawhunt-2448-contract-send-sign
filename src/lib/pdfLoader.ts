import type { PdfDocumentLike } from "../components/contract/pdfTypes";

/**
 * pdf.js 加载入口。worker 由 Vite 以 ?url 方式产出独立资源文件并交给 pdf.js，
 * 因此开发与构建产物都不依赖第三方 CDN。
 */
export async function loadPdfDocument(src: string): Promise<PdfDocumentLike> {
  const pdfjs = await import("pdfjs-dist");
  const workerUrl = (await import("pdfjs-dist/build/pdf.worker.min.mjs?url")).default;
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
  const document = await pdfjs.getDocument({ url: src }).promise;
  return document as unknown as PdfDocumentLike;
}

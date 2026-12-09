/** 与 pdfjs-dist 的 PDFDocumentProxy/PDFPageProxy 结构兼容的最小接口，便于测试注入替身。 */
export interface PdfViewportLike {
  width: number;
  height: number;
}

export interface PdfPageRenderTask {
  promise: Promise<void>;
  cancel?: () => void;
}

export interface PdfPageLike {
  getViewport(params: { scale: number }): PdfViewportLike;
  render(params: {
    canvasContext: CanvasRenderingContext2D;
    viewport: PdfViewportLike;
    transform?: number[];
  }): PdfPageRenderTask;
}

export interface PdfDocumentLike {
  numPages: number;
  getPage(pageNumber: number): Promise<PdfPageLike>;
}

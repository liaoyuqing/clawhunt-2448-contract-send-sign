import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button, Input } from "tdesign-react";
import { isAllowedPdfUrl, parseAllowedOrigins, PDF_ORIGIN_REJECT_MESSAGE } from "../../lib/pdfSource";
import type { PdfDocumentLike } from "./pdfTypes";

export interface PdfPreviewProps {
  src: string;
  title?: string;
  /** 测试或自定义数据源可注入；默认走 pdf.js */
  loadDocument?: (src: string) => Promise<PdfDocumentLike>;
  /** 额外的 PDF 来源白名单；不传时读取 VITE_ALLOWED_PDF_ORIGINS */
  allowedOrigins?: string[];
}

type LoadStatus = "loading" | "ready" | "error";

const MIN_ZOOM = 0.5;
const MAX_ZOOM = 2;
const ZOOM_STEP = 0.25;

async function defaultLoadDocument(src: string): Promise<PdfDocumentLike> {
  const { loadPdfDocument } = await import("../../lib/pdfLoader");
  return loadPdfDocument(src);
}

export default function PdfPreview({ src, title = "合同正文", loadDocument, allowedOrigins }: PdfPreviewProps) {
  const [pdfDocument, setPdfDocument] = useState<PdfDocumentLike | null>(null);
  const [status, setStatus] = useState<LoadStatus>("loading");
  const [page, setPage] = useState(1);
  const [pageInput, setPageInput] = useState("1");
  const [numPages, setNumPages] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [fitScale, setFitScale] = useState(1);
  const [renderedPage, setRenderedPage] = useState(0);
  const [errorMessage, setErrorMessage] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const renderTaskRef = useRef<{ cancel?: () => void } | null>(null);
  const configuredOrigins = useMemo(
    () => allowedOrigins ?? parseAllowedOrigins(import.meta.env.VITE_ALLOWED_PDF_ORIGINS),
    [allowedOrigins],
  );

  useEffect(() => {
    let cancelled = false;
    setStatus("loading");
    setPdfDocument(null);
    setPage(1);
    setPageInput("1");
    setNumPages(0);
    setZoom(1);
    setRenderedPage(0);
    setErrorMessage("");

    // 先做来源校验，未通过白名单的地址不会交给 pdf.js
    const appOrigin = typeof window !== "undefined" && window.location ? window.location.origin : "";
    if (!isAllowedPdfUrl(src, appOrigin, configuredOrigins)) {
      setStatus("error");
      setErrorMessage(PDF_ORIGIN_REJECT_MESSAGE);
      return () => {
        cancelled = true;
      };
    }

    const loader = loadDocument ?? defaultLoadDocument;
    loader(src)
      .then(async (document) => {
        if (cancelled) return;
        const paneWidth = containerRef.current?.clientWidth ?? 0;
        let scale = 1;
        try {
          const firstPage = await document.getPage(1);
          const baseViewport = firstPage.getViewport({ scale: 1 });
          if (paneWidth > 0 && baseViewport.width > 0) {
            scale = Math.min(1.6, Math.max(0.5, (paneWidth - 2) / baseViewport.width));
          }
        } catch {
          scale = 1;
        }
        if (cancelled) return;
        setNumPages(document.numPages);
        setFitScale(scale);
        setPdfDocument(document);
        setStatus("ready");
      })
      .catch(() => {
        if (cancelled) return;
        setStatus("error");
        setErrorMessage("合同文件加载失败，请重新生成");
      });

    return () => {
      cancelled = true;
    };
  }, [src, loadDocument, reloadKey, configuredOrigins]);

  const scale = fitScale * zoom;

  useEffect(() => {
    if (!pdfDocument) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    let cancelled = false;

    const paint = async () => {
      const pdfPage = await pdfDocument.getPage(page);
      if (cancelled) return;
      const viewport = pdfPage.getViewport({ scale });
      const ratio = typeof window !== "undefined" && window.devicePixelRatio ? window.devicePixelRatio : 1;
      canvas.width = Math.max(1, Math.floor(viewport.width * ratio));
      canvas.height = Math.max(1, Math.floor(viewport.height * ratio));
      canvas.style.width = `${Math.floor(viewport.width)}px`;
      canvas.style.height = `${Math.floor(viewport.height)}px`;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("canvas 2d unavailable");
      context.clearRect(0, 0, canvas.width, canvas.height);
      const task = pdfPage.render({
        canvasContext: context,
        viewport,
        transform: ratio !== 1 ? [ratio, 0, 0, ratio, 0, 0] : undefined,
      });
      renderTaskRef.current = task;
      await task.promise;
      if (!cancelled) setRenderedPage(page);
    };

    paint().catch(() => {
      if (cancelled) return;
      setStatus("error");
      setErrorMessage("合同文件渲染失败，请重新生成");
    });

    return () => {
      cancelled = true;
      const task = renderTaskRef.current;
      renderTaskRef.current = null;
      if (task?.cancel) {
        try {
          task.cancel();
        } catch {
          // 已完成的渲染任务无需取消
        }
      }
    };
  }, [pdfDocument, page, scale]);

  const goToPage = useCallback(
    (nextPage: number) => {
      const maxPage = numPages || 1;
      const target = Math.min(maxPage, Math.max(1, nextPage));
      setPage(target);
      setPageInput(String(target));
    },
    [numPages],
  );

  const commitPageInput = useCallback(() => {
    const parsed = Number.parseInt(pageInput, 10);
    if (Number.isNaN(parsed)) {
      setPageInput(String(page));
      return;
    }
    goToPage(parsed);
  }, [pageInput, page, goToPage]);

  const changeZoom = (delta: number) => {
    setZoom((current) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Number((current + delta).toFixed(2)))));
  };

  return (
    <div className="pdf-preview" data-testid="pdf-preview">
      <div className="pdf-preview-head">
        <h2 className="pane-title">{title}</h2>
        <span className="pdf-preview-meta">pdf.js 渲染 · 支持翻页与缩放</span>
      </div>

      <div className="pdf-toolbar" aria-label="PDF 预览工具栏">
        <div className="pdf-toolbar-group">
          <Button
            size="small"
            variant="outline"
            data-testid="pdf-prev"
            aria-disabled={status !== "ready" || page <= 1}
            disabled={status !== "ready" || page <= 1}
            onClick={() => goToPage(page - 1)}
          >
            上一页
          </Button>
          <span className="pdf-page-label" data-testid="pdf-page-label" aria-live="polite">
            {status === "ready" ? `第 ${page} / ${numPages} 页` : "合同加载中…"}
          </span>
          <Button
            size="small"
            variant="outline"
            data-testid="pdf-next"
            aria-disabled={status !== "ready" || page >= numPages}
            disabled={status !== "ready" || page >= numPages}
            onClick={() => goToPage(page + 1)}
          >
            下一页
          </Button>
        </div>

        <div className="pdf-toolbar-group">
          <span className="pdf-toolbar-label">跳至</span>
          <Input
            className="pdf-page-input"
            size="small"
            value={pageInput}
            onChange={(value) => setPageInput(String(value))}
            onBlur={commitPageInput}
            onKeydown={(_value, context) => {
              if (context.e.key === "Enter") commitPageInput();
            }}
          />
          <span className="pdf-toolbar-label">页</span>
          <Button size="small" variant="outline" disabled={zoom <= MIN_ZOOM} onClick={() => changeZoom(-ZOOM_STEP)}>
            缩小
          </Button>
          <span className="pdf-zoom-label" data-testid="pdf-zoom-label">
            {Math.round(zoom * 100)}%
          </span>
          <Button size="small" variant="outline" disabled={zoom >= MAX_ZOOM} onClick={() => changeZoom(ZOOM_STEP)}>
            放大
          </Button>
        </div>
      </div>

      <div className="pdf-canvas-wrap" ref={containerRef} data-page={page}>
        {status === "error" ? (
          <div className="pdf-error" data-testid="pdf-error">
            <p>{errorMessage}</p>
            <Button size="small" theme="primary" onClick={() => setReloadKey((key) => key + 1)}>
              重试
            </Button>
          </div>
        ) : (
          <canvas
            ref={canvasRef}
            className="pdf-canvas"
            data-testid="pdf-canvas"
            data-rendered={renderedPage === page ? "true" : "false"}
            aria-label={`合同 PDF 第 ${page} 页`}
          />
        )}
        {status === "loading" && <p className="pdf-loading">合同 PDF 加载中…</p>}
      </div>
    </div>
  );
}

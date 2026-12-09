import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import PdfPreview from "../components/contract/PdfPreview";
import type { PdfDocumentLike, PdfPageLike, PdfViewportLike } from "../components/contract/pdfTypes";

interface RenderRecord {
  page: number;
  canvas: HTMLCanvasElement;
  width: number;
}

function makeFakeDocument(numPages: number) {
  const renders: RenderRecord[] = [];
  const document: PdfDocumentLike = {
    numPages,
    async getPage(pageNumber: number): Promise<PdfPageLike> {
      return {
        getViewport: ({ scale }): PdfViewportLike => ({ width: 595 * scale, height: 842 * scale }),
        render: ({ canvasContext, viewport }) => {
          renders.push({ page: pageNumber, canvas: canvasContext.canvas, width: viewport.width });
          canvasContext.fillStyle = "#111111";
          canvasContext.fillRect(0, 0, 8, 8);
          return { promise: Promise.resolve() };
        },
      };
    },
  };
  return { document, renders };
}

async function renderPreview(numPages = 3) {
  const { document, renders } = makeFakeDocument(numPages);
  const loadDocument = async () => document;
  const utils = render(<PdfPreview src="/contracts/contract-sample.pdf" loadDocument={loadDocument} />);
  await screen.findByText(`第 1 / ${numPages} 页`);
  await waitFor(() => expect(renders).toHaveLength(1));
  return { ...utils, renders, numPages };
}

describe("PdfPreview 翻页与缩放（AC4）", () => {
  it("reads page count from the document and paints page 1 to the canvas", async () => {
    const { renders } = await renderPreview(3);
    const canvas = screen.getByTestId("pdf-canvas") as HTMLCanvasElement;
    expect(canvas).toBeInTheDocument();
    expect(renders[0].page).toBe(1);
    expect(renders[0].canvas).toBe(canvas);
    await waitFor(() => expect(canvas.dataset.rendered).toBe("true"));
    expect(canvas.width).toBe(595);
    expect(canvas.height).toBe(842);
  });

  it("pages forward, repaints the canvas and disables next on the last page", async () => {
    const user = userEvent.setup();
    const { renders } = await renderPreview(3);
    const canvas = screen.getByTestId("pdf-canvas") as HTMLCanvasElement;

    await user.click(screen.getByTestId("pdf-next"));
    await screen.findByText("第 2 / 3 页");
    await waitFor(() => expect(renders.some((record) => record.page === 2)).toBe(true));
    expect(renders[renders.length - 1].page).toBe(2);
    expect(renders[renders.length - 1].canvas).toBe(canvas);
    await waitFor(() => expect(canvas.dataset.rendered).toBe("true"));

    await user.click(screen.getByTestId("pdf-next"));
    await screen.findByText("第 3 / 3 页");
    await waitFor(() => expect(renders.some((record) => record.page === 3)).toBe(true));
    expect(screen.getByTestId("pdf-next")).toHaveAttribute("aria-disabled", "true");
  });

  it("pages back and disables previous on the first page", async () => {
    const user = userEvent.setup();
    await renderPreview(3);
    expect(screen.getByTestId("pdf-prev")).toHaveAttribute("aria-disabled", "true");
    await user.click(screen.getByTestId("pdf-next"));
    await screen.findByText("第 2 / 3 页");
    await user.click(screen.getByTestId("pdf-prev"));
    await screen.findByText("第 1 / 3 页");
    expect(screen.getByTestId("pdf-prev")).toHaveAttribute("aria-disabled", "true");
  });

  it("clamps a manual page jump into the document range", async () => {
    const user = userEvent.setup();
    const { container } = await renderPreview(3);
    const input = container.querySelector(".pdf-page-input input") as HTMLInputElement;
    expect(input).toBeTruthy();
    await user.clear(input);
    await user.type(input, "9");
    await user.keyboard("{Enter}");
    await screen.findByText("第 3 / 3 页");
  });

  it("zooms and repaints the canvas at the new scale", async () => {
    const user = userEvent.setup();
    const { renders } = await renderPreview(3);
    expect(screen.getByTestId("pdf-zoom-label")).toHaveTextContent("100%");
    await user.click(screen.getByRole("button", { name: "放大" }));
    expect(screen.getByTestId("pdf-zoom-label")).toHaveTextContent("125%");
    await waitFor(() => expect(renders[renders.length - 1].width).toBeCloseTo(743.75, 1));
  });

  it("disables both page buttons for a single page document", async () => {
    await renderPreview(1);
    expect(screen.getByTestId("pdf-prev")).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByTestId("pdf-next")).toHaveAttribute("aria-disabled", "true");
  });

  it("shows a retryable error when the pdf cannot be loaded", async () => {
    const user = userEvent.setup();
    let attempt = 0;
    const { document } = makeFakeDocument(2);
    const loadDocument = async () => {
      attempt += 1;
      if (attempt === 1) throw new Error("boom");
      return document;
    };
    render(<PdfPreview src="/contracts/missing.pdf" loadDocument={loadDocument} />);
    const errorBox = await screen.findByTestId("pdf-error");
    expect(errorBox).toHaveTextContent("合同文件加载失败，请重新生成");
    await user.click(screen.getByRole("button", { name: "重试" }));
    await screen.findByText("第 1 / 2 页");
  });

  it("rejects a pdf url outside the allowlist before calling the loader", async () => {
    let called = false;
    const { document } = makeFakeDocument(1);
    const loadDocument = async () => {
      called = true;
      return document;
    };
    render(<PdfPreview src="https://evil.example.com/contract.pdf" loadDocument={loadDocument} />);
    const errorBox = await screen.findByTestId("pdf-error");
    expect(errorBox).toHaveTextContent("合同文件地址不在允许的来源范围内，请联系管理员");
    expect(called).toBe(false);
  });

  it("allows an explicitly whitelisted external pdf url", async () => {
    const { document } = makeFakeDocument(1);
    render(
      <PdfPreview
        src="https://files.partner.example.com/contract.pdf"
        allowedOrigins={["https://files.partner.example.com"]}
        loadDocument={async () => document}
      />,
    );
    await screen.findByText("第 1 / 1 页");
  });
});

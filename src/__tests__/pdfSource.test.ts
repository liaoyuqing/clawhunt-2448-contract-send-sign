import { describe, expect, it } from "vitest";
import { assertAllowedPdfUrl, isAllowedPdfUrl, parseAllowedOrigins, PDF_ORIGIN_REJECT_MESSAGE } from "../lib/pdfSource";

const APP = "https://workbench.example.com";
const ALLOWED = ["https://files.partner.example.com"];

describe("PDF 地址来源白名单", () => {
  it("allows same-origin relative and absolute urls", () => {
    expect(isAllowedPdfUrl("/contracts/contract-sample.pdf", APP)).toBe(true);
    expect(isAllowedPdfUrl(`${APP}/contracts/a.pdf`, APP)).toBe(true);
  });

  it("allows an external origin that is explicitly whitelisted", () => {
    expect(isAllowedPdfUrl("https://files.partner.example.com/contracts/a.pdf", APP, ALLOWED)).toBe(true);
  });

  it("rejects an external origin outside the whitelist", () => {
    expect(isAllowedPdfUrl("https://evil.example.com/a.pdf", APP, ALLOWED)).toBe(false);
  });

  it("defaults to same-origin only when the whitelist is empty", () => {
    expect(isAllowedPdfUrl("https://files.partner.example.com/a.pdf", APP, [])).toBe(false);
    expect(parseAllowedOrigins(undefined)).toEqual([]);
    expect(parseAllowedOrigins("")).toEqual([]);
  });

  it.each(["javascript:alert(1)", "data:application/pdf;base64,AAAA", "file:///etc/passwd"])(
    "rejects the unsafe protocol %s",
    (url) => {
      expect(isAllowedPdfUrl(url, APP, ALLOWED)).toBe(false);
    },
  );

  it("rejects protocol-relative urls that point to another origin", () => {
    expect(isAllowedPdfUrl("//evil.example.com/a.pdf", APP, ALLOWED)).toBe(false);
  });

  it("drops invalid entries from the configured whitelist", () => {
    expect(parseAllowedOrigins("javascript:alert(1), https://files.partner.example.com")).toEqual([
      "https://files.partner.example.com",
    ]);
  });

  it("throws the Chinese rejection message from assertAllowedPdfUrl", () => {
    expect(() => assertAllowedPdfUrl("https://evil.example.com/a.pdf", APP, ALLOWED)).toThrow(
      PDF_ORIGIN_REJECT_MESSAGE,
    );
    expect(() => assertAllowedPdfUrl("/contracts/a.pdf", APP, ALLOWED)).not.toThrow();
  });
});

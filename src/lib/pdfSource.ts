/** PDF 地址来源白名单校验：默认只允许同源，外部来源必须显式配置。 */

export const PDF_ORIGIN_REJECT_MESSAGE = "合同文件地址不在允许的来源范围内，请联系管理员";

const SAFE_PROTOCOLS = new Set(["http:", "https:"]);

function normalizeOrigin(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  try {
    const url = new URL(trimmed);
    return SAFE_PROTOCOLS.has(url.protocol) ? url.origin : null;
  } catch {
    return null;
  }
}

/** 解析逗号分隔的白名单；非法或非 http(s) 项直接丢弃，不做放行。 */
export function parseAllowedOrigins(raw: string | undefined | null): string[] {
  if (!raw) return [];
  const origins = raw
    .split(",")
    .map((item) => normalizeOrigin(item))
    .filter((item): item is string => item !== null);
  return Array.from(new Set(origins));
}

/**
 * 只允许同源地址，或 origin 落在显式白名单内的地址；
 * 白名单为空时等价于「只允许同源」，绝不等于「全部放行」。
 * javascript:/data:/file: 等非 http(s) 协议、带凭据的地址一律拒绝。
 */
export function isAllowedPdfUrl(rawUrl: string, appOrigin: string, allowedOrigins: string[] = []): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  let target: URL;
  try {
    target = new URL(trimmed, appOrigin || undefined);
  } catch {
    return false;
  }
  if (!SAFE_PROTOCOLS.has(target.protocol)) return false;
  if (target.username || target.password) return false;
  let sameOrigin = false;
  try {
    sameOrigin = Boolean(appOrigin) && new URL(appOrigin).origin === target.origin;
  } catch {
    sameOrigin = false;
  }
  if (sameOrigin) return true;
  const allowlist = new Set(
    allowedOrigins.map((item) => normalizeOrigin(item)).filter((item): item is string => item !== null),
  );
  return allowlist.has(target.origin);
}

export function assertAllowedPdfUrl(rawUrl: string, appOrigin: string, allowedOrigins: string[] = []): void {
  if (!isAllowedPdfUrl(rawUrl, appOrigin, allowedOrigins)) {
    throw new Error(PDF_ORIGIN_REJECT_MESSAGE);
  }
}
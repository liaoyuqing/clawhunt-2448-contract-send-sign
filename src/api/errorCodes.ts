import { isApiError } from "./errors";

export const ERROR_CODE_MESSAGES: Record<string, string> = {
  QUOTE_EXPIRED: "关联报价已过期，请重新报价后再发起签署",
  UNIT_LEASE_CONFLICT: "空间单元存在租约冲突，请先解除占用后再发起签署",
  CONTRACT_NOT_FOUND: "合同不存在或已被删除",
  CONTRACT_STATUS_INVALID: "当前合同状态不允许发起签署",
  SIGNER_NAME_REQUIRED: "请填写签约企业签署人姓名",
  SIGNER_PHONE_INVALID: "签署人手机号格式不正确",
  DEADLINE_OUT_OF_RANGE: "签署截止天数需在 3 到 15 天之间",
  E_SIGN_PROVIDER_UNAVAILABLE: "电子签平台暂不可用，请稍后重试",
  E_SIGN_PROVIDER_TIMEOUT: "电子签平台响应超时，请稍后重试",
  PERMISSION_DENIED: "当前账号没有发起签署的权限",
  RATE_LIMITED: "操作过于频繁，请稍后再试",
};

export const FALLBACK_ERROR_MESSAGE = "发起签署失败，请稍后重试";

export interface DescribedError {
  code: string;
  message: string;
}

/** 错误码映射为中文提示；未知码回落到统一文案，便于销售自助处理。 */
export function describeApiError(error: unknown): DescribedError {
  if (isApiError(error)) {
    const base = ERROR_CODE_MESSAGES[error.code] ?? FALLBACK_ERROR_MESSAGE;
    const message = error.traceId ? `${base}（追踪号 ${error.traceId}）` : base;
    return { code: error.code, message };
  }
  return { code: "UNKNOWN", message: FALLBACK_ERROR_MESSAGE };
}

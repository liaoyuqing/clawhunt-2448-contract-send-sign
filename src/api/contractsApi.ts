import type { ContractsApi } from "../types";
import { createMockContractsApi, resolveMockScenario } from "../mocks/sendSign";
import { createHttpContractsApi } from "./httpContractsApi";

/**
 * 适配层（唯一数据入口）。真实接口就绪后：
 * 1. 设置环境变量 VITE_DATA_SOURCE=http（默认 mock）；
 * 2. 设置 VITE_API_BASE_URL 指向后端网关；
 * 3. 无需改动页面与组件。
 */
export function getContractsApi(): ContractsApi {
  const useHttp = import.meta.env.VITE_DATA_SOURCE === "http";
  if (useHttp) {
    return createHttpContractsApi(import.meta.env.VITE_API_BASE_URL ?? "");
  }
  return createMockContractsApi(resolveMockScenario());
}

export { describeApiError, ERROR_CODE_MESSAGES, FALLBACK_ERROR_MESSAGE } from "./errorCodes";
export { ApiError } from "./errors";

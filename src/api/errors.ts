/** 后端以错误码表达业务失败，前端只做映射，不透传英文码。 */
export class ApiError extends Error {
  readonly code: string;
  readonly traceId?: string;

  constructor(code: string, message?: string, traceId?: string) {
    super(message ?? code);
    this.name = "ApiError";
    this.code = code;
    this.traceId = traceId;
  }
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError;
}

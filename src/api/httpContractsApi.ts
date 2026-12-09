import type { ContractsApi, ContractReview, SendSignPayload, SendSignResult } from "../types";
import { ApiError } from "./errors";

interface ErrorBody {
  code?: string;
  message?: string;
  trace_id?: string;
}

async function toApiError(response: Response): Promise<ApiError> {
  let body: ErrorBody = {};
  try {
    body = (await response.json()) as ErrorBody;
  } catch {
    body = {};
  }
  return new ApiError(body.code ?? `HTTP_${response.status}`, body.message, body.trace_id);
}

/**
 * 真实后端对接层。接口未就绪时由 contractsApi.ts 选用 mock，替换只改这一处。
 * 合同核对：GET  /api/sales/contracts/{cid}/review
 * 发起签署：POST /api/sales/contracts/{cid}/send-sign
 */
export function createHttpContractsApi(baseUrl: string): ContractsApi {
  const base = baseUrl.replace(/\/+$/, "");

  return {
    async fetchContractReview(contractId: string): Promise<ContractReview> {
      const response = await fetch(
        `${base}/api/sales/contracts/${encodeURIComponent(contractId)}/review`,
        { headers: { Accept: "application/json" } },
      );
      if (!response.ok) throw await toApiError(response);
      return (await response.json()) as ContractReview;
    },

    async sendSign(contractId: string, payload: SendSignPayload): Promise<SendSignResult> {
      const response = await fetch(
        `${base}/api/sales/contracts/${encodeURIComponent(contractId)}/send-sign`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify({
            signer_name: payload.signer.name,
            signer_title: payload.signer.title,
            signer_phone: payload.signer.phone,
            deadline_days: payload.deadlineDays,
            confirmed_content: payload.confirmedContent,
          }),
        },
      );
      if (!response.ok) throw await toApiError(response);
      return (await response.json()) as SendSignResult;
    },
  };
}

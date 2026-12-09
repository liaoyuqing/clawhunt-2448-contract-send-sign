import { ApiError } from "../api/errors";
import type { ContractReview, ContractsApi, SendSignPayload, SendSignResult } from "../types";

export type MockScenario = "normal" | "expired" | "conflict" | "both" | "send-error" | "pdf-origin";

const SCENARIOS: MockScenario[] = ["normal", "expired", "conflict", "both", "send-error", "pdf-origin"];

/**
 * 演示用场景开关：地址栏 ?mock=expired 等。仅 mock 数据源生效，真实接口不受影响。
 */
export function resolveMockScenario(search?: string): MockScenario {
  const query = search ?? (typeof window === "undefined" ? "" : window.location.search);
  const raw = new URLSearchParams(query).get("mock");
  return SCENARIOS.includes(raw as MockScenario) ? (raw as MockScenario) : "normal";
}

const CLAUSE = {
  companyName: "星屿创意科技（虚构）有限公司",
  spaceUnit: "B 座 12 层 1203 室",
  leaseTerm: "2026-03-01 至 2029-02-28（36 个月）",
  monthlyRentFen: 4860000,
  totalAmountFen: 174960000,
  firstYearAmountFen: 58320000,
  depositFen: 9720000,
};

export function buildMockReview(scenario: MockScenario): ContractReview {
  const expired = scenario === "expired" || scenario === "both";
  const conflict = scenario === "conflict" || scenario === "both";
  return {
    contractId: "HT-2026-0088",
    contractNo: "HT-2026-0088",
    quoteNo: "QT-2026-0417",
    quoteVersion: 3,
    quoteStatus: expired ? "expired" : "valid",
    unitConflict: conflict,
    conflictUnit: conflict ? CLAUSE.spaceUnit : undefined,
    // pdf-origin 场景故意返回白名单外地址，用于演示来源校验会拒绝加载
    pdfUrl:
      scenario === "pdf-origin"
        ? "https://files.untrusted.example.com/contracts/contract-sample.pdf"
        : "/contracts/contract-sample.pdf",
    clause: { ...CLAUSE },
    leadContact: {
      name: "林知远",
      title: "行政总监",
      phone: "13800000001",
    },
  };
}

export function createMockContractsApi(scenario: MockScenario = "normal"): ContractsApi {
  return {
    async fetchContractReview(contractId: string): Promise<ContractReview> {
      await Promise.resolve();
      return { ...buildMockReview(scenario), contractId };
    },

    async sendSign(contractId: string, _payload: SendSignPayload): Promise<SendSignResult> {
      await Promise.resolve();
      if (scenario === "send-error") {
        throw new ApiError(
          "E_SIGN_PROVIDER_UNAVAILABLE",
          "electronic signature provider unavailable",
          "TRC-2026-1209-0042",
        );
      }
      return { contractId, status: "sent" };
    },
  };
}

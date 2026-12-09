export type QuoteStatus = "valid" | "expired";

export interface ContractClauseSummary {
  companyName: string;
  spaceUnit: string;
  leaseTerm: string;
  /** 成交月租，单位：分 */
  monthlyRentFen: number;
  /** 合同总额，单位：分 */
  totalAmountFen: number;
  /** 首年金额，单位：分 */
  firstYearAmountFen: number;
  /** 押金，单位：分 */
  depositFen: number;
}

export interface LeadContact {
  name: string;
  title: string;
  phone: string;
}

export interface ContractReview {
  contractId: string;
  contractNo: string;
  quoteNo: string;
  quoteVersion: number;
  quoteStatus: QuoteStatus;
  unitConflict: boolean;
  /** 冲突的空间单元，unitConflict 为真时返回 */
  conflictUnit?: string;
  /** 合同 PDF 的站内地址 */
  pdfUrl: string;
  clause: ContractClauseSummary;
  /** 线索联系人，用于第 2 步带入签署人 */
  leadContact?: LeadContact;
}

export interface SignerInfo {
  name: string;
  title: string;
  phone: string;
}

export interface SendSignPayload {
  signer: SignerInfo;
  /** 签署截止天数，3-15 */
  deadlineDays: number;
  confirmedContent: boolean;
}

export interface SendSignResult {
  contractId: string;
  status: "sent" | "pending_signature";
}

export interface ContractsApi {
  fetchContractReview(contractId: string): Promise<ContractReview>;
  sendSign(contractId: string, payload: SendSignPayload): Promise<SendSignResult>;
}

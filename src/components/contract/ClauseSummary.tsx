import { Tag } from "tdesign-react";
import { formatYuan } from "../../lib/format";
import type { ContractClauseSummary } from "../../types";

interface ClauseSummaryProps {
  clause: ContractClauseSummary;
  quoteNo: string;
  quoteVersion: number;
  quoteStatus: "valid" | "expired";
}

export default function ClauseSummary({ clause, quoteNo, quoteVersion, quoteStatus }: ClauseSummaryProps) {
  const rows = [
    { label: "签约企业", value: clause.companyName },
    { label: "空间单元", value: clause.spaceUnit },
    { label: "租期", value: clause.leaseTerm },
    { label: "成交月租", value: formatYuan(clause.monthlyRentFen), testId: "clause-monthly-rent" },
    { label: "合同总额", value: formatYuan(clause.totalAmountFen), testId: "clause-total" },
    { label: "首年金额", value: formatYuan(clause.firstYearAmountFen), testId: "clause-first-year" },
    { label: "押金", value: formatYuan(clause.depositFen), testId: "clause-deposit" },
  ];

  return (
    <section className="clause-summary" aria-label="关键条款摘要" data-testid="clause-summary">
      <div className="pane-head">
        <div>
          <h2 className="pane-title">关键条款</h2>
          <p className="pane-subtitle">
            报价单 {quoteNo} · 第 {quoteVersion} 版
          </p>
        </div>
        <Tag theme={quoteStatus === "expired" ? "danger" : "success"} variant="light">
          {quoteStatus === "expired" ? "报价已过期" : "报价有效"}
        </Tag>
      </div>

      <dl className="clause-list">
        {rows.map((row) => (
          <div className="clause-row" key={row.label}>
            <dt>{row.label}</dt>
            <dd data-testid={row.testId}>{row.value}</dd>
          </div>
        ))}
      </dl>

      <p className="clause-note">
        金额按「分」存储，页面仅做展示格式化；条款只读，如需修改请回到合同编辑页。
      </p>
    </section>
  );
}

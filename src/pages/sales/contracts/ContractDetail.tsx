import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Button, Tag } from "tdesign-react";

/** 合同详情：发起签署成功后的落点。本单只交付跳转所需的最小页面。 */
export default function ContractDetail() {
  const params = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const signed = searchParams.get("signed") === "1";
  const contractId = params.id ?? "HT-2026-0088";

  return (
    <main className="send-sign-page">
      <header className="page-head">
        <div>
          <p className="breadcrumb">合同管理 / 合同详情</p>
          <h1>合同详情</h1>
          <p className="page-subtitle">合同编号 {contractId} · 星屿创意科技（虚构）有限公司</p>
        </div>
        <Tag theme={signed ? "warning" : "default"} variant="light">
          {signed ? "待签署" : "草稿"}
        </Tag>
      </header>

      {signed && (
        <section className="signed-banner" role="status" data-testid="signed-banner">
          <strong>签署邀请已发送</strong>
          <p>签署链接由电子签平台短信发送，等待签约企业签署人完成个人签名与企业印章。</p>
        </section>
      )}

      <section className="detail-card">
        <h2 className="pane-title">合同信息</h2>
        <dl className="clause-list">
          <div className="clause-row"><dt>合同编号</dt><dd>{contractId}</dd></div>
          <div className="clause-row"><dt>签约企业</dt><dd>星屿创意科技（虚构）有限公司</dd></div>
          <div className="clause-row"><dt>空间单元</dt><dd>B 座 12 层 1203 室</dd></div>
          <div className="clause-row"><dt>合同状态</dt><dd>{signed ? "待签署" : "草稿"}</dd></div>
        </dl>
        <Button theme="primary" variant="outline" onClick={() => navigate(`/sales/contracts/${contractId}/send-sign`)}>
          发起签署
        </Button>
      </section>
    </main>
  );
}

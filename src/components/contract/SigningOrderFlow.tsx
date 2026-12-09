/** 签署顺序固定：签约企业先签、运营方后签，只读展示，不提供拖拽或排序入口。 */
export default function SigningOrderFlow() {
  return (
    <section className="order-flow" aria-label="签署顺序（只读）" data-testid="signing-order">
      <div className="pane-head">
        <h2 className="pane-title">签署顺序</h2>
        <span className="pane-subtitle">固定顺序，不可调整</span>
      </div>
      <ol className="flow-track" aria-label="先签约企业后运营方">
        <li className="flow-node">
          <span className="flow-index" aria-hidden="true">1</span>
          <div>
            <p className="flow-name">签约企业签署人</p>
            <p className="flow-desc">个人签名 + 企业印章，由企业签署人完成</p>
          </div>
          <span className="flow-tag">先签</span>
        </li>
        <li className="flow-arrow" aria-hidden="true">→</li>
        <li className="flow-node">
          <span className="flow-index" aria-hidden="true">2</span>
          <div>
            <p className="flow-name">运营方（会所负责人）</p>
            <p className="flow-desc">在电子签平台确认并加盖运营方印章</p>
          </div>
          <span className="flow-tag secondary">后签</span>
        </li>
      </ol>
    </section>
  );
}

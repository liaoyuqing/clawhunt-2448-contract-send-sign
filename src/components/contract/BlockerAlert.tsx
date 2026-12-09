export interface Blocker {
  code: string;
  message: string;
}

interface BlockerAlertProps {
  blockers: Blocker[];
}

export default function BlockerAlert({ blockers }: BlockerAlertProps) {
  if (blockers.length === 0) return null;

  return (
    <section className="blocker-alert" role="alert" data-testid="blocker-alert" aria-labelledby="blocker-title">
      <div className="blocker-head">
        <span className="blocker-badge">阻断</span>
        <h2 id="blocker-title" className="blocker-title">合同核对未通过，暂不能发起签署</h2>
      </div>
      <ul className="blocker-list">
        {blockers.map((blocker) => (
          <li key={blocker.code} data-blocker-code={blocker.code}>
            {blocker.message}
          </li>
        ))}
      </ul>
      <p className="blocker-hint">
        请先在报价与空间单元模块处理上述问题，返回本页重新核对后再继续。
      </p>
    </section>
  );
}

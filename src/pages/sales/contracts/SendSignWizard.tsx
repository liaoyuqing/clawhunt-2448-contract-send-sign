import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Button, Checkbox, Input, MessagePlugin, Steps, Tag } from "tdesign-react";
import { describeApiError, getContractsApi } from "../../../api/contractsApi";
import type { Blocker } from "../../../components/contract/BlockerAlert";
import BlockerAlert from "../../../components/contract/BlockerAlert";
import ClauseSummary from "../../../components/contract/ClauseSummary";
import PdfPreview from "../../../components/contract/PdfPreview";
import SigningOrderFlow from "../../../components/contract/SigningOrderFlow";
import type { ContractReview, ContractsApi, SignerInfo } from "../../../types";
import { maskPhone } from "../../../lib/format";

export interface SendSignWizardProps {
  /** 测试注入；默认走适配层（mock 或真实 HTTP） */
  api?: ContractsApi;
  /** 测试注入；默认取路由参数 */
  contractId?: string;
}

type SignerErrors = Partial<Record<keyof SignerInfo, string>>;

const PHONE_PATTERN = /^1[3-9]\d{9}$/;
const DEADLINE_MIN = 3;
const DEADLINE_MAX = 15;
const DEFAULT_DEADLINE = "7";

export function validateSigner(signer: SignerInfo): SignerErrors {
  const errors: SignerErrors = {};
  if (!signer.name.trim()) errors.name = "请填写签署人姓名";
  if (!signer.title.trim()) errors.title = "请填写签署人职务";
  if (!signer.phone.trim()) {
    errors.phone = "请填写签署人手机号";
  } else if (!PHONE_PATTERN.test(signer.phone.trim())) {
    errors.phone = "请输入 11 位手机号，例如 138 0000 0001";
  }
  return errors;
}

export function validateDeadlineDays(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return "请输入签署截止天数";
  if (!/^\d+$/.test(trimmed)) return "签署截止天数需为整数";
  const value = Number(trimmed);
  if (value < DEADLINE_MIN || value > DEADLINE_MAX) {
    return `签署截止天数需在 ${DEADLINE_MIN} 到 ${DEADLINE_MAX} 天之间`;
  }
  return null;
}

export default function SendSignWizard({ api, contractId }: SendSignWizardProps) {
  const params = useParams<{ id: string }>();
  const navigate = useNavigate();
  const client = useMemo(() => api ?? getContractsApi(), [api]);
  const activeContractId = contractId ?? params.id ?? "HT-2026-0088";

  const [review, setReview] = useState<ContractReview | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [step, setStep] = useState(0);
  const [signer, setSigner] = useState<SignerInfo>({ name: "", title: "", phone: "" });
  const [signerTouched, setSignerTouched] = useState<Partial<Record<keyof SignerInfo, boolean>>>({});
  const [signerSubmitted, setSignerSubmitted] = useState(false);
  const [deadlineDays, setDeadlineDays] = useState(DEFAULT_DEADLINE);
  const [deadlineTouched, setDeadlineTouched] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setLoadError(null);
    client
      .fetchContractReview(activeContractId)
      .then((data) => {
        if (cancelled) return;
        setReview(data);
        setSigner({
          name: data.leadContact?.name ?? "",
          title: data.leadContact?.title ?? "",
          phone: data.leadContact?.phone ?? "",
        });
        setLoading(false);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setLoadError(describeApiError(error).message);
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [client, activeContractId]);

  const blockers = useMemo<Blocker[]>(() => {
    if (!review) return [];
    const items: Blocker[] = [];
    if (review.quoteStatus === "expired") {
      items.push({
        code: "QUOTE_EXPIRED",
        message: "关联报价已过期，请重新报价后再发起签署",
      });
    }
    if (review.unitConflict) {
      const unit = review.conflictUnit ?? review.clause.spaceUnit;
      items.push({
        code: "UNIT_LEASE_CONFLICT",
        message: `空间单元 ${unit} 存在租约冲突，请先解除占用后再发起签署`,
      });
    }
    return items;
  }, [review]);

  /** 输入即校验：只展示已触碰或已提交字段的错误，避免表单一进来就全红 */
  const patchSigner = useCallback((patch: Partial<SignerInfo>) => {
    setSigner((current) => ({ ...current, ...patch }));
    setSignerTouched((current) => {
      const next = { ...current };
      (Object.keys(patch) as Array<keyof SignerInfo>).forEach((key) => {
        next[key] = true;
      });
      return next;
    });
  }, []);

  const signerErrors = useMemo<SignerErrors>(() => {
    const allErrors = validateSigner(signer);
    const visible: SignerErrors = {};
    (Object.keys(allErrors) as Array<keyof SignerInfo>).forEach((key) => {
      if (signerSubmitted || signerTouched[key]) visible[key] = allErrors[key];
    });
    return visible;
  }, [signer, signerSubmitted, signerTouched]);

  const deadlineError = useMemo(() => validateDeadlineDays(deadlineDays), [deadlineDays]);
  const nextDisabled = (step === 0 && (loading || blockers.length > 0)) || Boolean(loadError);
  const sendDisabled = sending || !confirmed || deadlineError !== null;

  const handleNext = useCallback(() => {
    if (step === 0) {
      if (blockers.length > 0) return;
      setStep(1);
      return;
    }
    if (step === 1) {
      setSignerSubmitted(true);
      const errors = validateSigner(signer);
      if (Object.keys(errors).length > 0) {
        MessagePlugin.error("请先补全签署人信息");
        return;
      }
      setStep(2);
    }
  }, [step, blockers.length, signer]);

  const handleSend = useCallback(async () => {
    if (sendDisabled) return;
    setSending(true);
    setSendError(null);
    try {
      await client.sendSign(activeContractId, {
        signer: { name: signer.name.trim(), title: signer.title.trim(), phone: signer.phone.trim() },
        deadlineDays: Number(deadlineDays),
        confirmedContent: confirmed,
      });
      MessagePlugin.success("已发起签署，签署链接将由电子签平台短信发送");
      navigate(`/sales/contracts/${activeContractId}?signed=1`);
    } catch (error: unknown) {
      const described = describeApiError(error);
      setSendError(described.message);
      MessagePlugin.error(described.message);
    } finally {
      setSending(false);
    }
  }, [sendDisabled, client, activeContractId, signer, deadlineDays, confirmed, navigate]);

  if (loading) {
    return (
      <main className="send-sign-page">
        <p className="page-state" data-testid="wizard-loading">合同核对信息加载中…</p>
      </main>
    );
  }

  if (loadError || !review) {
    return (
      <main className="send-sign-page">
        <section className="page-error" role="alert" data-testid="wizard-load-error">
          <h1>合同核对信息加载失败</h1>
          <p>{loadError ?? "合同不存在或已被删除"}</p>
          <Button theme="primary" onClick={() => navigate(`/sales/contracts/${activeContractId}`)}>
            返回合同详情
          </Button>
        </section>
      </main>
    );
  }

  return (
    <main className="send-sign-page">
      <header className="page-head">
        <div>
          <p className="breadcrumb">合同管理 / 发起签署</p>
          <h1>发起签署</h1>
          <p className="page-subtitle">
            合同编号 {review.contractNo} · 签约企业 {review.clause.companyName}
          </p>
        </div>
        <Button variant="outline" onClick={() => navigate(`/sales/contracts/${activeContractId}`)}>
          返回合同详情
        </Button>
      </header>

      <section className="wizard-steps" aria-label="发起签署步骤">
        <Steps current={step}>
          <Steps.StepItem title="核对合同" content="条款与 PDF" />
          <Steps.StepItem title="签署方" content="签署人信息" />
          <Steps.StepItem title="确认发送" content="截止时间" />
        </Steps>
      </section>

      {step === 0 && (
        <section className="wizard-step" aria-label="第 1 步 核对合同">
          <div className="step-head">
            <h2 className="step-heading">核对合同</h2>
            <Tag variant="outline" theme="primary">第 1 步</Tag>
          </div>
          <p className="step-lead">
            先核对合同 PDF 与右侧七项关键条款。报价过期或空间单元存在租约冲突时，本页会给出阻断提示并禁止进入下一步。
          </p>
          <BlockerAlert blockers={blockers} />
          <div className="step1-grid">
            <PdfPreview src={review.pdfUrl} title="合同正文 PDF" />
            <ClauseSummary
              clause={review.clause}
              quoteNo={review.quoteNo}
              quoteVersion={review.quoteVersion}
              quoteStatus={review.quoteStatus}
            />
          </div>
        </section>
      )}

      {step === 1 && (
        <section className="wizard-step" aria-label="第 2 步 签署方">
          <div className="step-head">
            <h2 className="step-heading">签署方</h2>
            <Tag variant="outline" theme="primary">第 2 步</Tag>
          </div>
          <p className="step-lead">
            填写签约企业签署人信息，已从线索联系人带入，可直接修改；签署方式与顺序为固定规则。
          </p>
          <div className="step2-grid">
            <div className="signer-form">
              <label className="field">
                <span className="field-label">签署人姓名</span>
                <Input
                  value={signer.name}
                  placeholder="请输入签署人姓名"
                  status={signerErrors.name ? "error" : "default"}
                  onChange={(value) => {
                    patchSigner({ name: String(value) });
                  }}
                />
                {signerErrors.name && (
                  <span className="field-error" data-testid="signer-name-error">{signerErrors.name}</span>
                )}
              </label>

              <label className="field">
                <span className="field-label">签署人职务</span>
                <Input
                  value={signer.title}
                  placeholder="请输入签署人职务"
                  status={signerErrors.title ? "error" : "default"}
                  onChange={(value) => {
                    patchSigner({ title: String(value) });
                  }}
                />
                {signerErrors.title && (
                  <span className="field-error" data-testid="signer-title-error">{signerErrors.title}</span>
                )}
              </label>

              <label className="field">
                <span className="field-label">签署人手机号</span>
                <Input
                  value={signer.phone}
                  placeholder="请输入 11 位手机号"
                  status={signerErrors.phone ? "error" : "default"}
                  onChange={(value) => {
                    patchSigner({ phone: String(value) });
                  }}
                />
                {signerErrors.phone && (
                  <span className="field-error" data-testid="signer-phone-error">{signerErrors.phone}</span>
                )}
                <span className="field-hint">签署链接由电子签平台短信发送到该手机号。</span>
              </label>
            </div>

            <aside className="signer-side">
              <SigningOrderFlow />
              <section className="note-card" aria-label="签署方式说明">
                <h3 className="note-title">签署方式说明</h3>
                <p><strong>签约企业：</strong>签署人个人签名 + 企业印章，两枚签署标记缺一不可。</p>
                <p><strong>运营方：</strong>会所负责人在电子签平台确认并加盖运营方印章。</p>
              </section>
            </aside>
          </div>
        </section>
      )}

      {step === 2 && (
        <section className="wizard-step" aria-label="第 3 步 确认发送">
          <div className="step-head">
            <h2 className="step-heading">确认发送</h2>
            <Tag variant="outline" theme="primary">第 3 步</Tag>
          </div>
          <p className="step-lead">
            设置签署截止天数并确认合同内容。发送后签署链接由电子签平台短信发送，合同进入「待签署」。
          </p>
          <div className="step3-grid">
            <section className="confirm-card" aria-label="发送设置">
              <div className="field deadline-field">
                <span className="field-label">签署截止天数</span>
                <div className="deadline-row">
                  <Input
                    className="deadline-days"
                    value={deadlineDays}
                    status={deadlineError && (deadlineTouched || deadlineDays !== "") ? "error" : "default"}
                    onChange={(value) => {
                      setDeadlineDays(String(value));
                      setDeadlineTouched(true);
                    }}
                  />
                  <span className="field-suffix">天</span>
                </div>
                <span className="field-hint">可选 3 到 15 天，默认 7 天；到期未完成自动关闭签署。</span>
                {deadlineError && (deadlineTouched || deadlineDays !== "") && (
                  <span className="field-error" data-testid="deadline-error" role="alert">{deadlineError}</span>
                )}
              </div>

              <div className="confirm-check">
                <Checkbox
                  checked={confirmed}
                  onChange={(checked) => setConfirmed(checked)}
                >
                  已与签约企业确认合同内容
                </Checkbox>
              </div>

              {sendError && (
                <p className="send-error" data-testid="send-error" role="alert">{sendError}</p>
              )}
            </section>

            <aside className="confirm-summary" aria-label="发送前核对">
              <h3 className="note-title">发送前核对</h3>
              <dl className="summary-list">
                <div><dt>签约企业</dt><dd>{review.clause.companyName}</dd></div>
                <div><dt>签署人</dt><dd>{signer.name} · {signer.title}</dd></div>
                <div><dt>手机号</dt><dd data-testid="summary-phone">{maskPhone(signer.phone)}</dd></div>
                <div><dt>签署顺序</dt><dd>签约企业先签 → 运营方后签</dd></div>
              </dl>
            </aside>
          </div>
        </section>
      )}

      <footer className="wizard-footer">
        <Button
          variant="outline"
          data-testid="prev-button"
          aria-disabled={step === 0 || sending}
          disabled={step === 0 || sending}
          onClick={() => {
            setStep((current) => Math.max(0, current - 1));
          }}
        >
          上一步
        </Button>
        <div className="wizard-footer-right">
          {step < 2 && (
            <Button
              theme="primary"
              data-testid="next-button"
              aria-disabled={nextDisabled}
              disabled={nextDisabled}
              title={blockers.length > 0 ? "存在阻断项，需先处理" : undefined}
              onClick={handleNext}
            >
              下一步
            </Button>
          )}
          {step === 2 && (
            <Button
              theme="primary"
              data-testid="send-button"
              aria-disabled={sendDisabled}
              disabled={sendDisabled}
              loading={sending}
              onClick={handleSend}
            >
              发送签署邀请
            </Button>
          )}
        </div>
      </footer>
    </main>
  );
}

import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import ContractDetail from "../pages/sales/contracts/ContractDetail";
import SendSignWizard from "../pages/sales/contracts/SendSignWizard";
import type { MockScenario } from "../mocks/sendSign";
import { createMockContractsApi } from "../mocks/sendSign";

const CONTRACT_ID = "HT-2026-0088";

function renderWizard(scenario: MockScenario = "normal") {
  const api = createMockContractsApi(scenario);
  const utils = render(
    <MemoryRouter
      initialEntries={["/sales/contracts/" + CONTRACT_ID + "/send-sign"]}
      future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
    >
      <Routes>
        <Route path="/sales/contracts/:id/send-sign" element={<SendSignWizard api={api} />} />
        <Route path="/sales/contracts/:id" element={<ContractDetail />} />
      </Routes>
    </MemoryRouter>,
  );
  return { ...utils, api };
}

async function openWizard(scenario: MockScenario = "normal") {
  const utils = renderWizard(scenario);
  await screen.findByRole("heading", { name: "核对合同" });
  return utils;
}

async function goToSignerStep(user: ReturnType<typeof userEvent.setup>, scenario: MockScenario = "normal") {
  await openWizard(scenario);
  await user.click(screen.getByTestId("next-button"));
  await screen.findByRole("heading", { name: "签署方" });
}

async function goToConfirmStep(user: ReturnType<typeof userEvent.setup>, scenario: MockScenario = "normal") {
  await goToSignerStep(user, scenario);
  await user.click(screen.getByTestId("next-button"));
  await screen.findByRole("heading", { name: "确认发送" });
}

describe("合同发起签署向导", () => {
  describe("AC1 关联报价过期时阻断第 1 步", () => {
    it("shows the quote-expired blocker and disables next", async () => {
      const user = userEvent.setup();
      await openWizard("expired");
      const alert = screen.getByTestId("blocker-alert");
      expect(alert).toHaveTextContent("合同核对未通过，暂不能发起签署");
      expect(alert).toHaveTextContent("关联报价已过期，请重新报价后再发起签署");
      const next = screen.getByTestId("next-button");
      expect(next).toHaveAttribute("aria-disabled", "true");
      await user.click(next);
      expect(screen.getByRole("heading", { name: "核对合同" })).toBeInTheDocument();
      expect(screen.queryByRole("heading", { name: "签署方" })).not.toBeInTheDocument();
    });

    it("shows the unit-conflict blocker with the conflicting unit", async () => {
      await openWizard("conflict");
      const alert = screen.getByTestId("blocker-alert");
      expect(alert).toHaveTextContent("空间单元 B 座 12 层 1203 室 存在租约冲突");
      expect(screen.getByTestId("next-button")).toHaveAttribute("aria-disabled", "true");
    });

    it("shows both blockers when the quote expired and the unit conflicts", async () => {
      await openWizard("both");
      const items = within(screen.getByTestId("blocker-alert")).getAllByRole("listitem");
      expect(items).toHaveLength(2);
      expect(items[0]).toHaveAttribute("data-blocker-code", "QUOTE_EXPIRED");
      expect(items[1]).toHaveAttribute("data-blocker-code", "UNIT_LEASE_CONFLICT");
      expect(screen.getByTestId("next-button")).toHaveAttribute("aria-disabled", "true");
    });

    it("keeps next enabled and enters step 2 when there is no blocker", async () => {
      const user = userEvent.setup();
      await openWizard("normal");
      expect(screen.queryByTestId("blocker-alert")).not.toBeInTheDocument();
      const next = screen.getByTestId("next-button");
      expect(next).toHaveAttribute("aria-disabled", "false");
      await user.click(next);
      await screen.findByRole("heading", { name: "签署方" });
    });
  });

  describe("AC2 未勾选确认项时发送按钮禁用", () => {
    it("disables send until the confirmation checkbox is checked", async () => {
      const user = userEvent.setup();
      await goToConfirmStep(user);
      // TDesign 的禁用态会把 button 换成 div，元素会被替换，因此每次都要重新查询
      const sendButton = () => screen.getByTestId("send-button");
      expect(sendButton()).toHaveAttribute("aria-disabled", "true");
      const confirm = screen.getByRole("checkbox", { name: "已与签约企业确认合同内容" });
      expect(confirm).not.toBeChecked();
      await user.click(confirm);
      expect(confirm).toBeChecked();
      expect(sendButton()).toHaveAttribute("aria-disabled", "false");
      await user.click(confirm);
      expect(sendButton()).toHaveAttribute("aria-disabled", "true");
    });

    it("does not call send-sign while the checkbox is unchecked", async () => {
      const user = userEvent.setup();
      const { api } = await openWizard("normal");
      const sendSpy = vi.spyOn(api, "sendSign");
      await user.click(screen.getByTestId("next-button"));
      await screen.findByRole("heading", { name: "签署方" });
      await user.click(screen.getByTestId("next-button"));
      await screen.findByRole("heading", { name: "确认发送" });
      await user.click(screen.getByTestId("send-button"));
      expect(sendSpy).not.toHaveBeenCalled();
    });
  });

  describe("AC3 截止天数 3-15 校验", () => {
    it("rejects 2 days with a range error and keeps send disabled", async () => {
      const user = userEvent.setup();
      await goToConfirmStep(user);
      const input = document.querySelector(".deadline-days input") as HTMLInputElement;
      await user.clear(input);
      await user.type(input, "2");
      expect(screen.getByTestId("deadline-error")).toHaveTextContent("签署截止天数需在 3 到 15 天之间");
      expect(screen.getByTestId("send-button")).toHaveAttribute("aria-disabled", "true");
    });

    it("rejects 16 days with a range error", async () => {
      const user = userEvent.setup();
      await goToConfirmStep(user);
      const input = document.querySelector(".deadline-days input") as HTMLInputElement;
      await user.clear(input);
      await user.type(input, "16");
      expect(screen.getByTestId("deadline-error")).toHaveTextContent("签署截止天数需在 3 到 15 天之间");
    });

    it("accepts the boundary values 3 and 15", async () => {
      const user = userEvent.setup();
      await goToConfirmStep(user);
      const input = document.querySelector(".deadline-days input") as HTMLInputElement;
      await user.clear(input);
      await user.type(input, "3");
      expect(screen.queryByTestId("deadline-error")).not.toBeInTheDocument();
      await user.clear(input);
      await user.type(input, "15");
      expect(screen.queryByTestId("deadline-error")).not.toBeInTheDocument();
    });

    it("rejects an empty or fractional deadline", async () => {
      const user = userEvent.setup();
      await goToConfirmStep(user);
      const input = document.querySelector(".deadline-days input") as HTMLInputElement;
      await user.clear(input);
      expect(screen.getByTestId("deadline-error")).toHaveTextContent("请输入签署截止天数");
      await user.type(input, "7.5");
      expect(screen.getByTestId("deadline-error")).toHaveTextContent("签署截止天数需为整数");
    });
  });

  describe("第 2 步只读签署顺序流程图", () => {
    it("renders the fixed order as two read-only nodes without editable controls", async () => {
      const user = userEvent.setup();
      await goToSignerStep(user);
      const order = screen.getByTestId("signing-order");
      const nodes = Array.from(order.querySelectorAll(".flow-node .flow-name")).map((node) =>
        node.textContent?.trim(),
      );
      expect(nodes).toEqual(["签约企业签署人", "运营方（会所负责人）"]);
      const tags = Array.from(order.querySelectorAll(".flow-tag")).map((tag) => tag.textContent?.trim());
      expect(tags).toEqual(["先签", "后签"]);
      expect(order.querySelector("ol")?.getAttribute("aria-label")).toBe("先签约企业后运营方");
      expect(order).toHaveTextContent("固定顺序，不可调整");
      expect(within(order).queryAllByRole("button")).toHaveLength(0);
      expect(
        order.querySelectorAll("button, input, select, textarea, [draggable='true'], [contenteditable='true']"),
      ).toHaveLength(0);
    });
  });

  describe("签署人与发送", () => {
    it("prefills the signer from the lead contact and validates the phone number", async () => {
      const user = userEvent.setup();
      await goToSignerStep(user);
      expect(screen.getByDisplayValue("林知远")).toBeInTheDocument();
      expect(screen.getByDisplayValue("行政总监")).toBeInTheDocument();
      const phone = screen.getByDisplayValue("13800000001");
      await user.clear(phone);
      await user.click(screen.getByTestId("next-button"));
      expect(screen.getByTestId("signer-phone-error")).toHaveTextContent("请填写签署人手机号");
      await user.type(phone, "12345");
      expect(screen.getByTestId("signer-phone-error")).toHaveTextContent("请输入 11 位手机号");
      await user.clear(phone);
      await user.type(phone, "13900000002");
      await user.click(screen.getByTestId("next-button"));
      await screen.findByRole("heading", { name: "确认发送" });
    });

    it("renders the fixed signing order as read-only", async () => {
      const user = userEvent.setup();
      await goToSignerStep(user);
      const order = screen.getByTestId("signing-order");
      expect(order).toHaveTextContent("签约企业签署人");
      expect(order).toHaveTextContent("运营方（会所负责人）");
      expect(within(order).queryAllByRole("button")).toHaveLength(0);
      expect(order.querySelector(".flow-track")?.getAttribute("aria-label")).toBe("先签约企业后运营方");
    });

    it("formats the fen amounts as thousand separated yuan", async () => {
      await openWizard("normal");
      expect(screen.getByTestId("clause-monthly-rent")).toHaveTextContent("48,600.00 元");
      expect(screen.getByTestId("clause-total")).toHaveTextContent("1,749,600.00 元");
      expect(screen.getByTestId("clause-first-year")).toHaveTextContent("583,200.00 元");
      expect(screen.getByTestId("clause-deposit")).toHaveTextContent("97,200.00 元");
    });

    it("sends the signing request, shows the toast and navigates to the contract detail", async () => {
      const user = userEvent.setup();
      await goToConfirmStep(user);
      await user.click(screen.getByRole("checkbox", { name: "已与签约企业确认合同内容" }));
      await user.click(screen.getByTestId("send-button"));
      await screen.findByRole("heading", { name: "合同详情" });
      expect(await screen.findByText("已发起签署，签署链接将由电子签平台短信发送")).toBeInTheDocument();
      expect(screen.getByTestId("signed-banner")).toHaveTextContent("签署邀请已发送");
    });

    it("maps the provider error code to a Chinese message and stays on the step", async () => {
      const user = userEvent.setup();
      await goToConfirmStep(user, "send-error");
      await user.click(screen.getByRole("checkbox", { name: "已与签约企业确认合同内容" }));
      await user.click(screen.getByTestId("send-button"));
      const error = await screen.findByTestId("send-error");
      expect(error).toHaveTextContent("电子签平台暂不可用，请稍后重试");
      expect(error).toHaveTextContent("TRC-2026-1209-0042");
      expect(screen.getByRole("heading", { name: "确认发送" })).toBeInTheDocument();
      expect(screen.getByTestId("send-button")).toHaveAttribute("aria-disabled", "false");
    });

    it("masks the phone in the summary and keeps it out of errors and console output", async () => {
      const user = userEvent.setup();
      const consoleSpies = [
        vi.spyOn(console, "log").mockImplementation(() => {}),
        vi.spyOn(console, "warn").mockImplementation(() => {}),
        vi.spyOn(console, "error").mockImplementation(() => {}),
      ];
      try {
        await goToConfirmStep(user, "send-error");
        expect(screen.getByTestId("summary-phone")).toHaveTextContent("138****0001");
        await user.click(screen.getByRole("checkbox", { name: "已与签约企业确认合同内容" }));
        await user.click(screen.getByTestId("send-button"));
        const error = await screen.findByTestId("send-error");
        expect(error).toHaveTextContent("电子签平台暂不可用");
        expect(error.textContent ?? "").not.toContain("13800000001");
        const logged = consoleSpies.map((spy) => spy.mock.calls.flat().join(" ")).join(" ");
        expect(logged).not.toContain("13800000001");
      } finally {
        consoleSpies.forEach((spy) => spy.mockRestore());
      }
    });
  });
});

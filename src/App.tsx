import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import ContractDetail from "./pages/sales/contracts/ContractDetail";
import SendSignWizard from "./pages/sales/contracts/SendSignWizard";

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Navigate to="/sales/contracts/HT-2026-0088/send-sign" replace />} />
        <Route path="/sales/contracts/:id/send-sign" element={<SendSignWizard />} />
        <Route path="/sales/contracts/:id" element={<ContractDetail />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

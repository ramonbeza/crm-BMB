import type { ReactNode } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { useAuthStore } from "@/store/authStore";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Layout } from "@/components/Layout";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { LoginPage } from "@/pages/LoginPage";
import { DashboardPage } from "@/pages/DashboardPage";
import { ClientsPage } from "@/pages/ClientsPage";
import { ClientFormPage } from "@/pages/ClientFormPage";
import { ClientDetailPage } from "@/pages/ClientDetailPage";
import { MeetingsPage } from "@/pages/MeetingsPage";
import { AttendancesPage } from "@/pages/AttendancesPage";
import { ProceduresPage } from "@/pages/ProceduresPage";
import { ProcedureDetailPage } from "@/pages/ProcedureDetailPage";
import { PropertiesPage } from "@/pages/PropertiesPage";
import { PropertyDetailPage } from "@/pages/PropertyDetailPage";
import { QuotesPage } from "@/pages/QuotesPage";
import { ReceiptsPage } from "@/pages/ReceiptsPage";
import { QuoteDetailPage } from "@/pages/QuoteDetailPage";
import { ContractsPage, ContractDetailPage } from "@/pages/ContractsPage";
import { FinanceiroPage } from "@/pages/FinanceiroPage";
import { ComunicacoesPage } from "@/pages/ComunicacoesPage";
import { PrazosPage } from "@/pages/PrazosPage";
import { RelatoriosPage } from "@/pages/RelatoriosPage";
import { IntegracoesPage } from "@/pages/IntegracoesPage";
import { LegislacaoPage } from "@/pages/LegislacaoPage";
import { UsersPage } from "@/pages/UsersPage";
import { WorkspacePage } from "@/pages/WorkspacePage";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, staleTime: 30_000 },
  },
});

// Financeiro é restrito a administradores
function AdminOnlyRoute({ children }: { children: ReactNode }) {
  const user = useAuthStore((s) => s.user);
  if (user?.role !== "admin") return <Navigate to="/" replace />;
  return <>{children}</>;
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route element={<ProtectedRoute />}>
            <Route element={<Layout />}>
              <Route path="/" element={<DashboardPage />} />
              <Route path="/clientes" element={<ClientsPage />} />
              <Route path="/clientes/novo" element={<ClientFormPage />} />
              <Route path="/clientes/:id" element={<ClientDetailPage />} />
              <Route path="/clientes/:id/editar" element={<ClientFormPage />} />
              <Route path="/agenda" element={<MeetingsPage />} />
              <Route path="/atendimentos" element={<AttendancesPage />} />
              <Route path="/procedimentos" element={<ProceduresPage />} />
              <Route path="/procedimentos/:id" element={<ProcedureDetailPage />} />
              <Route path="/imoveis" element={<PropertiesPage />} />
              <Route path="/imoveis/:id" element={<PropertyDetailPage />} />
              <Route path="/orcamentos" element={<QuotesPage />} />
              <Route path="/recibos" element={<ReceiptsPage />} />
              <Route path="/orcamentos/:id" element={<QuoteDetailPage />} />
              <Route path="/contratos" element={<ContractsPage />} />
              <Route path="/contratos/:id" element={<ContractDetailPage />} />
              <Route path="/financeiro" element={<AdminOnlyRoute><FinanceiroPage /></AdminOnlyRoute>} />
              <Route path="/comunicacoes" element={<ComunicacoesPage />} />
              <Route path="/prazos" element={<PrazosPage />} />
              <Route path="/relatorios" element={<RelatoriosPage />} />
              <Route path="/integracoes" element={<IntegracoesPage />} />
              <Route path="/legislacao" element={<LegislacaoPage />} />
              <Route path="/minha-area" element={<WorkspacePage />} />
              <Route path="/usuarios" element={<UsersPage />} />
            </Route>
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </QueryClientProvider>
  );
}

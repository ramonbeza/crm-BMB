import { useState } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, CheckCircle2, Circle, Clock, AlertCircle, ChevronDown, ChevronUp, FileText, Plus, Receipt, User, Briefcase, DollarSign, X, Sparkles, ExternalLink, Copy, Check, Trash2, Pencil } from "lucide-react";
import { api } from "@/lib/api";
import type { Procedure, Stage, StageStatus, ProcedureStatus, ChecklistItem, ChecklistStatus, ProcedureFinancialSummary, FinancialEntryListItem, PaginatedFinancialEntries, EntryTipo, EntryCategory, User as UserType } from "@/types";
import { formatDate } from "@/lib/utils";
import { AIDocumentPanel } from "@/components/AIDocumentPanel";
import { ExtractedDocumentsPanel } from "@/components/ExtractedDocumentsPanel";
import { ProcedureCollabPanel } from "@/components/ProcedureCollabPanel";
import { WorkflowAssistantPanel } from "@/components/WorkflowAssistantPanel";
import { useAuthStore } from "@/store/authStore";

// ── CopyButton ────────────────────────────────────────────────────────────────

function CopyButton({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);
  const handle = () => {
    navigator.clipboard.writeText(value).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    });
  };
  return (
    <button
      onClick={handle}
      title="Copiar"
      className="inline-flex items-center gap-1 text-xs text-gray-400 hover:text-primary-600 transition-colors ml-1"
    >
      {copied ? <Check size={12} className="text-green-500" /> : <Copy size={12} />}
    </button>
  );
}

// ── PortaisExternosCard ───────────────────────────────────────────────────────

const ONR_LINKS = [
  {
    label: "ONR — Acompanhar protocolo",
    url: "https://www.onr.org.br/acompanhar-protocolo",
    hint: "Portal nacional de rastreamento de protocolos no cartório",
  },
  {
    label: "ONR — Solicitar certidão",
    url: "https://www.onr.org.br/certidao",
    hint: "Pedido eletrônico de certidão de matrícula / ônus reais",
  },
  {
    label: "Arisp (SP) — RI Online",
    url: "https://www.arisp.com.br/ri/acesso",
    hint: "Sistema de Registro de Imóveis de SP — acompanhamento e certidões",
  },
  {
    label: "e-Notariado — Consulta",
    url: "https://www.e-notariado.org.br",
    hint: "Portal nacional de notas e declarações eletrônicas",
  },
];

function PortaisExternosCard({ matricula, incra, inscricaoImobiliaria }: {
  matricula: string | null;
  incra: string | null;
  inscricaoImobiliaria: string | null;
}) {
  const [expanded, setExpanded] = useState(false);
  const hasIds = matricula || incra || inscricaoImobiliaria;

  return (
    <div className="bg-white border border-gray-200 rounded-xl p-5 mb-5">
      <button
        onClick={() => setExpanded((p) => !p)}
        className="w-full flex items-center justify-between gap-3"
      >
        <div className="flex items-center gap-2">
          <ExternalLink size={16} className="text-gray-400" />
          <span className="text-sm font-semibold text-gray-700">Portais externos — Cartório / ONR</span>
        </div>
        {expanded ? <ChevronUp size={15} className="text-gray-400" /> : <ChevronDown size={15} className="text-gray-400" />}
      </button>

      {expanded && (
        <div className="mt-4 space-y-4">
          {/* Identificadores para copiar */}
          {hasIds && (
            <div className="flex flex-wrap gap-x-6 gap-y-2 px-3 py-2.5 bg-gray-50 rounded-lg text-xs text-gray-600">
              {matricula && (
                <span className="flex items-center gap-1">
                  <span className="font-medium text-gray-500">Matrícula:</span>
                  <span className="font-mono">{matricula}</span>
                  <CopyButton value={matricula} />
                </span>
              )}
              {inscricaoImobiliaria && (
                <span className="flex items-center gap-1">
                  <span className="font-medium text-gray-500">Ins. Imobiliária:</span>
                  <span className="font-mono">{inscricaoImobiliaria}</span>
                  <CopyButton value={inscricaoImobiliaria} />
                </span>
              )}
              {incra && (
                <span className="flex items-center gap-1">
                  <span className="font-medium text-gray-500">INCRA:</span>
                  <span className="font-mono">{incra}</span>
                  <CopyButton value={incra} />
                </span>
              )}
            </div>
          )}

          {/* Links */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {ONR_LINKS.map((link) => (
              <a
                key={link.url}
                href={link.url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-start gap-2.5 p-3 rounded-lg border border-gray-100 hover:border-primary-200 hover:bg-primary-50 transition-colors group"
              >
                <ExternalLink size={13} className="text-gray-300 group-hover:text-primary-500 mt-0.5 flex-shrink-0" />
                <div className="min-w-0">
                  <p className="text-sm font-medium text-gray-700 group-hover:text-primary-700">{link.label}</p>
                  <p className="text-xs text-gray-400 mt-0.5 leading-snug">{link.hint}</p>
                </div>
              </a>
            ))}
          </div>

          <p className="text-xs text-gray-400 px-1">
            Copie o número da matrícula acima e cole no campo de busca do portal desejado.
            Para estados sem sistema ONR, acesse diretamente o site do cartório competente.
          </p>
        </div>
      )}
    </div>
  );
}

// ── label maps ───────────────────────────────────────────────────────────────

const statusLabel: Record<ProcedureStatus, string> = {
  em_andamento: "Em andamento",
  concluido: "Concluído",
  cancelado: "Cancelado",
};
const statusCls: Record<ProcedureStatus, string> = {
  em_andamento: "bg-blue-50 text-blue-700 border-blue-200",
  concluido: "bg-green-50 text-green-700 border-green-200",
  cancelado: "bg-gray-100 text-gray-500 border-gray-200",
};

const stageLabel: Record<StageStatus, string> = {
  pendente: "Pendente",
  em_andamento: "Em andamento",
  concluida: "Concluída",
};
const stageIcon: Record<StageStatus, typeof Circle> = {
  pendente: Circle,
  em_andamento: Clock,
  concluida: CheckCircle2,
};
const stageCls: Record<StageStatus, string> = {
  pendente: "text-gray-400",
  em_andamento: "text-blue-500",
  concluida: "text-green-500",
};

// ── StageRow ─────────────────────────────────────────────────────────────────

interface StageRowProps {
  stage: Stage;
  procedureId: string;
  pendingChecklistCount: number;
  onUpdate: () => void;
}

function StageRow({ stage, procedureId, pendingChecklistCount, onUpdate }: StageRowProps) {
  const qc = useQueryClient();
  const [expanded, setExpanded] = useState(false);
  const [notes, setNotes] = useState(stage.notes ?? "");
  const [dueDate, setDueDate] = useState(stage.due_date ?? "");

  const update = useMutation({
    mutationFn: async (payload: Partial<{ status: StageStatus; due_date: string | null; notes: string | null }>) =>
      (await api.put(`/procedures/${procedureId}/stages/${stage.id}`, payload)).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["procedure", procedureId] });
      onUpdate();
    },
  });

  const Icon = stageIcon[stage.status];

  const cycleStatus = () => {
    const next: Record<StageStatus, StageStatus> = {
      pendente: "em_andamento",
      em_andamento: "concluida",
      concluida: "pendente",
    };
    const nextStatus = next[stage.status];
    if (
      nextStatus === "concluida" &&
      stage.order === 1 &&
      pendingChecklistCount > 0
    ) {
      const ok = window.confirm(
        `Atenção: há ${pendingChecklistCount} item(s) de checklist ainda pendente(s).\n\nDeseja concluir esta etapa mesmo assim?`
      );
      if (!ok) return;
    }
    update.mutate({ status: nextStatus });
  };

  const saveExtra = () => {
    update.mutate({
      due_date: dueDate || null,
      notes: notes || null,
    });
    setExpanded(false);
  };

  return (
    <div className={`border rounded-lg overflow-hidden ${stage.status === "concluida" ? "border-green-200 bg-green-50/30" : "border-gray-200"}`}>
      <div className="flex items-center gap-3 px-4 py-3">
        <span className="text-xs font-mono text-gray-400 w-5">{stage.order}</span>

        <button
          onClick={cycleStatus}
          disabled={update.isPending}
          className={`flex-shrink-0 transition-colors ${stageCls[stage.status]} hover:opacity-70`}
          title={`Status: ${stageLabel[stage.status]} — clique para avançar`}
        >
          <Icon size={20} />
        </button>

        <span className={`flex-1 text-sm font-medium ${stage.status === "concluida" ? "line-through text-gray-400" : "text-gray-800"}`}>
          {stage.name}
        </span>

        <span className={`text-xs px-2 py-0.5 rounded-full font-medium border ${
          stage.status === "pendente" ? "bg-gray-50 text-gray-500 border-gray-200" :
          stage.status === "em_andamento" ? "bg-blue-50 text-blue-600 border-blue-200" :
          "bg-green-50 text-green-600 border-green-200"
        }`}>
          {stageLabel[stage.status]}
        </span>

        {stage.due_date && (
          <span className="text-xs text-gray-400">{formatDate(stage.due_date)}</span>
        )}

        <button
          onClick={() => setExpanded((v) => !v)}
          className="text-gray-400 hover:text-gray-600 ml-1"
        >
          {expanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
        </button>
      </div>

      {expanded && (
        <div className="px-4 pb-4 border-t border-gray-100 bg-white space-y-3 pt-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Prazo da etapa</label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full px-3 py-1.5 border border-gray-200 rounded-md text-sm"
              />
            </div>
            {stage.completed_at && (
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Concluída em</label>
                <p className="text-sm text-gray-500 pt-1.5">
                  {new Date(stage.completed_at).toLocaleDateString("pt-BR")}
                </p>
              </div>
            )}
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Observações</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Observações sobre esta etapa..."
              className="w-full px-3 py-1.5 border border-gray-200 rounded-md text-sm resize-none"
            />
          </div>
          <div className="flex gap-2">
            <button
              onClick={saveExtra}
              disabled={update.isPending}
              className="px-3 py-1.5 bg-primary-600 hover:bg-primary-700 text-white text-xs font-medium rounded-md disabled:opacity-50"
            >
              Salvar
            </button>
            <button
              onClick={() => setExpanded(false)}
              className="px-3 py-1.5 border border-gray-200 text-xs text-gray-600 rounded-md hover:bg-gray-50"
            >
              Cancelar
            </button>
          </div>
          {stage.notes && !expanded && (
            <p className="text-xs text-gray-500 italic">{stage.notes}</p>
          )}
        </div>
      )}
    </div>
  );
}

// ── ProcedureDetailPage ───────────────────────────────────────────────────────

// ── TagsEditor ────────────────────────────────────────────────────────────────

function TagsEditor({ procedureId, tags, canEdit }: { procedureId: string; tags: string[]; canEdit: boolean }) {
  const qc = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<string[]>(tags);
  const [input, setInput] = useState("");
  const [error, setError] = useState<string | null>(null);

  const save = useMutation({
    mutationFn: async (next: string[]) => (await api.put(`/procedures/${procedureId}`, { tags: next })).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["procedure", procedureId] });
      qc.invalidateQueries({ queryKey: ["procedures"] });
      qc.invalidateQueries({ queryKey: ["workspace"] });
      setEditing(false);
      setError(null);
    },
    onError: () => setError("Não foi possível salvar as etiquetas."),
  });

  const startEdit = () => {
    setDraft(tags);
    setInput("");
    setError(null);
    setEditing(true);
  };

  const addFromInput = () => {
    const parts = input.split(",").map((t) => t.trim()).filter(Boolean);
    if (parts.length === 0) return draft;
    const next = [...draft];
    for (const t of parts) if (!next.some((x) => x.toLowerCase() === t.toLowerCase())) next.push(t);
    setDraft(next);
    setInput("");
    return next;
  };

  if (!editing) {
    return (
      <>
        {tags.map((t) => (
          <span key={t} className="px-2 py-0.5 rounded bg-red-50 text-red-600 text-xs font-medium">
            {t}
          </span>
        ))}
        {canEdit && (
          <button
            onClick={startEdit}
            className="inline-flex items-center gap-1 text-xs text-gray-400 hover:text-primary-600 px-1.5 py-0.5 rounded hover:bg-primary-50"
            title="Editar etiquetas"
          >
            <Pencil size={12} />
            {tags.length === 0 ? "Adicionar etiqueta" : "Editar"}
          </button>
        )}
      </>
    );
  }

  return (
    <div className="flex items-center gap-1.5 flex-wrap">
      {draft.map((t) => (
        <span key={t} className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-red-50 text-red-600 text-xs font-medium">
          {t}
          <button onClick={() => setDraft(draft.filter((x) => x !== t))} title="Remover" className="hover:text-red-800">
            <X size={11} />
          </button>
        </span>
      ))}
      <input
        autoFocus
        value={input}
        onChange={(e) => setInput(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === ",") {
            e.preventDefault();
            addFromInput();
          }
        }}
        placeholder="Nova etiqueta..."
        className="px-2 py-1 border border-gray-300 rounded text-xs w-36"
      />
      <button
        onClick={() => save.mutate(addFromInput())}
        disabled={save.isPending}
        className="p-1 rounded text-green-600 hover:bg-green-50 disabled:opacity-40"
        title="Salvar etiquetas"
      >
        <Check size={15} />
      </button>
      <button onClick={() => setEditing(false)} className="p-1 rounded text-gray-400 hover:bg-gray-100" title="Cancelar">
        <X size={15} />
      </button>
      {error && <span className="text-xs text-red-600">{error}</span>}
    </div>
  );
}

export function ProcedureDetailPage() {
  const { id } = useParams<{ id: string }>();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { user: currentUser } = useAuthStore();
  const isInternal = currentUser?.role !== "despachante_externo";

  const { data: p, isLoading } = useQuery<Procedure>({
    queryKey: ["procedure", id],
    queryFn: async () => (await api.get<Procedure>(`/procedures/${id}`)).data,
    enabled: !!id,
  });

  const { data: despachantes } = useQuery<UserType[]>({
    queryKey: ["users-despachantes"],
    queryFn: async () => {
      const res = await api.get<UserType[]>("/users");
      return res.data.filter((u) => u.role === "despachante_externo");
    },
    enabled: isInternal,
  });

  const { data: allUsers = [] } = useQuery<UserType[]>({
    queryKey: ["users-all"],
    queryFn: async () => (await api.get<UserType[]>("/users")).data,
    enabled: isInternal,
  });

  const updateStatus = useMutation({
    mutationFn: async (newStatus: ProcedureStatus) =>
      (await api.put(`/procedures/${id}`, { status: newStatus })).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["procedure", id] }),
  });

  const assignExecutor = useMutation({
    mutationFn: async (executor_user_id: string | null) =>
      (await api.put(`/procedures/${id}`, { executor_user_id })).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["procedure", id] }),
  });

  const deleteProcedure = useMutation({
    mutationFn: async () => api.delete(`/procedures/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["procedures"] });
      navigate("/procedimentos");
    },
  });

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <p className="text-gray-400 text-sm">Carregando...</p>
      </div>
    );
  }

  if (!p) {
    return (
      <div className="flex flex-col items-center justify-center h-64 gap-3">
        <AlertCircle className="text-red-400" size={32} />
        <p className="text-gray-500 text-sm">Procedimento não encontrado.</p>
        <Link to="/procedimentos" className="text-primary-600 text-sm hover:underline">
          ← Voltar
        </Link>
      </div>
    );
  }

  const protocolFormatted = `BMB-${new Date(p.opened_at).getFullYear()}-${String(p.protocol_number).padStart(4, "0")}`;
  const stagesDone = p.stages.filter((s) => s.status === "concluida").length;
  const pendingChecklistCount = p.checklist_items.filter((i) => i.status === "pendente").length;

  return (
    <div className="max-w-4xl mx-auto">
      {/* Back link */}
      <Link
        to="/procedimentos"
        className="inline-flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-800 mb-5"
      >
        <ArrowLeft size={16} />
        Procedimentos
      </Link>

      {/* Header */}
      <div className="bg-white border border-gray-200 rounded-xl p-6 mb-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-3 flex-wrap">
              <h1 className="text-2xl font-bold text-gray-900 font-mono">{protocolFormatted}</h1>
              <span className={`inline-flex px-2.5 py-1 rounded-md text-xs font-semibold border ${statusCls[p.status]}`}>
                {statusLabel[p.status]}
              </span>
              <TagsEditor procedureId={p.id} tags={p.tags} canEdit={isInternal} />
            </div>
            <p className="text-sm text-gray-500 mt-1">{p.procedure_type_label}</p>
          </div>

          {/* Status change — only internal users */}
          {isInternal && (
            <div className="flex flex-wrap gap-2 items-center">
              <button
                onClick={() => navigate("/orcamentos", {
                  state: {
                    prefill: {
                      client_id: p.client_id,
                      client_name: p.client_name,
                      procedure_id: p.id,
                      procedure_label: `${protocolFormatted} — ${p.procedure_type_label}`,
                    },
                  },
                })}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-primary-200 text-primary-700 hover:bg-primary-50 rounded-md transition-colors"
                title="Criar orçamento para este procedimento"
              >
                <Receipt size={13} />
                Criar orçamento
              </button>
              <div className="h-4 w-px bg-gray-200" />
              {(["em_andamento", "concluido", "cancelado"] as ProcedureStatus[]).map((s) => (
                <button
                  key={s}
                  onClick={() => {
                    if (s === "concluido" && pendingChecklistCount > 0) {
                      const ok = window.confirm(
                        `Atenção: há ${pendingChecklistCount} item(s) de checklist pendente(s).\n\nDeseja concluir o procedimento mesmo assim?`
                      );
                      if (!ok) return;
                    }
                    updateStatus.mutate(s);
                  }}
                  disabled={p.status === s || updateStatus.isPending}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors disabled:opacity-40 disabled:cursor-default ${
                    p.status === s
                      ? statusCls[s]
                      : "border-gray-200 text-gray-500 hover:bg-gray-50"
                  }`}
                >
                  {statusLabel[s]}
                </button>
              ))}
              {isInternal && (
                <>
                  <div className="h-4 w-px bg-gray-200" />
                  <button
                    onClick={() => {
                      const ok = window.confirm(
                        `Excluir o procedimento ${protocolFormatted}?\n\nEsta ação é irreversível e remove todas as etapas, checklist, notas, tarefas e anexos associados.`
                      );
                      if (!ok) return;
                      deleteProcedure.mutate();
                    }}
                    disabled={deleteProcedure.isPending}
                    className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-red-200 text-red-600 hover:bg-red-50 rounded-md transition-colors disabled:opacity-40"
                    title="Excluir procedimento"
                  >
                    <Trash2 size={13} />
                    Excluir
                  </button>
                </>
              )}
            </div>
          )}
        </div>

        {/* Meta grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-8 gap-y-3 mt-5 pt-5 border-t border-gray-100">
          <InfoField label="Cliente" value={p.client_name ?? "—"} />
          <InfoField label="Responsável" value={p.responsible_name ?? "—"} />
          <InfoField label="Data de abertura" value={formatDate(p.opened_at)} />
          {p.deadline && <InfoField label="Prazo" value={formatDate(p.deadline)} />}
          {p.requerente && <InfoField label="Requerente / Proprietário" value={p.requerente} />}
          {p.matricula && <InfoField label="Matrícula" value={p.matricula} />}
          {p.incra && <InfoField label="INCRA" value={p.incra} />}
          {p.inscricao_imobiliaria && (
            <InfoField label="Inscrição Imobiliária" value={p.inscricao_imobiliaria} />
          )}
          {/* Executor (despachante-externo) */}
          <div>
            <p className="text-xs font-medium text-gray-500 mb-1">Despachante executor</p>
            {isInternal ? (
              <select
                value={p.executor_user_id ?? ""}
                onChange={(e) => assignExecutor.mutate(e.target.value || null)}
                disabled={assignExecutor.isPending}
                className="text-sm border border-gray-200 rounded-md px-2 py-1 text-gray-700 bg-white w-full max-w-[200px]"
              >
                <option value="">— Sem executor —</option>
                {(despachantes ?? []).map((d) => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
              </select>
            ) : (
              <p className="text-sm text-gray-900">{p.executor_name ?? "—"}</p>
            )}
          </div>
        </div>

        {p.property_description && (
          <div className="mt-4 pt-4 border-t border-gray-100">
            <p className="text-xs font-medium text-gray-500 mb-1">Descrição do imóvel</p>
            <p className="text-sm text-gray-700">{p.property_description}</p>
          </div>
        )}
      </div>

      {/* Portais externos */}
      <PortaisExternosCard
        matricula={p.matricula}
        incra={p.incra}
        inscricaoImobiliaria={p.inscricao_imobiliaria}
      />

      {/* Stages */}
      <div className="bg-white border border-gray-200 rounded-xl p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-base font-bold text-gray-900">Etapas do procedimento</h2>
          <div className="flex items-center gap-2">
            <div className="h-2 w-32 bg-gray-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-primary-500 rounded-full transition-all"
                style={{ width: `${p.stages.length ? (stagesDone / p.stages.length) * 100 : 0}%` }}
              />
            </div>
            <span className="text-xs text-gray-500">
              {stagesDone}/{p.stages.length} concluída{stagesDone !== 1 ? "s" : ""}
            </span>
          </div>
        </div>

        <div className="space-y-2">
          {[...p.stages]
            .sort((a, b) => a.order - b.order)
            .map((stage) => (
              <StageRow
                key={stage.id}
                stage={stage}
                procedureId={p.id}
                pendingChecklistCount={pendingChecklistCount}
                onUpdate={() => qc.invalidateQueries({ queryKey: ["procedure", id] })}
              />
            ))}
        </div>
      </div>

      {/* Checklist */}
      <ChecklistPanel procedureId={p.id} items={p.checklist_items} />

      {/* Financeiro */}
      {currentUser?.role === "admin" && <FinancialPanel procedureId={p.id} />}

      {/* Extração de documentos */}
      <div className="bg-white border border-gray-200 rounded-xl p-6 mt-5">
        <div className="flex items-center gap-2 mb-5">
          <div className="p-1.5 bg-blue-50 rounded-lg">
            <FileText size={16} className="text-blue-600" />
          </div>
          <h2 className="text-base font-bold text-gray-900">Documentos</h2>
          <span className="text-xs bg-primary-50 text-primary-600 px-2 py-0.5 rounded font-medium">IA</span>
        </div>
        <ExtractedDocumentsPanel procedureId={p.id} />
      </div>

      {/* Colaboração: notas, tarefas, transferências, anexos */}
      {isInternal && (
        <div className="mt-5">
          <ProcedureCollabPanel
            procedureId={p.id}
            users={allUsers}
            canTransfer
          />
        </div>
      )}

      {/* Assistente de fluxo + Geração de documentos */}
      <ProcedureAISection procedureId={p.id} procedureType={p.procedure_type} />
    </div>
  );
}

// ── ProcedureAISection ────────────────────────────────────────────────────────
// Wrapper com tabs: Assistente de Fluxo | Gerar Documentos

type AITab = "workflow" | "generate";

function ProcedureAISection({ procedureId, procedureType }: { procedureId: string; procedureType: string }) {
  const [tab, setTab] = useState<AITab>("workflow");
  const handleGenerateDoc = (_docType: string) => {
    setTab("generate");
  };

  return (
    <div className="bg-white border border-gray-200 rounded-xl mt-5 overflow-hidden">
      {/* Tab header */}
      <div className="flex border-b border-gray-200">
        <button
          onClick={() => setTab("workflow")}
          className={`flex items-center gap-2 px-5 py-3.5 text-sm font-medium transition-colors ${
            tab === "workflow"
              ? "border-b-2 border-violet-500 text-violet-700 bg-violet-50/50"
              : "text-gray-500 hover:text-gray-800"
          }`}
        >
          <Sparkles size={15} />
          Assistente de Fluxo
        </button>
        <button
          onClick={() => setTab("generate")}
          className={`flex items-center gap-2 px-5 py-3.5 text-sm font-medium transition-colors ${
            tab === "generate"
              ? "border-b-2 border-violet-500 text-violet-700 bg-violet-50/50"
              : "text-gray-500 hover:text-gray-800"
          }`}
        >
          <FileText size={15} />
          Gerar Documentos
        </button>
        <span className="ml-auto self-center pr-4 text-xs text-gray-400 bg-gray-50 px-2 py-0.5 rounded-full mr-4">Claude</span>
      </div>

      <div className="p-6">
        {tab === "workflow" && (
          <WorkflowAssistantPanel
            procedureId={procedureId}
            onGenerateDoc={handleGenerateDoc}
          />
        )}
        {tab === "generate" && (
          <AIDocumentPanel
            procedureId={procedureId}
            procedureType={procedureType}
          />
        )}
      </div>
    </div>
  );
}

// ── ChecklistPanel ────────────────────────────────────────────────────────────

const checklistStatusLabel: Record<ChecklistStatus, string> = {
  pendente: "Pendente",
  recebido: "Recebido",
  em_analise: "Em análise",
  aprovado: "Aprovado",
  rejeitado: "Rejeitado",
};

const checklistStatusCls: Record<ChecklistStatus, string> = {
  pendente: "bg-gray-100 text-gray-500",
  recebido: "bg-blue-50 text-blue-600",
  em_analise: "bg-amber-50 text-amber-600",
  aprovado: "bg-green-50 text-green-600",
  rejeitado: "bg-red-50 text-red-600",
};

function ChecklistPanel({ procedureId, items }: { procedureId: string; items: ChecklistItem[] }) {
  const qc = useQueryClient();
  const [newItem, setNewItem] = useState("");
  const [newResp, setNewResp] = useState<"cliente" | "escritorio">("cliente");
  const [addingItem, setAddingItem] = useState(false);

  const updateItem = useMutation({
    mutationFn: async ({ itemId, status }: { itemId: string; status: string }) =>
      (await api.put(`/properties/checklist/item/${itemId}`, { status })).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["procedure", procedureId] }),
  });

  const addItem = useMutation({
    mutationFn: async () =>
      (await api.post(`/properties/checklist/${procedureId}`, { name: newItem, responsavel: newResp })).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["procedure", procedureId] });
      setNewItem("");
      setAddingItem(false);
    },
  });

  const nextStatus: Record<string, ChecklistStatus> = {
    pendente: "recebido",
    recebido: "em_analise",
    em_analise: "aprovado",
    aprovado: "pendente",
    rejeitado: "pendente",
  };

  const done = items.filter((i) => i.status === "aprovado").length;

  return (
    <div className="bg-white border border-gray-200 rounded-xl p-6 mt-5">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <FileText size={18} className="text-gray-400" />
          <h2 className="text-base font-bold text-gray-900">Checklist de documentos</h2>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-xs text-gray-400">{done}/{items.length} aprovado{done !== 1 ? "s" : ""}</span>
          <button
            onClick={() => setAddingItem((v) => !v)}
            className="flex items-center gap-1 text-xs text-primary-600 hover:text-primary-800"
          >
            <Plus size={14} />
            Adicionar
          </button>
        </div>
      </div>

      {items.length === 0 && !addingItem && (
        <p className="text-sm text-gray-400 text-center py-6">
          Nenhum item de checklist. Este tipo de procedimento não possui template pré-definido ou nenhum item foi adicionado.
        </p>
      )}

      <div className="space-y-1.5">
        {[...items].sort((a, b) => a.order - b.order).map((item) => (
          <div
            key={item.id}
            className={`flex items-center gap-3 px-3 py-2.5 rounded-lg border ${
              item.status === "aprovado"
                ? "border-green-200 bg-green-50/30"
                : item.status === "rejeitado"
                ? "border-red-200 bg-red-50/30"
                : "border-gray-100 hover:bg-gray-50"
            }`}
          >
            <span className="text-xs text-gray-400 w-5 flex-shrink-0">{item.order}</span>

            <span className={`flex-1 text-sm ${item.status === "aprovado" ? "line-through text-gray-400" : "text-gray-800"}`}>
              {item.name}
            </span>

            <span
              className={`flex items-center gap-1 text-xs flex-shrink-0 ${
                item.responsavel === "cliente" ? "text-blue-500" : "text-purple-500"
              }`}
              title={item.responsavel === "cliente" ? "Responsável: Cliente" : "Responsável: Escritório"}
            >
              {item.responsavel === "cliente" ? <User size={12} /> : <Briefcase size={12} />}
              {item.responsavel === "cliente" ? "Cliente" : "Escritório"}
            </span>

            <button
              onClick={() => updateItem.mutate({ itemId: item.id, status: nextStatus[item.status] })}
              disabled={updateItem.isPending}
              className={`text-xs px-2 py-0.5 rounded-full font-medium border cursor-pointer transition-colors hover:opacity-80 ${checklistStatusCls[item.status as ChecklistStatus]} border-current/20`}
              title="Clique para avançar o status"
            >
              {checklistStatusLabel[item.status as ChecklistStatus]}
            </button>
          </div>
        ))}
      </div>

      {addingItem && (
        <div className="mt-3 p-3 border border-dashed border-gray-300 rounded-lg bg-gray-50 space-y-2">
          <input
            autoFocus
            placeholder="Nome do documento..."
            value={newItem}
            onChange={(e) => setNewItem(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && newItem.trim() && addItem.mutate()}
            className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm"
          />
          <div className="flex items-center gap-2">
            <select
              value={newResp}
              onChange={(e) => setNewResp(e.target.value as "cliente" | "escritorio")}
              className="px-2 py-1.5 border border-gray-300 rounded-md text-xs bg-white"
            >
              <option value="cliente">Responsável: Cliente</option>
              <option value="escritorio">Responsável: Escritório</option>
            </select>
            <button
              onClick={() => addItem.mutate()}
              disabled={!newItem.trim() || addItem.isPending}
              className="px-3 py-1.5 bg-primary-600 hover:bg-primary-700 disabled:opacity-50 text-white text-xs font-medium rounded-md"
            >
              Adicionar
            </button>
            <button
              onClick={() => { setAddingItem(false); setNewItem(""); }}
              className="px-3 py-1.5 border border-gray-200 text-xs text-gray-600 rounded-md hover:bg-white"
            >
              Cancelar
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// ── FinancialPanel ────────────────────────────────────────────────────────────

const fmt = (v: number) =>
  v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

const TIPO_OPTIONS: { value: EntryTipo; label: string }[] = [
  { value: "custa_real", label: "Custa real" },
  { value: "repasse_despachante", label: "Repasse ao despachante" },
  { value: "honorario_recebido", label: "Honorário recebido" },
];
const CATEGORY_OPTIONS: { value: EntryCategory; label: string }[] = [
  { value: "cartorio", label: "Cartório" },
  { value: "imposto", label: "Imposto" },
  { value: "taxa", label: "Taxa" },
  { value: "diligencia", label: "Diligência" },
  { value: "despachante", label: "Despachante" },
  { value: "honorario", label: "Honorário" },
  { value: "outro", label: "Outro" },
];

const entryStatusCls: Record<string, string> = {
  pendente: "bg-amber-50 text-amber-700",
  pago: "bg-green-50 text-green-700",
  cancelado: "bg-gray-100 text-gray-400",
};
const tipoBadge: Record<string, string> = {
  custa_real: "bg-red-50 text-red-600",
  repasse_despachante: "bg-purple-50 text-purple-600",
  honorario_recebido: "bg-blue-50 text-blue-600",
};

function FinancialPanel({ procedureId }: { procedureId: string }) {
  const qc = useQueryClient();
  const [showCreate, setShowCreate] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [confirmPayId, setConfirmPayId] = useState<string | null>(null);
  const [form, setForm] = useState({
    tipo: "custa_real" as EntryTipo,
    category: "cartorio" as EntryCategory,
    description: "",
    value: "",
    status: "pendente",
    due_date: "",
    notas: "",
  });
  const set = (k: string, v: string) => setForm((f) => ({ ...f, [k]: v }));

  const { data: summary } = useQuery<ProcedureFinancialSummary>({
    queryKey: ["financial-summary", procedureId],
    queryFn: async () =>
      (await api.get<ProcedureFinancialSummary>(`/financial/procedure/${procedureId}`)).data,
  });

  const { data: entries } = useQuery<PaginatedFinancialEntries>({
    queryKey: ["financial-entries-proc", procedureId],
    queryFn: async () =>
      (await api.get<PaginatedFinancialEntries>("/financial", {
        params: { procedure_id: procedureId, page_size: 50 },
      })).data,
  });

  const createMutation = useMutation({
    mutationFn: async () =>
      api.post("/financial", {
        procedure_id: procedureId,
        tipo: form.tipo,
        category: form.category,
        description: form.description,
        value: parseFloat(form.value.replace(",", ".")) || 0,
        status: form.status,
        due_date: form.due_date || null,
        notas: form.notas || null,
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["financial-entries-proc", procedureId] });
      qc.invalidateQueries({ queryKey: ["financial-summary", procedureId] });
      qc.invalidateQueries({ queryKey: ["financial-dashboard"] });
      setShowCreate(false);
      setCreateError(null);
      setForm({ tipo: "custa_real", category: "cartorio", description: "", value: "", status: "pendente", due_date: "", notas: "" });
    },
    onError: (err: unknown) => {
      const detail = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      setCreateError(detail ?? "Erro ao salvar o lançamento.");
    },
  });

  const payMutation = useMutation({
    mutationFn: async (id: string) => api.post(`/financial/${id}/pagar`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["financial-entries-proc", procedureId] });
      qc.invalidateQueries({ queryKey: ["financial-summary", procedureId] });
      qc.invalidateQueries({ queryKey: ["financial-dashboard"] });
      setConfirmPayId(null);
    },
  });

  const items = entries?.items ?? [];

  return (
    <div className="bg-white border border-gray-200 rounded-xl p-6 mt-5">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <DollarSign size={18} className="text-gray-400" />
          <h2 className="text-base font-bold text-gray-900">Financeiro do procedimento</h2>
        </div>
        <button
          onClick={() => setShowCreate((v) => !v)}
          className="flex items-center gap-1 text-xs text-primary-600 hover:text-primary-800"
        >
          <Plus size={14} />
          Lançamento
        </button>
      </div>

      {/* Summary grid */}
      {summary && (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mb-5">
          <div className="bg-gray-50 rounded-lg p-3">
            <p className="text-xs text-gray-500 mb-0.5">Orçado total</p>
            <p className="text-sm font-bold text-gray-900">{fmt(summary.total_orcado)}</p>
          </div>
          <div className="bg-gray-50 rounded-lg p-3">
            <p className="text-xs text-gray-500 mb-0.5">Custas estimadas</p>
            <p className="text-sm font-bold text-gray-900">{fmt(summary.custas_estimadas_total)}</p>
          </div>
          <div className={`rounded-lg p-3 ${summary.variacao_custas > 0 ? "bg-red-50" : "bg-green-50"}`}>
            <p className="text-xs text-gray-500 mb-0.5">Variação custas</p>
            <p className={`text-sm font-bold ${summary.variacao_custas > 0 ? "text-red-600" : "text-green-600"}`}>
              {summary.variacao_custas >= 0 ? "+" : ""}{fmt(summary.variacao_custas)}
            </p>
          </div>
          <div className="bg-amber-50 rounded-lg p-3">
            <p className="text-xs text-gray-500 mb-0.5">Custas reais pendentes</p>
            <p className="text-sm font-bold text-amber-700">{fmt(summary.custas_reais_pendentes)}</p>
          </div>
          <div className="bg-purple-50 rounded-lg p-3">
            <p className="text-xs text-gray-500 mb-0.5">Repasses pendentes</p>
            <p className="text-sm font-bold text-purple-700">{fmt(summary.repasses_pendentes)}</p>
          </div>
          <div className="bg-blue-50 rounded-lg p-3">
            <p className="text-xs text-gray-500 mb-0.5">Parcelas a receber</p>
            <p className="text-sm font-bold text-blue-700">{fmt(summary.parcelas_pendentes)}</p>
          </div>
        </div>
      )}

      {/* Create form */}
      {showCreate && (
        <div className="mb-4 p-4 border border-dashed border-primary-300 rounded-lg bg-primary-50/30 space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-gray-700">Novo lançamento</p>
            <button onClick={() => setShowCreate(false)} className="text-gray-400 hover:text-gray-600">
              <X size={14} />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs text-gray-500 mb-0.5">Tipo</label>
              <select
                value={form.tipo}
                onChange={(e) => set("tipo", e.target.value)}
                className="w-full text-xs border border-gray-200 rounded px-2 py-1.5 bg-white"
              >
                {TIPO_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs text-gray-500 mb-0.5">Categoria</label>
              <select
                value={form.category}
                onChange={(e) => set("category", e.target.value)}
                className="w-full text-xs border border-gray-200 rounded px-2 py-1.5 bg-white"
              >
                {CATEGORY_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </div>
          </div>

          <input
            type="text"
            placeholder="Descrição *"
            value={form.description}
            onChange={(e) => set("description", e.target.value)}
            className="w-full text-xs border border-gray-200 rounded px-2 py-1.5"
          />

          <div className="grid grid-cols-3 gap-2">
            <input
              type="text"
              placeholder="Valor R$"
              value={form.value}
              onChange={(e) => set("value", e.target.value)}
              className="text-xs border border-gray-200 rounded px-2 py-1.5"
            />
            <select
              value={form.status}
              onChange={(e) => set("status", e.target.value)}
              className="text-xs border border-gray-200 rounded px-2 py-1.5 bg-white"
            >
              <option value="pendente">Pendente</option>
              <option value="pago">Pago</option>
            </select>
            <input
              type="date"
              value={form.due_date}
              onChange={(e) => set("due_date", e.target.value)}
              className="text-xs border border-gray-200 rounded px-2 py-1.5"
              placeholder="Vencimento"
            />
          </div>

          {createError && (
            <p className="text-xs text-red-600 bg-red-50 border border-red-200 rounded px-2 py-1.5">{createError}</p>
          )}
          <div className="flex gap-2">
            <button
              onClick={() => createMutation.mutate()}
              disabled={createMutation.isPending || !form.description || !form.value}
              className="px-3 py-1.5 bg-primary-600 text-white text-xs rounded disabled:opacity-50"
            >
              {createMutation.isPending ? "Salvando..." : "Salvar"}
            </button>
            <button
              onClick={() => { setShowCreate(false); setCreateError(null); }}
              className="px-3 py-1.5 border border-gray-200 text-xs text-gray-600 rounded"
            >
              Cancelar
            </button>
          </div>
        </div>
      )}

      {/* Entries list */}
      {items.length === 0 ? (
        <p className="text-sm text-gray-400 text-center py-6">
          Nenhum lançamento financeiro registrado para este procedimento.
        </p>
      ) : (
        <div className="space-y-1.5">
          {items.map((entry: FinancialEntryListItem) => (
            <div key={entry.id} className="flex items-center gap-3 px-3 py-2.5 rounded-lg border border-gray-100 hover:bg-gray-50">
              <span className={`text-xs px-2 py-0.5 rounded font-medium ${tipoBadge[entry.tipo] ?? ""}`}>
                {entry.tipo_label}
              </span>
              <span className="flex-1 text-sm text-gray-800 truncate">{entry.description}</span>
              <span className="text-sm font-semibold text-gray-900 tabular-nums">{fmt(entry.value)}</span>
              <span className={`text-xs px-2 py-0.5 rounded font-medium ${entryStatusCls[entry.status] ?? ""}`}>
                {entry.status_label}
              </span>
              {entry.due_date && (
                <span className="text-xs text-gray-400">
                  {new Date(entry.due_date + "T00:00:00").toLocaleDateString("pt-BR")}
                </span>
              )}
              {entry.status === "pendente" && (
                <button
                  onClick={() => setConfirmPayId(entry.id)}
                  disabled={payMutation.isPending}
                  className="text-xs text-green-600 hover:text-green-800 disabled:opacity-40"
                  title="Marcar como pago"
                >
                  <CheckCircle2 size={14} />
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Confirm pay modal */}
      {confirmPayId && (
        <div className="fixed inset-0 bg-black/30 z-50 flex items-center justify-center">
          <div className="bg-white rounded-xl p-6 max-w-sm mx-4 shadow-xl">
            <p className="text-base font-semibold text-gray-900 mb-2">Confirmar pagamento?</p>
            <p className="text-sm text-gray-500 mb-5">Esta ação marcará o lançamento como pago e não pode ser desfeita.</p>
            <div className="flex gap-3 justify-end">
              <button
                onClick={() => setConfirmPayId(null)}
                className="px-4 py-2 text-sm text-gray-600 border border-gray-200 rounded-lg hover:bg-gray-50"
              >
                Cancelar
              </button>
              <button
                onClick={() => payMutation.mutate(confirmPayId)}
                disabled={payMutation.isPending}
                className="px-4 py-2 text-sm bg-green-600 hover:bg-green-700 text-white rounded-lg disabled:opacity-50"
              >
                {payMutation.isPending ? "Salvando..." : "Confirmar"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Helper ────────────────────────────────────────────────────────────────────

function InfoField({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs font-medium text-gray-500">{label}</p>
      <p className="text-sm text-gray-800 mt-0.5">{value}</p>
    </div>
  );
}

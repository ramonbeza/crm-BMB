import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, FileText, Pencil, Search, Trash2, X } from "lucide-react";
import { api } from "@/lib/api";
import type { PaginatedClients, PaginatedReceipts, PaymentMethod, PaymentReceipt } from "@/types";
import { formatDate } from "@/lib/utils";

const METHODS: { value: PaymentMethod; label: string }[] = [
  { value: "pix", label: "PIX" },
  { value: "especie", label: "Espécie" },
  { value: "cheque", label: "Cheque" },
  { value: "boleto", label: "Boleto" },
  { value: "transferencia", label: "Transferência bancária" },
  { value: "cartao", label: "Cartão" },
  { value: "outro", label: "Outro" },
];

const brl = (v: string | number) =>
  Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

const today = () => new Date().toISOString().slice(0, 10);

interface FormState {
  id?: string;
  client_id: string;
  payer_name: string;
  payer_document: string;
  payment_date: string;
  payment_method: PaymentMethod;
  amount: string;
  reference: string;
  issue_city: string;
  issue_date: string;
}

const emptyForm = (): FormState => ({
  client_id: "",
  payer_name: "",
  payer_document: "",
  payment_date: today(),
  payment_method: "pix",
  amount: "",
  reference: "",
  issue_city: "Braço do Norte/SC",
  issue_date: today(),
});

const inputCls =
  "w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-300";

export function ReceiptsPage() {
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<FormState>(emptyForm());
  const [clientSearch, setClientSearch] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<PaymentReceipt | null>(null);

  const { data } = useQuery({
    queryKey: ["receipts", search],
    queryFn: async () =>
      (await api.get<PaginatedReceipts>(`/receipts?page_size=100${search ? `&search=${encodeURIComponent(search)}` : ""}`)).data,
  });

  const { data: clients } = useQuery({
    queryKey: ["clients-picker", clientSearch],
    queryFn: async () =>
      (await api.get<PaginatedClients>(`/clients?page_size=10&search=${encodeURIComponent(clientSearch)}`)).data,
    enabled: open,
  });

  const save = useMutation({
    mutationFn: async (f: FormState) => {
      const payload = {
        client_id: f.client_id || null,
        payer_name: f.payer_name.trim(),
        payer_document: f.payer_document.trim() || null,
        payment_date: f.payment_date,
        payment_method: f.payment_method,
        amount: f.amount,
        reference: f.reference.trim(),
        issue_city: f.issue_city.trim() || "Braço do Norte/SC",
        issue_date: f.issue_date || today(),
      };
      if (f.id) return (await api.put(`/receipts/${f.id}`, payload)).data;
      return (await api.post("/receipts", payload)).data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["receipts"] });
      setOpen(false);
      setError(null);
    },
    onError: (err: unknown) => {
      const detail = (err as { response?: { data?: { detail?: unknown } } })?.response?.data?.detail;
      setError(typeof detail === "string" ? detail : "Erro ao salvar. Confira os campos obrigatórios.");
    },
  });

  const remove = useMutation({
    mutationFn: async (id: string) => api.delete(`/receipts/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["receipts"] });
      setToDelete(null);
    },
  });

  const downloadFile = async (r: PaymentReceipt, kind: "pdf" | "docx") => {
    const res = await api.get(`/receipts/${r.id}/${kind}`, { responseType: "blob" });
    const href = URL.createObjectURL(new Blob([res.data]));
    const a = document.createElement("a");
    a.href = href;
    a.download = `${r.formatted_number}.${kind}`;
    a.click();
    URL.revokeObjectURL(href);
  };

  const openNew = () => {
    setForm(emptyForm());
    setClientSearch("");
    setError(null);
    setOpen(true);
  };

  const openEdit = (r: PaymentReceipt) => {
    setForm({
      id: r.id,
      client_id: r.client_id ?? "",
      payer_name: r.payer_name,
      payer_document: r.payer_document ?? "",
      payment_date: r.payment_date,
      payment_method: r.payment_method,
      amount: String(r.amount),
      reference: r.reference,
      issue_city: r.issue_city,
      issue_date: r.issue_date,
    });
    setClientSearch("");
    setError(null);
    setOpen(true);
  };

  const pickClient = (id: string) => {
    const c = clients?.items.find((x) => x.id === id);
    setForm((f) => ({
      ...f,
      client_id: id,
      ...(c ? { payer_name: c.display_name, payer_document: c.document && c.document !== "—" ? c.document : f.payer_document } : {}),
    }));
  };

  const valid =
    form.payer_name.trim().length >= 2 && form.payment_date && Number(form.amount) > 0 && form.reference.trim().length >= 2;

  return (
    <div>
      <div className="flex items-center justify-between mb-5 gap-3 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Recibos de Pagamento</h1>
          <p className="text-sm text-gray-500 mt-0.5">{data ? `${data.total} recibo(s)` : "Carregando..."}</p>
        </div>
        <button onClick={openNew} className="bg-primary-600 hover:bg-primary-700 text-white text-sm font-medium px-4 py-2 rounded-lg">
          Novo Recibo
        </button>
      </div>

      <div className="relative max-w-sm mb-4">
        <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Buscar por pagador, serviço ou nº..."
          className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-lg text-sm"
        />
      </div>

      <div className="bg-white rounded-xl border border-gray-200 overflow-x-auto">
        {!data ? (
          <div className="py-16 text-center text-gray-400 text-sm">Carregando...</div>
        ) : data.items.length === 0 ? (
          <div className="py-16 text-center text-gray-400 text-sm">Nenhum recibo emitido.</div>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                {["Nº", "Pagador", "Data", "Forma", "Valor", "Referência", ""].map((h) => (
                  <th key={h} className="text-left px-4 py-3 font-medium text-gray-500">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {data.items.map((r) => (
                <tr key={r.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3 font-mono text-primary-700 whitespace-nowrap">{r.formatted_number}</td>
                  <td className="px-4 py-3 text-gray-800">{r.payer_name}</td>
                  <td className="px-4 py-3 text-gray-600 whitespace-nowrap">{formatDate(r.payment_date)}</td>
                  <td className="px-4 py-3 text-gray-600">{r.payment_method_label}</td>
                  <td className="px-4 py-3 text-gray-900 font-medium whitespace-nowrap">{brl(r.amount)}</td>
                  <td className="px-4 py-3 text-gray-600 max-w-[260px] truncate" title={r.reference}>{r.reference}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1 justify-end">
                      <button onClick={() => downloadFile(r, "pdf")} title="Baixar PDF" className="p-1.5 rounded text-gray-400 hover:text-primary-600 hover:bg-primary-50">
                        <Download size={15} />
                      </button>
                      <button onClick={() => downloadFile(r, "docx")} title="Baixar Word (.docx)" className="p-1.5 rounded text-gray-400 hover:text-blue-600 hover:bg-blue-50">
                        <FileText size={15} />
                      </button>
                      <button onClick={() => openEdit(r)} title="Editar" className="p-1.5 rounded text-gray-400 hover:text-primary-600 hover:bg-primary-50">
                        <Pencil size={15} />
                      </button>
                      <button onClick={() => setToDelete(r)} title="Excluir" className="p-1.5 rounded text-gray-400 hover:text-red-600 hover:bg-red-50">
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {open && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl w-full max-w-lg p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold">{form.id ? "Editar Recibo" : "Novo Recibo"}</h2>
              <button onClick={() => setOpen(false)} className="text-gray-400 hover:text-gray-700"><X size={20} /></button>
            </div>

            <div className="space-y-4">
              <div className="bg-gray-50 border border-gray-200 rounded-lg px-3 py-2 text-xs text-gray-500">
                <strong className="text-gray-700">Recebedor:</strong> Beza, Miranda &amp; Bonetti Advogados (CNPJ 57.005.634/0001-54),
                representada por seus sócios — preenchido automaticamente no PDF.
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Cliente cadastrado (opcional)</label>
                <input
                  placeholder="Buscar por nome, CPF ou CNPJ..."
                  value={clientSearch}
                  onChange={(e) => setClientSearch(e.target.value)}
                  className={`${inputCls} mb-2`}
                />
                <select value={form.client_id} onChange={(e) => pickClient(e.target.value)} className={`${inputCls} bg-white`}>
                  <option value="">— sem cliente cadastrado —</option>
                  {clients?.items.map((c) => (
                    <option key={c.id} value={c.id}>{c.display_name} ({c.document})</option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label className="block text-sm font-medium text-gray-700 mb-1">Pagador(a)/Cliente *</label>
                  <input value={form.payer_name} onChange={(e) => setForm({ ...form, payer_name: e.target.value })} className={inputCls} />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">CPF/CNPJ</label>
                  <input value={form.payer_document} onChange={(e) => setForm({ ...form, payer_document: e.target.value })} className={inputCls} />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Data do pagamento *</label>
                  <input type="date" value={form.payment_date} onChange={(e) => setForm({ ...form, payment_date: e.target.value })} className={inputCls} />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Forma do pagamento *</label>
                  <select value={form.payment_method} onChange={(e) => setForm({ ...form, payment_method: e.target.value as PaymentMethod })} className={`${inputCls} bg-white`}>
                    {METHODS.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
                  </select>
                </div>
              </div>
              {form.payment_method === "cheque" && (
                <p className="text-xs text-amber-700 bg-amber-50 rounded-lg px-3 py-2">
                  A cláusula de compensação do cheque será incluída no recibo.
                </p>
              )}

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Valor (R$) *</label>
                <input type="number" min="0" step="0.01" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} placeholder="0,00" className={inputCls} />
                {Number(form.amount) > 0 && <p className="text-xs text-gray-400 mt-1">{brl(form.amount)} — o valor por extenso é gerado no PDF.</p>}
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Referência/Serviço *</label>
                <textarea rows={3} value={form.reference} onChange={(e) => setForm({ ...form, reference: e.target.value })} placeholder="Ex: Honorários advocatícios — retificação administrativa da matrícula nº ..." className={inputCls} />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Local</label>
                  <input value={form.issue_city} onChange={(e) => setForm({ ...form, issue_city: e.target.value })} className={inputCls} />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Data do recibo</label>
                  <input type="date" value={form.issue_date} onChange={(e) => setForm({ ...form, issue_date: e.target.value })} className={inputCls} />
                </div>
              </div>

              {error && <p className="text-red-600 text-sm bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</p>}

              <div className="flex gap-3 pt-1">
                <button
                  onClick={() => save.mutate(form)}
                  disabled={save.isPending || !valid}
                  className="bg-primary-600 hover:bg-primary-700 disabled:opacity-50 text-white font-medium px-5 py-2 rounded-lg text-sm"
                >
                  {save.isPending ? "Salvando..." : form.id ? "Salvar" : "Emitir recibo"}
                </button>
                <button onClick={() => setOpen(false)} className="px-5 py-2 border border-gray-300 rounded-lg text-sm hover:bg-gray-50">Cancelar</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {toDelete && (
        <div className="fixed inset-0 bg-black/40 z-[60] flex items-center justify-center p-4">
          <div className="bg-white rounded-xl p-6 max-w-sm shadow-xl">
            <p className="text-base font-semibold text-gray-900 mb-2">Excluir recibo {toDelete.formatted_number}?</p>
            <p className="text-sm text-gray-500 mb-5">Esta ação não pode ser desfeita.</p>
            <div className="flex gap-3 justify-end">
              <button onClick={() => setToDelete(null)} className="px-4 py-2 text-sm text-gray-600 border border-gray-200 rounded-lg hover:bg-gray-50">Cancelar</button>
              <button onClick={() => remove.mutate(toDelete.id)} disabled={remove.isPending} className="px-4 py-2 text-sm bg-red-600 hover:bg-red-700 text-white rounded-lg disabled:opacity-50">
                {remove.isPending ? "Excluindo..." : "Excluir"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

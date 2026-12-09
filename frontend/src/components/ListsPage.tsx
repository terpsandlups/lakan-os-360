import { useState } from 'react';
import {
  Check,
  ClipboardList,
  Download,
  MessageCircle,
  Plus,
  Store,
  Trash2,
  TrendingDown,
} from 'lucide-react';
import {
  calcularMargemProjetada,
  calcularTotaisLista,
  exportarListaCSV,
  formatCurrency,
  formatDateTimeBR,
  formatNumber,
  formatPercent,
  gerarResumoWhatsApp,
  isPesavel,
  STATUS_LISTA_LABELS,
  TIPO_LISTA_LABELS,
} from '../lib/formatters';
import type {
  MotivoRebaixa,
  OpLista,
  OpListaItem,
  Produto,
  StatusLista,
  TipoLista,
} from '../types/erp';
import { MarginBadge } from './MarginBadge';
import { QuantityStepper, QuickAddBar, type QuickAddFeedback } from './QuickAddBar';

interface ListsPageProps {
  demoMode: boolean;
  listas: OpLista[];
  activeLista: OpLista | null;
  itens: OpListaItem[];
  autoAddMode: boolean;
  onToggleAutoAddMode: (next: boolean) => void;
  lastFeedback: QuickAddFeedback | null;
  highlightedCodigo: number | null;
  onQuickAddProduto: (produto: Produto, quantidade: number) => Promise<QuickAddFeedback | null>;
  onOpenScanner: () => void;
  onSelectLista: (listaId: string) => void;
  onCreateLista: (payload: {
    titulo: string;
    tipo: TipoLista;
    loja?: string;
    observacao?: string;
  }) => Promise<void>;
  onUpdateLista: (
    listaId: string,
    updates: Partial<Pick<OpLista, 'titulo' | 'tipo' | 'loja' | 'status' | 'observacao'>>
  ) => Promise<void>;
  onDeleteLista: (listaId: string) => Promise<void>;
  onUpdateItem: (
    itemId: string,
    updates: Partial<
      Pick<
        OpListaItem,
        'quantidade' | 'preco_sugerido_rebaixa' | 'motivo_rebaixa' | 'data_validade' | 'observacao'
      >
    >
  ) => Promise<void>;
  onRemoveItem: (itemId: string) => Promise<void>;
  onToast: (msg: string) => void;
}

const MOTIVOS: MotivoRebaixa[] = ['Validade Próxima', 'Avaria', 'Giro Baixo', 'Outro'];
const STATUS_LIST: StatusLista[] = ['aberta', 'enviada', 'concluida', 'cancelada'];

const STATUS_BADGE: Record<StatusLista, string> = {
  aberta: 'bg-sky-500/15 text-sky-700 dark:text-sky-300',
  enviada: 'bg-amber-500/15 text-amber-800 dark:text-amber-300',
  concluida: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  cancelada: 'bg-rose-500/15 text-rose-700 dark:text-rose-300',
};

export function ListsPage({
  demoMode,
  listas,
  activeLista,
  itens,
  autoAddMode,
  onToggleAutoAddMode,
  lastFeedback,
  highlightedCodigo,
  onQuickAddProduto,
  onOpenScanner,
  onSelectLista,
  onCreateLista,
  onUpdateLista,
  onDeleteLista,
  onUpdateItem,
  onRemoveItem,
  onToast,
}: ListsPageProps) {
  const [showNewForm, setShowNewForm] = useState(false);
  const [titulo, setTitulo] = useState('');
  const [tipo, setTipo] = useState<TipoLista>('rebaixa');
  const [loja, setLoja] = useState('Loja 01 - Matriz');
  const [obs, setObs] = useState('');
  const [filtroTipo, setFiltroTipo] = useState<string>('');
  const [copied, setCopied] = useState(false);

  const listasFiltradas = listas.filter((l) => !filtroTipo || l.tipo === filtroTipo);
  const isRebaixa = activeLista?.tipo === 'rebaixa';
  const totais = calcularTotaisLista(itens);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!titulo.trim()) return;
    await onCreateLista({
      titulo: titulo.trim(),
      tipo,
      loja: loja.trim() || undefined,
      observacao: obs.trim() || undefined,
    });
    setTitulo('');
    setObs('');
    setShowNewForm(false);
  }

  async function handleCopyWhatsApp() {
    if (!activeLista || itens.length === 0) return;
    const texto = gerarResumoWhatsApp(activeLista, itens);
    try {
      await navigator.clipboard.writeText(texto);
      setCopied(true);
      onToast('Resumo copiado');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      onToast('Não foi possível copiar para a área de transferência.');
    }
  }

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-xl font-bold tracking-tight text-slate-900 dark:text-white">
            Listas e Rebaixas
          </h1>
        </div>

        <button
          type="button"
          onClick={() => setShowNewForm((v) => !v)}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 text-xs font-semibold text-white transition hover:bg-emerald-500"
        >
          <Plus className="h-4 w-4" />
          Nova Lista
        </button>
      </div>

      {/* New List Form */}
      {showNewForm && (
        <form
          onSubmit={handleCreate}
          className="rounded-xl border border-emerald-500/30 bg-white p-4 shadow-sm dark:bg-surface-900"
        >
          <h2 className="mb-3 font-display text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
            Nova lista
          </h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                Título
              </label>
              <input
                type="text"
                required
                value={titulo}
                onChange={(e) => setTitulo(e.target.value)}
                placeholder="Nome da lista"
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-surface-950 dark:text-white"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                Tipo
              </label>
              <select
                value={tipo}
                onChange={(e) => setTipo(e.target.value as TipoLista)}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-surface-950 dark:text-white"
              >
                <option value="rebaixa">Pedido de Rebaixa</option>
                <option value="contagem">Contagem de Estoque</option>
                <option value="orcamento">Orçamento</option>
                <option value="auditoria">Auditoria</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                Loja
              </label>
              <input
                type="text"
                value={loja}
                onChange={(e) => setLoja(e.target.value)}
                placeholder="Loja 01"
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-surface-950 dark:text-white"
              />
            </div>

            <div className="sm:col-span-4">
              <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                Observação
              </label>
              <input
                type="text"
                value={obs}
                onChange={(e) => setObs(e.target.value)}
                placeholder="Observações (opcional)"
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-surface-950 dark:text-white"
              />
            </div>
          </div>

          <div className="mt-3 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowNewForm(false)}
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 dark:border-slate-700 dark:text-slate-300"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="rounded-lg bg-emerald-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500"
            >
              Salvar
            </button>
          </div>
        </form>
      )}

      {/* Split Layout: Saved Lists (left) + Active List Workspace (right) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Saved Lists Column */}
        <div className="min-w-0 space-y-2.5 lg:col-span-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Listas Salvas ({listasFiltradas.length})
            </span>
            <select
              value={filtroTipo}
              onChange={(e) => setFiltroTipo(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 outline-none dark:border-slate-800 dark:bg-surface-900 dark:text-slate-300"
            >
              <option value="">Todos tipos</option>
              <option value="rebaixa">Rebaixa</option>
              <option value="contagem">Contagem</option>
              <option value="orcamento">Orçamento</option>
              <option value="auditoria">Auditoria</option>
            </select>
          </div>

          <div className="space-y-2">
            {listasFiltradas.map((lista) => {
              const selected = activeLista?.id === lista.id;
              return (
                <div
                  key={lista.id}
                  onClick={() => onSelectLista(lista.id)}
                  className={`cursor-pointer rounded-xl border p-3.5 transition ${
                    selected
                      ? 'border-emerald-500 bg-emerald-500/[0.06] shadow-sm dark:border-emerald-500/70'
                      : 'border-slate-200/80 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-surface-900 dark:hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex items-center gap-1 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700 dark:bg-surface-800 dark:text-slate-300">
                          {lista.tipo === 'rebaixa' ? (
                            <TrendingDown className="h-3 w-3 text-emerald-500" />
                          ) : (
                            <ClipboardList className="h-3 w-3 text-sky-500" />
                          )}
                          {TIPO_LISTA_LABELS[lista.tipo]}
                        </span>
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${STATUS_BADGE[lista.status]}`}
                        >
                          {STATUS_LISTA_LABELS[lista.status]}
                        </span>
                      </div>
                      <h3 className="mt-1.5 truncate text-sm font-bold text-slate-900 dark:text-white">
                        {lista.titulo}
                      </h3>
                      <div className="mt-1 flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                        {lista.loja && (
                          <span className="inline-flex items-center gap-1">
                            <Store className="h-3 w-3" />
                            {lista.loja}
                          </span>
                        )}
                        <span>• {formatDateTimeBR(lista.atualizado_em)}</span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (window.confirm(`Excluir a lista "${lista.titulo}"?`)) {
                          void onDeleteLista(lista.id);
                        }
                      }}
                      className="rounded-lg p-1 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/15 dark:hover:text-rose-400"
                      title="Excluir lista"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Active List Detail Workspace */}
        <div className="min-w-0 lg:col-span-8">
          {!activeLista ? (
            <div className="lakan-card space-y-4 p-4 sm:p-5">
              <QuickAddBar
                demoMode={demoMode}
                autoMode={autoAddMode}
                onToggleAutoMode={onToggleAutoAddMode}
                onAddProduto={onQuickAddProduto}
                onOpenScanner={onOpenScanner}
                lastFeedback={lastFeedback}
              />
              <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 py-10 text-center dark:border-white/[0.08]">
                <ClipboardList className="h-7 w-7 text-slate-300 dark:text-slate-600" />
                <p className="mt-2 text-sm font-medium text-slate-600 dark:text-slate-300">
                  Selecione uma lista ou bipe um produto acima para iniciar uma nova contagem
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-4 rounded-xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-surface-900">
              {/* Active List Controls */}
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4 dark:border-slate-800">
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">
                    {activeLista.titulo}
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    {activeLista.loja || 'Sem loja definida'} •{' '}
                    {activeLista.observacao || 'Sem observações'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={activeLista.status}
                    onChange={(e) =>
                      void onUpdateLista(activeLista.id, {
                        status: e.target.value as StatusLista,
                      })
                    }
                    className="h-9 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold text-slate-700 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-surface-950 dark:text-slate-200"
                  >
                    {STATUS_LIST.map((st) => (
                      <option key={st} value={st}>
                        Status: {STATUS_LISTA_LABELS[st]}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    disabled={itens.length === 0}
                    onClick={handleCopyWhatsApp}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-xs font-semibold text-white transition hover:bg-emerald-500 disabled:opacity-45"
                  >
                    {copied ? (
                      <Check className="h-3.5 w-3.5" />
                    ) : (
                      <MessageCircle className="h-3.5 w-3.5" />
                    )}
                    {copied ? 'Copiado' : 'WhatsApp'}
                  </button>

                  <button
                    type="button"
                    disabled={itens.length === 0}
                    onClick={() => {
                      exportarListaCSV(activeLista, itens);
                      onToast('CSV exportado');
                    }}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-45 dark:border-slate-700 dark:bg-surface-850 dark:text-slate-200"
                  >
                    <Download className="h-3.5 w-3.5" />
                    CSV
                  </button>
                </div>
              </div>

              {/* Quick Add / Barcode Collector Bar (+1 Auto Mode) */}
              <QuickAddBar
                demoMode={demoMode}
                autoMode={autoAddMode}
                onToggleAutoMode={onToggleAutoAddMode}
                onAddProduto={onQuickAddProduto}
                onOpenScanner={onOpenScanner}
                lastFeedback={lastFeedback}
              />

              {/* KPI Strip */}
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <div className="rounded-lg border border-slate-200/70 bg-slate-50 p-3 dark:border-slate-800 dark:bg-surface-950">
                  <span className="text-[10px] font-semibold uppercase text-slate-400">
                    Itens / Volume
                  </span>
                  <p className="mt-1 font-mono text-sm font-bold text-slate-900 dark:text-white">
                    {totais.totalItens} SKUs ({formatNumber(totais.totalUnidades)})
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200/70 bg-slate-50 p-3 dark:border-slate-800 dark:bg-surface-950">
                  <span className="text-[10px] font-semibold uppercase text-slate-400">
                    Total Preço Atual
                  </span>
                  <p className="mt-1 font-mono text-sm font-bold text-slate-900 dark:text-white">
                    {formatCurrency(totais.valorAtualTotal)}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200/70 bg-slate-50 p-3 dark:border-slate-800 dark:bg-surface-950">
                  <span className="text-[10px] font-semibold uppercase text-slate-400">
                    {isRebaixa ? 'Total c/ Rebaixa' : 'Custo Estimado'}
                  </span>
                  <p className="mt-1 font-mono text-sm font-bold text-emerald-600 dark:text-emerald-400">
                    {formatCurrency(isRebaixa ? totais.valorRebaixaTotal : totais.custoTotal)}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200/70 bg-slate-50 p-3 dark:border-slate-800 dark:bg-surface-950">
                  <span className="text-[10px] font-semibold uppercase text-slate-400">
                    {isRebaixa ? 'Impacto / Margem Proj.' : 'Margem Média'}
                  </span>
                  <p className="mt-1 font-mono text-sm font-bold text-rose-600 dark:text-rose-400">
                    {isRebaixa
                      ? `-${formatCurrency(Math.abs(totais.impactoTotal))} (${formatPercent(totais.margemMediaProjetada)})`
                      : formatPercent(totais.margemMediaAtual)}
                  </p>
                </div>
              </div>

              {/* Items Table */}
              {itens.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
                  Nenhum item adicionado a esta lista.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:border-slate-800">
                        <th className="py-2 pr-2">Produto</th>
                        <th className="px-2 py-2 text-right">Qtd</th>
                        <th className="px-2 py-2 text-right">Pr. Atual</th>
                        {isRebaixa && <th className="px-2 py-2 text-right">Pr. Rebaixa</th>}
                        {isRebaixa && <th className="px-2 py-2 text-right">Margem Proj.</th>}
                        {isRebaixa && <th className="px-2 py-2">Validade / Motivo</th>}
                        <th className="px-2 py-2 text-right">{isRebaixa ? 'Impacto' : 'Total'}</th>
                        <th className="py-2 pl-2 text-center" />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                      {itens.map((item) => {
                        const prAtual = item.preco_atual ?? item.produto?.pr_venda ?? 0;
                        const prReb = item.preco_sugerido_rebaixa ?? prAtual;
                        const custo = item.produto?.custo_empresa ?? null;
                        const margemProj = calcularMargemProjetada(prReb, custo);
                        const impacto = (prAtual - prReb) * item.quantidade;

                        const isHighlighted = highlightedCodigo === item.produto_codigo;
                        return (
                          <tr
                            key={item.id}
                            className={`align-middle transition-colors duration-300 ${
                              isHighlighted
                                ? 'bg-emerald-500/12 dark:bg-emerald-500/15'
                                : ''
                            }`}
                          >
                            <td className="max-w-[230px] py-2.5 pr-2">
                              <div className="truncate font-semibold text-slate-900 dark:text-white">
                                {item.produto?.descricao || `SKU ${item.produto_codigo}`}
                              </div>
                              <div className="font-mono text-[10px] text-slate-400">
                                #{item.produto_codigo}{' '}
                                {item.produto?.ean ? `• ${item.produto.ean} ` : ''}
                                {custo !== null ? `• Custo ${formatCurrency(custo)}` : ''}
                              </div>
                            </td>

                            <td className="px-2 py-2.5 text-right">
                              <div className="inline-flex items-center gap-1.5">
                                <QuantityStepper
                                  value={item.quantidade}
                                  unidade={item.produto?.unidade}
                                  onChange={(nextQty) =>
                                    void onUpdateItem(item.id, { quantidade: nextQty })
                                  }
                                />
                                <span className="font-mono text-[10px] font-medium text-slate-400">
                                  {isPesavel(item.produto?.unidade) ? 'KG' : 'UN'}
                                </span>
                              </div>
                            </td>

                            <td className="whitespace-nowrap px-2 py-2.5 text-right font-mono text-slate-500 dark:text-slate-400">
                              {formatCurrency(prAtual)}
                            </td>

                            {isRebaixa && (
                              <td className="px-2 py-2.5 text-right">
                                <input
                                  type="number"
                                  step="0.01"
                                  min="0.01"
                                  defaultValue={item.preco_sugerido_rebaixa ?? prAtual}
                                  onBlur={(e) => {
                                    const v = Number(e.target.value);
                                    if (v > 0 && v !== item.preco_sugerido_rebaixa) {
                                      void onUpdateItem(item.id, { preco_sugerido_rebaixa: v });
                                    }
                                  }}
                                  className="w-20 rounded border border-slate-200 bg-slate-50 px-1.5 py-1 text-right font-mono text-xs font-bold text-emerald-700 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-surface-950 dark:text-emerald-400"
                                />
                              </td>
                            )}

                            {isRebaixa && (
                              <td className="whitespace-nowrap px-2 py-2.5 text-right">
                                <MarginBadge margem={margemProj} />
                              </td>
                            )}

                            {isRebaixa && (
                              <td className="px-2 py-2.5">
                                <div className="flex flex-col gap-1">
                                  <input
                                    type="date"
                                    value={item.data_validade ?? ''}
                                    onChange={(e) =>
                                      void onUpdateItem(item.id, {
                                        data_validade: e.target.value || null,
                                      })
                                    }
                                    className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] outline-none dark:border-slate-700 dark:bg-surface-950"
                                  />
                                  <select
                                    value={item.motivo_rebaixa ?? 'Validade Próxima'}
                                    onChange={(e) =>
                                      void onUpdateItem(item.id, {
                                        motivo_rebaixa: e.target.value as MotivoRebaixa,
                                      })
                                    }
                                    className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] outline-none dark:border-slate-700 dark:bg-surface-950"
                                  >
                                    {MOTIVOS.map((m) => (
                                      <option key={m} value={m}>
                                        {m}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                              </td>
                            )}

                            <td className="whitespace-nowrap px-2 py-2.5 text-right font-mono font-bold">
                              {isRebaixa ? (
                                <span className="text-rose-600 dark:text-rose-400">
                                  -{formatCurrency(Math.abs(impacto))}
                                </span>
                              ) : (
                                <span className="text-slate-900 dark:text-white">
                                  {formatCurrency(prAtual * item.quantidade)}
                                </span>
                              )}
                            </td>

                            <td className="py-2.5 pl-2 text-center">
                              <button
                                type="button"
                                onClick={() => void onRemoveItem(item.id)}
                                className="rounded p-1 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/15 dark:hover:text-rose-400"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

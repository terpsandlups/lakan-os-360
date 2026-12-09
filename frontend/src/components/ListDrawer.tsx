import { useState } from 'react';
import {
  AlertTriangle,
  Check,
  Download,
  ExternalLink,
  MessageCircle,
  Plus,
  ShoppingBasket,
  Trash2,
  X,
} from 'lucide-react';
import {
  calcularMargemProjetada,
  calcularTotaisLista,
  exportarListaCSV,
  formatCurrency,
  formatNumber,
  formatPercent,
  gerarResumoWhatsApp,
  isPesavel,
  TIPO_LISTA_LABELS,
} from '../lib/formatters';
import type { MotivoRebaixa, OpLista, OpListaItem, Produto, TipoLista } from '../types/erp';
import { QuantityStepper, QuickAddBar, type QuickAddFeedback } from './QuickAddBar';

interface ListDrawerProps {
  open: boolean;
  onClose: () => void;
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
  onCreateLista: (payload: { titulo: string; tipo: TipoLista; loja?: string }) => Promise<void>;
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
  onOpenFullPage: () => void;
  onToast: (message: string) => void;
}

const MOTIVOS: MotivoRebaixa[] = ['Validade Próxima', 'Avaria', 'Giro Baixo', 'Outro'];

export function ListDrawer({
  open,
  onClose,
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
  onUpdateItem,
  onRemoveItem,
  onOpenFullPage,
  onToast,
}: ListDrawerProps) {
  const [creating, setCreating] = useState(false);
  const [novoTitulo, setNovoTitulo] = useState('');
  const [novoTipo, setNovoTipo] = useState<TipoLista>('rebaixa');
  const [novaLoja, setNovaLoja] = useState('Loja 01 - Matriz');
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const isRebaixa = activeLista?.tipo === 'rebaixa';
  const totais = calcularTotaisLista(itens);

  async function handleCreateSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!novoTitulo.trim()) return;
    await onCreateLista({
      titulo: novoTitulo.trim(),
      tipo: novoTipo,
      loja: novaLoja.trim() || undefined,
    });
    setNovoTitulo('');
    setCreating(false);
  }

  async function handleCopyWhatsApp() {
    if (!activeLista || itens.length === 0) return;
    const texto = gerarResumoWhatsApp(activeLista, itens);
    try {
      await navigator.clipboard.writeText(texto);
      setCopied(true);
      onToast('Resumo copiado para área de transferência');
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      onToast('Não foi possível acessar a área de transferência.');
    }
  }

  function handleExportCSV() {
    if (!activeLista || itens.length === 0) return;
    exportarListaCSV(activeLista, itens);
    onToast('Arquivo CSV exportado');
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/60 backdrop-blur-[2px]" onClick={onClose}>
      <aside
        className="flex h-full w-full max-w-lg flex-col border-l border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-surface-900"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3.5 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
              <ShoppingBasket className="h-4 w-4" />
            </div>
            <div>
              <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                Lista Ativa
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenFullPage();
              }}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-surface-800 dark:hover:text-white"
              title="Abrir página dedicada de listas"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Expandir
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-surface-800 dark:hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Selector / Quick New List */}
        <div className="border-b border-slate-200 bg-slate-50/80 px-4 py-3 dark:border-slate-800 dark:bg-surface-950/60">
          <div className="flex items-center gap-2">
            <select
              value={activeLista?.id ?? ''}
              onChange={(e) => onSelectLista(e.target.value)}
              className="h-9 flex-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-800 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-surface-900 dark:text-slate-100"
            >
              {listas.length === 0 && <option value="">Nenhuma lista criada</option>}
              {listas.map((l) => (
                <option key={l.id} value={l.id}>
                  [{TIPO_LISTA_LABELS[l.tipo]}] {l.titulo}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setCreating((v) => !v)}
              className="inline-flex h-9 items-center gap-1 rounded-lg bg-emerald-600 px-3 text-xs font-semibold text-white transition hover:bg-emerald-500"
            >
              <Plus className="h-3.5 w-3.5" />
              Nova
            </button>
          </div>

          {creating && (
            <form
              onSubmit={handleCreateSubmit}
              className="mt-3 space-y-2 rounded-xl border border-emerald-500/30 bg-white p-3 dark:bg-surface-900"
            >
              <input
                type="text"
                required
                value={novoTitulo}
                onChange={(e) => setNovoTitulo(e.target.value)}
                placeholder="Nome da lista"
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-surface-950 dark:text-white"
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={novoTipo}
                  onChange={(e) => setNovoTipo(e.target.value as TipoLista)}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-xs font-medium text-slate-800 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-surface-950 dark:text-white"
                >
                  <option value="rebaixa">Pedido de Rebaixa</option>
                  <option value="contagem">Contagem de Estoque</option>
                  <option value="orcamento">Orçamento</option>
                  <option value="auditoria">Auditoria</option>
                </select>
                <input
                  type="text"
                  value={novaLoja}
                  onChange={(e) => setNovaLoja(e.target.value)}
                  placeholder="Loja / Unidade"
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-surface-950 dark:text-white"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setCreating(false)}
                  className="rounded-lg px-2.5 py-1 text-xs text-slate-500 hover:text-slate-800 dark:hover:text-white"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-emerald-600 px-3 py-1 text-xs font-semibold text-white hover:bg-emerald-500"
                >
                  Criar Lista
                </button>
              </div>
            </form>
          )}

          <div className="mt-3">
            <QuickAddBar
              demoMode={demoMode}
              autoMode={autoAddMode}
              onToggleAutoMode={onToggleAutoAddMode}
              onAddProduto={onQuickAddProduto}
              onOpenScanner={onOpenScanner}
              lastFeedback={lastFeedback}
              compact
            />
          </div>
        </div>

        {/* Items list */}
        <div className="flex-1 space-y-2.5 overflow-y-auto p-4">
          {itens.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center py-12 text-center">
              <ShoppingBasket className="h-10 w-10 text-slate-300 dark:text-slate-700" />
              <p className="mt-3 text-sm font-semibold text-slate-700 dark:text-slate-300">
                Nenhum item na lista
              </p>
              <p className="mt-1 max-w-xs text-xs text-slate-500 dark:text-slate-400">
                Adicione produtos pelo catálogo ou pelo leitor de código de barras.
              </p>
            </div>
          ) : (
            itens.map((item) => {
              const prAtual = item.preco_atual ?? item.produto?.pr_venda ?? 0;
              const prReb = item.preco_sugerido_rebaixa ?? prAtual;
              const custo = item.produto?.custo_empresa ?? null;
              const margemProj = calcularMargemProjetada(prReb, custo);
              const impacto = (prAtual - prReb) * item.quantidade;
              const abaixoCusto = isRebaixa && custo !== null && prReb < custo;

              const isHighlighted = highlightedCodigo === item.produto_codigo;
              return (
                <div
                  key={item.id}
                  className={`rounded-xl border p-3 transition-colors duration-300 ${
                    isHighlighted
                      ? 'border-emerald-500/60 bg-emerald-500/10 dark:bg-emerald-500/15'
                      : 'border-slate-200/90 bg-white dark:border-slate-800 dark:bg-surface-950/60'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span className="font-mono text-[10px] font-semibold text-slate-400">
                        #{item.produto_codigo} {item.produto?.ean ? `• ${item.produto.ean}` : ''}
                      </span>
                      <p className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                        {item.produto?.descricao || `SKU ${item.produto_codigo}`}
                      </p>
                      <p className="mt-0.5 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        Atual: {formatCurrency(prAtual)}
                        {custo !== null ? ` • Custo: ${formatCurrency(custo)}` : ''}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => onRemoveItem(item.id)}
                      className="rounded-md p-1 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/15 dark:hover:text-rose-400"
                      title="Remover item"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>

                  {/* Inline editors */}
                  <div className="mt-2.5 grid grid-cols-2 gap-2">
                    <div>
                      <label className="mb-1 block text-[10px] font-semibold uppercase text-slate-400">
                        Quantidade ({isPesavel(item.produto?.unidade) ? 'KG' : 'UN'})
                      </label>
                      <QuantityStepper
                        value={item.quantidade}
                        unidade={item.produto?.unidade}
                        onChange={(nextQty) => void onUpdateItem(item.id, { quantidade: nextQty })}
                      />
                    </div>

                    {isRebaixa ? (
                      <div>
                        <label className="mb-0.5 block text-[10px] font-semibold uppercase text-slate-400">
                          Preço Rebaixa (R$)
                        </label>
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
                          className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 font-mono text-xs font-semibold text-emerald-700 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-surface-900 dark:text-emerald-400"
                        />
                      </div>
                    ) : (
                      <div className="flex flex-col justify-end text-right">
                        <span className="text-[10px] uppercase text-slate-400">Subtotal</span>
                        <span className="font-mono text-xs font-bold text-slate-900 dark:text-white">
                          {formatCurrency(prAtual * item.quantidade)}
                        </span>
                      </div>
                    )}

                    {isRebaixa && (
                      <>
                        <div>
                          <label className="mb-0.5 block text-[10px] font-semibold uppercase text-slate-400">
                            Validade
                          </label>
                          <input
                            type="date"
                            value={item.data_validade ?? ''}
                            onChange={(e) =>
                              void onUpdateItem(item.id, {
                                data_validade: e.target.value || null,
                              })
                            }
                            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 font-mono text-[11px] text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-surface-900 dark:text-white"
                          />
                        </div>

                        <div>
                          <label className="mb-0.5 block text-[10px] font-semibold uppercase text-slate-400">
                            Motivo
                          </label>
                          <select
                            value={item.motivo_rebaixa ?? 'Validade Próxima'}
                            onChange={(e) =>
                              void onUpdateItem(item.id, {
                                motivo_rebaixa: e.target.value as MotivoRebaixa,
                              })
                            }
                            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-surface-900 dark:text-white"
                          >
                            {MOTIVOS.map((m) => (
                              <option key={m} value={m}>
                                {m}
                              </option>
                            ))}
                          </select>
                        </div>
                      </>
                    )}
                  </div>

                  {/* Real-time item financial strip */}
                  {isRebaixa && (
                    <div className="mt-2 flex items-center justify-between rounded-lg bg-slate-50 px-2.5 py-1.5 text-[11px] dark:bg-surface-900">
                      <span className="text-slate-500 dark:text-slate-400">
                        Margem Proj.:{' '}
                        <strong
                          className={`font-mono ${
                            margemProj !== null && margemProj < 0
                              ? 'text-rose-600 dark:text-rose-400'
                              : margemProj !== null && margemProj < 15
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-emerald-600 dark:text-emerald-400'
                          }`}
                        >
                          {formatPercent(margemProj)}
                        </strong>
                      </span>
                      <span className="flex items-center gap-1 font-mono font-semibold text-slate-700 dark:text-slate-200">
                        {abaixoCusto && (
                          <AlertTriangle
                            className="h-3.5 w-3.5 text-rose-500"
                            aria-label="Abaixo do custo"
                          />
                        )}
                        Impacto: -{formatCurrency(Math.abs(impacto))}
                      </span>
                    </div>
                  )}
                </div>
              );
            })
          )}

          <div className="mt-3">
            <QuickAddBar
              demoMode={demoMode}
              autoMode={autoAddMode}
              onToggleAutoMode={onToggleAutoAddMode}
              onAddProduto={onQuickAddProduto}
              onOpenScanner={onOpenScanner}
              lastFeedback={lastFeedback}
              compact
            />
          </div>
        </div>

        {/* Consolidated Footer + Exports */}
        <div className="border-t border-slate-200 bg-slate-50/90 p-4 dark:border-slate-800 dark:bg-surface-950/90">
          <div className="mb-3 grid grid-cols-2 gap-2 text-xs">
            <div className="rounded-lg border border-slate-200/80 bg-white p-2.5 dark:border-slate-800 dark:bg-surface-900">
              <span className="text-[10px] font-semibold uppercase text-slate-400">
                SKUs / Unidades
              </span>
              <p className="mt-0.5 font-mono font-bold text-slate-900 dark:text-white">
                {totais.totalItens} SKUs • {formatNumber(totais.totalUnidades)} un
              </p>
            </div>
            <div className="rounded-lg border border-slate-200/80 bg-white p-2.5 dark:border-slate-800 dark:bg-surface-900">
              <span className="text-[10px] font-semibold uppercase text-slate-400">
                {isRebaixa ? 'Impacto Financeiro' : 'Total a Preço Atual'}
              </span>
              <p
                className={`mt-0.5 font-mono font-bold ${
                  isRebaixa ? 'text-rose-600 dark:text-rose-400' : 'text-slate-900 dark:text-white'
                }`}
              >
                {isRebaixa
                  ? `-${formatCurrency(Math.abs(totais.impactoTotal))}`
                  : formatCurrency(totais.valorAtualTotal)}
              </p>
            </div>
            {isRebaixa && (
              <>
                <div className="rounded-lg border border-slate-200/80 bg-white p-2.5 dark:border-slate-800 dark:bg-surface-900">
                  <span className="text-[10px] font-semibold uppercase text-slate-400">
                    Venda Atual → Rebaixa
                  </span>
                  <p className="mt-0.5 font-mono text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                    {formatCurrency(totais.valorAtualTotal)} →{' '}
                    <span className="text-emerald-600 dark:text-emerald-400">
                      {formatCurrency(totais.valorRebaixaTotal)}
                    </span>
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200/80 bg-white p-2.5 dark:border-slate-800 dark:bg-surface-900">
                  <span className="text-[10px] font-semibold uppercase text-slate-400">
                    Margem Média Projetada
                  </span>
                  <p className="mt-0.5 font-mono font-bold text-emerald-600 dark:text-emerald-400">
                    {formatPercent(totais.margemMediaProjetada)}
                  </p>
                </div>
              </>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={!activeLista || itens.length === 0}
              onClick={handleCopyWhatsApp}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-45"
            >
              {copied ? <Check className="h-4 w-4" /> : <MessageCircle className="h-4 w-4" />}
              {copied ? 'Copiado' : 'Copiar resumo'}
            </button>

            <button
              type="button"
              disabled={!activeLista || itens.length === 0}
              onClick={handleExportCSV}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45 dark:border-slate-700 dark:bg-surface-850 dark:text-slate-200 dark:hover:bg-surface-800"
            >
              <Download className="h-4 w-4" />
              Exportar CSV
            </button>
          </div>
        </div>
      </aside>
    </div>
  );
}

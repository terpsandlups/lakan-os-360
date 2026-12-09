import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Barcode,
  Building2,
  Calendar,
  Package,
  Plus,
  Scale,
  Tag,
  TrendingDown,
  X,
} from 'lucide-react';
import {
  calcularMargemProjetada,
  formatCurrency,
  formatPesoEmbalagem,
  formatPercent,
  isPesavel,
  TIPO_LISTA_LABELS,
} from '../lib/formatters';
import type { MotivoRebaixa, OpLista, Produto } from '../types/erp';
import { LastPurchaseBadge, MarginBadge } from './MarginBadge';

interface ProductDetailModalProps {
  produto: Produto | null;
  activeLista: OpLista | null;
  onClose: () => void;
  onAddToLista: (params: {
    produto: Produto;
    quantidade: number;
    preco_sugerido_rebaixa?: number | null;
    motivo_rebaixa?: MotivoRebaixa | null;
    data_validade?: string | null;
    observacao?: string | null;
  }) => Promise<void>;
}

const MOTIVOS: MotivoRebaixa[] = ['Validade Próxima', 'Avaria', 'Giro Baixo', 'Outro'];

export function ProductDetailModal({
  produto,
  activeLista,
  onClose,
  onAddToLista,
}: ProductDetailModalProps) {
  const [quantidade, setQuantidade] = useState('1');
  const [precoRebaixa, setPrecoRebaixa] = useState('');
  const [motivo, setMotivo] = useState<MotivoRebaixa>('Validade Próxima');
  const [dataValidade, setDataValidade] = useState('');
  const [observacao, setObservacao] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const isRebaixa = activeLista?.tipo === 'rebaixa';

  useEffect(() => {
    if (!produto) return;
    setQuantidade('1');
    const sugestaoInicial = produto.pr_min ?? (produto.pr_venda ? produto.pr_venda * 0.85 : null);
    setPrecoRebaixa(sugestaoInicial ? sugestaoInicial.toFixed(2) : '');
    setMotivo('Validade Próxima');
    setDataValidade('');
    setObservacao('');
  }, [produto]);

  if (!produto) return null;

  const qtdNum = Math.max(0.001, Number(quantidade.replace(',', '.')) || 1);
  const rebNum = precoRebaixa ? Number(precoRebaixa.replace(',', '.')) : null;
  const margemProj = isRebaixa ? calcularMargemProjetada(rebNum, produto.custo_empresa) : null;
  const impactoTotal =
    isRebaixa && rebNum !== null && produto.pr_venda !== null
      ? (produto.pr_venda - rebNum) * qtdNum
      : null;
  const abaixoDoCusto =
    isRebaixa &&
    rebNum !== null &&
    produto.custo_empresa !== null &&
    rebNum < produto.custo_empresa;

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!produto) return;
    setSubmitting(true);
    try {
      await onAddToLista({
        produto,
        quantidade: qtdNum,
        preco_sugerido_rebaixa: isRebaixa ? rebNum : null,
        motivo_rebaixa: isRebaixa ? motivo : null,
        data_validade: isRebaixa && dataValidade ? dataValidade : null,
        observacao: observacao.trim() || null,
      });
      onClose();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/70 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-t-2xl border border-slate-200 bg-white shadow-2xl sm:rounded-2xl dark:border-slate-800 dark:bg-surface-900"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-slate-200 bg-white/95 px-5 py-4 backdrop-blur-md dark:border-slate-800 dark:bg-surface-900/95">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs font-bold text-slate-800 dark:bg-surface-800 dark:text-slate-100">
                #{produto.codigo}
              </span>
              {produto.ean && (
                <span className="inline-flex items-center gap-1 font-mono text-xs text-slate-500 dark:text-slate-400">
                  <Barcode className="h-3.5 w-3.5" />
                  {produto.ean}
                </span>
              )}
              {produto.status_classif && (
                <span className="rounded-md border border-slate-200 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-600 dark:border-slate-700 dark:text-slate-300">
                  {produto.status_classif}
                </span>
              )}
            </div>
            <h2 className="mt-1.5 text-base font-bold leading-snug text-slate-900 sm:text-lg dark:text-white">
              {produto.descricao}
            </h2>
            {produto.descr_pdv && (
              <p className="mt-0.5 font-mono text-[11px] text-slate-400">
                PDV: {produto.descr_pdv}
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-surface-800 dark:hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-5 p-5">
          {/* Pricing Grid */}
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
            <div className="rounded-xl border border-slate-200/80 bg-slate-50 p-3 dark:border-slate-800 dark:bg-surface-950">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Pr. Venda
              </span>
              <p className="mt-1 font-mono text-base font-bold text-slate-900 tabular-nums dark:text-white">
                {formatCurrency(produto.pr_venda)}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200/80 bg-slate-50 p-3 dark:border-slate-800 dark:bg-surface-950">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Custo Emp.
              </span>
              <p className="mt-1 font-mono text-base font-semibold text-slate-700 tabular-nums dark:text-slate-200">
                {formatCurrency(produto.custo_empresa)}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200/80 bg-slate-50 p-3 dark:border-slate-800 dark:bg-surface-950">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Margem
              </span>
              <div className="mt-1.5">
                <MarginBadge margem={produto.margem} />
              </div>
            </div>

            <div className="rounded-xl border border-slate-200/80 bg-slate-50 p-3 dark:border-slate-800 dark:bg-surface-950">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Pr. Sugerido
              </span>
              <p className="mt-1 font-mono text-sm font-semibold text-slate-700 tabular-nums dark:text-slate-300">
                {formatCurrency(produto.pr_sug)}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200/80 bg-slate-50 p-3 dark:border-slate-800 dark:bg-surface-950">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Pr. Mínimo
              </span>
              <p className="mt-1 font-mono text-sm font-semibold text-amber-700 tabular-nums dark:text-amber-400">
                {formatCurrency(produto.pr_min)}
              </p>
            </div>
          </div>

          {/* Metadata Attributes */}
          <div className="grid grid-cols-1 gap-2 rounded-xl border border-slate-200/70 p-3.5 text-xs sm:grid-cols-2 dark:border-slate-800">
            <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
              <Tag className="h-3.5 w-3.5 shrink-0 text-slate-400" />
              <span className="text-slate-400">Marca:</span>
              <span className="font-semibold">{produto.marca || '—'}</span>
            </div>
            <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
              <Package className="h-3.5 w-3.5 shrink-0 text-slate-400" />
              <span className="text-slate-400">Hierarquia:</span>
              <span className="truncate font-medium">
                {[produto.dpto, produto.grupo, produto.subgrupo].filter(Boolean).join(' › ') || '—'}
              </span>
            </div>
            <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
              <Scale className="h-3.5 w-3.5 shrink-0 text-slate-400" />
              <span className="text-slate-400">Unidade:</span>
              <span className="font-mono font-medium">
                {isPesavel(produto.unidade) ? 'KG (Pesável)' : 'UN (Unitário)'}
                {!isPesavel(produto.unidade) && formatPesoEmbalagem(produto.peso_liq)
                  ? ` • Emb. ${formatPesoEmbalagem(produto.peso_liq)}`
                  : ''}
              </span>
            </div>
            <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
              <Calendar className="h-3.5 w-3.5 shrink-0 text-slate-400" />
              <span className="text-slate-400">Últ. Compra:</span>
              <LastPurchaseBadge ultComp={produto.ult_comp} />
            </div>
            <div className="flex items-center gap-2 text-slate-600 sm:col-span-2 dark:text-slate-300">
              <Building2 className="h-3.5 w-3.5 shrink-0 text-slate-400" />
              <span className="text-slate-400">Fornecedor:</span>
              <span className="truncate font-medium">{produto.fornec || '—'}</span>
            </div>
          </div>

          {/* Add to Active List / Rebaixa Form */}
          <form
            onSubmit={handleAdd}
            className="rounded-xl border border-emerald-500/30 bg-emerald-500/[0.04] p-4 dark:bg-emerald-500/[0.06]"
          >
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {isRebaixa ? (
                  <TrendingDown className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <Plus className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                )}
                <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300">
                  {activeLista
                    ? `Adicionar em: ${activeLista.titulo}`
                    : 'Adicionar à nova lista operacional'}
                </h3>
              </div>
              {activeLista && (
                <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                  {TIPO_LISTA_LABELS[activeLista.tipo]}
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  Quantidade ({isPesavel(produto.unidade) ? 'KG' : 'UN'})
                </label>
                <input
                  type="number"
                  step={isPesavel(produto.unidade) ? '0.001' : '1'}
                  min={isPesavel(produto.unidade) ? '0.001' : '1'}
                  required
                  value={quantidade}
                  onChange={(e) => setQuantidade(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 font-mono text-sm font-semibold text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-surface-950 dark:text-white"
                />
              </div>

              {isRebaixa && (
                <>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                      Preço Rebaixa (R$)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      required
                      value={precoRebaixa}
                      onChange={(e) => setPrecoRebaixa(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 font-mono text-sm font-semibold text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-surface-950 dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                      Data de Validade
                    </label>
                    <input
                      type="date"
                      value={dataValidade}
                      onChange={(e) => setDataValidade(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 font-mono text-xs text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-surface-950 dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                      Motivo
                    </label>
                    <select
                      value={motivo}
                      onChange={(e) => setMotivo(e.target.value as MotivoRebaixa)}
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-surface-950 dark:text-white"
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

              <div className={isRebaixa ? 'col-span-2 sm:col-span-4' : 'col-span-2 sm:col-span-3'}>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  Observação (opcional)
                </label>
                <input
                  type="text"
                  value={observacao}
                  onChange={(e) => setObservacao(e.target.value)}
                  placeholder="Observação"
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-surface-950 dark:text-white"
                />
              </div>
            </div>

            {/* Real-time Rebaixa Simulation */}
            {isRebaixa && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200/80 bg-white px-3 py-2 text-xs dark:border-slate-800 dark:bg-surface-950">
                <div className="flex items-center gap-4">
                  <div>
                    <span className="text-[10px] uppercase text-slate-400">Nova Margem: </span>
                    <span
                      className={`font-mono font-bold ${
                        margemProj !== null && margemProj < 0
                          ? 'text-rose-600 dark:text-rose-400'
                          : margemProj !== null && margemProj < 15
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-emerald-600 dark:text-emerald-400'
                      }`}
                    >
                      {formatPercent(margemProj)}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase text-slate-400">Impacto Total: </span>
                    <span className="font-mono font-bold text-slate-900 dark:text-white">
                      {impactoTotal !== null ? `-${formatCurrency(Math.abs(impactoTotal))}` : '—'}
                    </span>
                  </div>
                </div>
                {abaixoDoCusto && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    Preço abaixo do custo
                  </span>
                )}
              </div>
            )}

            <div className="mt-3 flex justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-surface-850 dark:text-slate-300"
              >
                Fechar
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-emerald-500 disabled:opacity-50"
              >
                <Plus className="h-4 w-4" />
                {submitting ? 'Salvando...' : 'Adicionar à Lista'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}

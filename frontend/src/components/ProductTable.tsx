import { ArrowDown, ArrowUp, ArrowUpDown, Check, Plus } from 'lucide-react';
import { formatCurrency, formatPesoEmbalagem, isPesavel, isStalePurchase } from '../lib/formatters';
import type { Produto, SortDirection, SortField } from '../types/erp';
import { LastPurchaseBadge, MarginBadge } from './MarginBadge';

interface ProductTableProps {
  produtos: Produto[];
  sortField: SortField;
  sortDir: SortDirection;
  onSort: (field: SortField) => void;
  onSelectProduto: (produto: Produto) => void;
  onQuickAdd: (produto: Produto) => void;
  addedCodes: Set<number>;
}

const COLUMNS: Array<{ field: SortField; label: string; align?: 'left' | 'right' }> = [
  { field: 'codigo', label: 'Código / EAN', align: 'left' },
  { field: 'descricao', label: 'Descrição / Classificação', align: 'left' },
  { field: 'marca', label: 'Marca', align: 'left' },
  { field: 'pr_venda', label: 'Pr. Venda', align: 'right' },
  { field: 'custo_empresa', label: 'Custo', align: 'right' },
  { field: 'margem', label: 'Margem', align: 'right' },
  { field: 'pr_min', label: 'Pr. Mín', align: 'right' },
  { field: 'ult_comp', label: 'Últ. Compra', align: 'right' },
];

export function ProductTable({
  produtos,
  sortField,
  sortDir,
  onSort,
  onSelectProduto,
  onQuickAdd,
  addedCodes,
}: ProductTableProps) {
  function renderSortIcon(field: SortField) {
    if (sortField !== field) {
      return <ArrowUpDown className="h-3 w-3 opacity-35" />;
    }
    return sortDir === 'asc' ? (
      <ArrowUp className="h-3 w-3 text-emerald-500" />
    ) : (
      <ArrowDown className="h-3 w-3 text-emerald-500" />
    );
  }

  return (
    <div className="lakan-card hidden md:block">
      <div className="overflow-x-auto rounded-2xl">
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-slate-200/90 bg-slate-50/90 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800/90 dark:bg-surface-950/70 dark:text-slate-400">
              {COLUMNS.map((col) => (
                <th
                  key={col.field}
                  className={`whitespace-nowrap px-3 py-2.5 ${
                    col.align === 'right' ? 'text-right' : 'text-left'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSort(col.field)}
                    className={`inline-flex items-center gap-1 transition hover:text-slate-900 dark:hover:text-white ${
                      col.align === 'right' ? 'flex-row-reverse' : ''
                    }`}
                  >
                    {col.label}
                    {renderSortIcon(col.field)}
                  </button>
                </th>
              ))}
              <th className="w-14 px-3 py-2.5 text-center">Lista</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
            {produtos.map((produto) => {
              const stale = isStalePurchase(produto.ult_comp);
              const inList = addedCodes.has(produto.codigo);

              return (
                <tr
                  key={produto.codigo}
                  onClick={() => onSelectProduto(produto)}
                  className={`group cursor-pointer transition hover:bg-emerald-50/40 dark:hover:bg-surface-850/90 ${
                    stale ? 'bg-amber-50/20 dark:bg-amber-500/[0.03]' : ''
                  }`}
                >
                  {/* Código / EAN */}
                  <td className="whitespace-nowrap px-3 py-2.5 align-middle">
                    <div className="font-mono text-xs font-semibold text-slate-900 tabular-nums dark:text-slate-100">
                      {produto.codigo}
                    </div>
                    <div className="font-mono text-[10px] text-slate-400 tabular-nums dark:text-slate-500">
                      {produto.ean || 'Sem EAN'}
                    </div>
                  </td>

                  {/* Descrição */}
                  <td className="max-w-[340px] px-3 py-2.5 align-middle">
                    <div className="truncate font-semibold text-slate-900 group-hover:text-emerald-700 dark:text-slate-100 dark:group-hover:text-emerald-400">
                      {produto.descricao}
                    </div>
                    <div className="mt-0.5 flex items-center gap-1.5 truncate text-[10px] text-slate-500 dark:text-slate-400">
                      <span>{produto.dpto || '—'}</span>
                      {produto.grupo && (
                        <>
                          <span className="opacity-40">/</span>
                          <span>{produto.grupo}</span>
                        </>
                      )}
                      {(() => {
                        const pesavel = isPesavel(produto.unidade);
                        const pesoEmb = !pesavel ? formatPesoEmbalagem(produto.peso_liq) : null;
                        return (
                          <>
                            <span
                              className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                                pesavel
                                  ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300'
                                  : 'bg-slate-100 text-slate-600 dark:bg-surface-800 dark:text-slate-300'
                              }`}
                            >
                              {pesavel ? 'KG' : 'UN'}
                            </span>
                            {pesoEmb && (
                              <span className="font-mono text-[10px] text-slate-400">
                                {pesoEmb}
                              </span>
                            )}
                          </>
                        );
                      })()}
                    </div>
                  </td>

                  {/* Marca */}
                  <td className="whitespace-nowrap px-3 py-2.5 align-middle">
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      {produto.marca || '—'}
                    </span>
                  </td>

                  {/* Pr. Venda */}
                  <td className="whitespace-nowrap px-3 py-2.5 text-right align-middle font-mono text-xs font-bold text-slate-900 tabular-nums dark:text-white">
                    {formatCurrency(produto.pr_venda)}
                  </td>

                  {/* Custo */}
                  <td className="whitespace-nowrap px-3 py-2.5 text-right align-middle font-mono text-xs text-slate-500 tabular-nums dark:text-slate-400">
                    {formatCurrency(produto.custo_empresa)}
                  </td>

                  {/* Margem */}
                  <td className="whitespace-nowrap px-3 py-2.5 text-right align-middle">
                    <MarginBadge margem={produto.margem} />
                  </td>

                  {/* Pr. Mín */}
                  <td className="whitespace-nowrap px-3 py-2.5 text-right align-middle font-mono text-xs text-slate-500 tabular-nums dark:text-slate-400">
                    {formatCurrency(produto.pr_min)}
                  </td>

                  {/* Última Compra */}
                  <td className="whitespace-nowrap px-3 py-2.5 text-right align-middle">
                    <LastPurchaseBadge ultComp={produto.ult_comp} />
                  </td>

                  {/* Ação rápida + */}
                  <td
                    className="whitespace-nowrap px-3 py-2.5 text-center align-middle"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => onQuickAdd(produto)}
                      title="Adicionar à lista ativa"
                      className={`inline-flex h-7 w-7 items-center justify-center rounded-lg border transition ${
                        inList
                          ? 'border-emerald-500 bg-emerald-600 text-white hover:bg-emerald-500'
                          : 'border-slate-200 bg-white text-slate-600 hover:border-emerald-500 hover:bg-emerald-50 hover:text-emerald-700 dark:border-slate-700 dark:bg-surface-850 dark:text-slate-300 dark:hover:border-emerald-500 dark:hover:text-emerald-400'
                      }`}
                    >
                      {inList ? <Check className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

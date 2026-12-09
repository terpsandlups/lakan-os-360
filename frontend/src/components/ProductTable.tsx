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

const COLUMNS: Array<{
  field: SortField;
  label: string;
  align?: 'left' | 'right';
  className?: string;
}> = [
  { field: 'codigo', label: 'Código / EAN', align: 'left', className: 'w-[126px]' },
  { field: 'descricao', label: 'Produto', align: 'left' },
  { field: 'marca', label: 'Marca', align: 'left', className: 'w-[120px] hidden lg:table-cell' },
  { field: 'pr_venda', label: 'Venda', align: 'right', className: 'w-[92px]' },
  { field: 'custo_empresa', label: 'Custo', align: 'right', className: 'w-[86px] hidden lg:table-cell' },
  { field: 'margem', label: 'Margem', align: 'right', className: 'w-[80px]' },
  { field: 'pr_min', label: 'Mín.', align: 'right', className: 'w-[84px] hidden 2xl:table-cell' },
  { field: 'ult_comp', label: 'Últ. Compra', align: 'right', className: 'w-[114px]' },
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
      <ArrowUp className="h-3 w-3 text-slate-900 dark:text-white" />
    ) : (
      <ArrowDown className="h-3 w-3 text-slate-900 dark:text-white" />
    );
  }

  return (
    <div className="lakan-card hidden md:block">
      <div className="overflow-x-auto rounded-xl">
        <table className="w-full table-fixed border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-slate-200/90 bg-slate-50/90 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:border-white/[0.08] dark:bg-surface-950/70 dark:text-slate-400">
              {COLUMNS.map((col) => (
                <th
                  key={col.field}
                  className={`whitespace-nowrap px-2.5 py-2.5 ${col.className ?? ''} ${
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
              <th className="w-[52px] px-2 py-2.5 text-center">Lista</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-100 dark:divide-white/[0.05]">
            {produtos.map((produto) => {
              const stale = isStalePurchase(produto.ult_comp);
              const inList = addedCodes.has(produto.codigo);
              const pesavel = isPesavel(produto.unidade);
              const pesoEmb = !pesavel ? formatPesoEmbalagem(produto.peso_liq) : null;

              return (
                <tr
                  key={produto.codigo}
                  onClick={() => onSelectProduto(produto)}
                  className={`group cursor-pointer transition hover:bg-slate-50 dark:hover:bg-white/[0.03] ${
                    stale ? 'bg-amber-50/25 dark:bg-amber-500/[0.025]' : ''
                  }`}
                >
                  {/* Código / EAN */}
                  <td className="px-2.5 py-2 align-middle">
                    <div className="truncate font-mono text-xs font-semibold text-slate-900 tabular-nums dark:text-slate-100">
                      {produto.codigo}
                    </div>
                    <div className="truncate font-mono text-[10px] text-slate-400 tabular-nums dark:text-slate-500">
                      {produto.ean || 'Sem EAN'}
                    </div>
                  </td>

                  {/* Produto */}
                  <td className="px-2.5 py-2 align-middle">
                    <div className="truncate font-medium text-slate-900 group-hover:text-emerald-700 dark:text-slate-100 dark:group-hover:text-emerald-400">
                      {produto.descricao}
                    </div>
                    <div className="mt-0.5 flex items-center gap-1.5 overflow-hidden text-[10px] text-slate-500 dark:text-slate-400">
                      <span className="truncate">
                        {produto.dpto || '—'}
                        {produto.grupo ? ` / ${produto.grupo}` : ''}
                      </span>
                      <span
                        className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                          pesavel
                            ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300'
                            : 'bg-slate-100 text-slate-600 dark:bg-surface-800 dark:text-slate-300'
                        }`}
                      >
                        {pesavel ? 'KG' : 'UN'}
                      </span>
                      {pesoEmb && (
                        <span className="shrink-0 font-mono text-[10px] text-slate-400">
                          {pesoEmb}
                        </span>
                      )}
                    </div>
                  </td>

                  {/* Marca */}
                  <td className="hidden px-2.5 py-2 align-middle lg:table-cell">
                    <div
                      className="truncate text-xs text-slate-600 dark:text-slate-300"
                      title={produto.marca || undefined}
                    >
                      {produto.marca || '—'}
                    </div>
                  </td>

                  {/* Pr. Venda */}
                  <td className="whitespace-nowrap px-2.5 py-2 text-right align-middle font-mono text-xs font-semibold text-slate-900 tabular-nums dark:text-white">
                    {formatCurrency(produto.pr_venda)}
                  </td>

                  {/* Custo */}
                  <td className="hidden whitespace-nowrap px-2.5 py-2 text-right align-middle font-mono text-xs text-slate-500 tabular-nums lg:table-cell dark:text-slate-400">
                    {formatCurrency(produto.custo_empresa)}
                  </td>

                  {/* Margem */}
                  <td className="whitespace-nowrap px-2.5 py-2 text-right align-middle">
                    <MarginBadge margem={produto.margem} />
                  </td>

                  {/* Pr. Mín */}
                  <td className="hidden whitespace-nowrap px-2.5 py-2 text-right align-middle font-mono text-xs text-slate-500 tabular-nums 2xl:table-cell dark:text-slate-400">
                    {formatCurrency(produto.pr_min)}
                  </td>

                  {/* Última Compra */}
                  <td className="whitespace-nowrap px-2.5 py-2 text-right align-middle">
                    <LastPurchaseBadge ultComp={produto.ult_comp} />
                  </td>

                  {/* Ação rápida + */}
                  <td
                    className="whitespace-nowrap px-2 py-2 text-center align-middle"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => onQuickAdd(produto)}
                      title="Adicionar à lista ativa"
                      aria-label="Adicionar à lista ativa"
                      className={`inline-flex h-7 w-7 items-center justify-center rounded-md border transition ${
                        inList
                          ? 'border-emerald-600 bg-emerald-600 text-white hover:bg-emerald-500'
                          : 'border-slate-200 bg-white text-slate-600 hover:border-slate-400 hover:text-slate-900 dark:border-white/[0.12] dark:bg-surface-950 dark:text-slate-300 dark:hover:border-white/30 dark:hover:text-white'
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

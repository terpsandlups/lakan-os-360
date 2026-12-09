import { Check, Plus } from 'lucide-react';
import { formatCurrency, formatPesoEmbalagem, isPesavel, isStalePurchase } from '../lib/formatters';
import type { Produto } from '../types/erp';
import { LastPurchaseBadge, MarginBadge } from './MarginBadge';

interface ProductCardsMobileProps {
  produtos: Produto[];
  onSelectProduto: (produto: Produto) => void;
  onQuickAdd: (produto: Produto) => void;
  addedCodes: Set<number>;
}

export function ProductCardsMobile({
  produtos,
  onSelectProduto,
  onQuickAdd,
  addedCodes,
}: ProductCardsMobileProps) {
  return (
    <div className="space-y-2.5 md:hidden">
      {produtos.map((produto) => {
        const stale = isStalePurchase(produto.ult_comp);
        const inList = addedCodes.has(produto.codigo);

        return (
          <div
            key={produto.codigo}
            onClick={() => onSelectProduto(produto)}
            className={`relative rounded-xl border p-3.5 transition active:scale-[0.99] ${
              stale
                ? 'border-amber-300/70 bg-white dark:border-amber-500/30 dark:bg-surface-900'
                : 'border-slate-200/90 bg-white dark:border-slate-800 dark:bg-surface-900'
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">
                    #{produto.codigo}
                  </span>
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                      isPesavel(produto.unidade)
                        ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300'
                        : 'bg-slate-100 text-slate-600 dark:bg-surface-800 dark:text-slate-300'
                    }`}
                  >
                    {isPesavel(produto.unidade) ? 'KG' : 'UN'}
                  </span>
                  {!isPesavel(produto.unidade) && formatPesoEmbalagem(produto.peso_liq) && (
                    <span>{formatPesoEmbalagem(produto.peso_liq)}</span>
                  )}
                  {produto.ean && <span className="truncate">• {produto.ean}</span>}
                </div>
                <h3 className="mt-1 line-clamp-2 text-sm font-semibold leading-snug text-slate-900 dark:text-white">
                  {produto.descricao}
                </h3>
                <p className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
                  {[produto.marca, produto.dpto, produto.grupo].filter(Boolean).join(' • ') || '—'}
                </p>
              </div>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onQuickAdd(produto);
                }}
                aria-label="Adicionar à lista ativa"
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border shadow-sm transition ${
                  inList
                    ? 'border-emerald-500 bg-emerald-600 text-white'
                    : 'border-slate-200 bg-slate-50 text-slate-700 active:bg-emerald-600 active:text-white dark:border-slate-700 dark:bg-surface-850 dark:text-slate-200'
                }`}
              >
                {inList ? <Check className="h-5 w-5" /> : <Plus className="h-5 w-5" />}
              </button>
            </div>

            {/* Pricing & metrics strip */}
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 dark:border-slate-800">
              <div className="flex items-baseline gap-3">
                <div>
                  <span className="block text-[10px] font-medium uppercase text-slate-400">
                    Venda
                  </span>
                  <span className="font-mono text-sm font-bold text-slate-900 tabular-nums dark:text-white">
                    {formatCurrency(produto.pr_venda)}
                  </span>
                </div>
                <div>
                  <span className="block text-[10px] font-medium uppercase text-slate-400">
                    Custo
                  </span>
                  <span className="font-mono text-xs text-slate-500 tabular-nums dark:text-slate-400">
                    {formatCurrency(produto.custo_empresa)}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <MarginBadge margem={produto.margem} />
                <LastPurchaseBadge ultComp={produto.ult_comp} />
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

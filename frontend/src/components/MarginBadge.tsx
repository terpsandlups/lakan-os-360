import { AlertTriangle, Clock } from 'lucide-react';
import { daysSinceDate, formatDateBR, formatPercent } from '../lib/formatters';

export function MarginBadge({ margem }: { margem: number | null | undefined }) {
  if (margem === null || margem === undefined || Number.isNaN(margem)) {
    return (
      <span className="inline-flex items-center rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs font-medium text-slate-500 dark:bg-slate-800 dark:text-slate-400">
        —
      </span>
    );
  }

  let classes =
    'bg-emerald-500/12 text-emerald-700 ring-1 ring-inset ring-emerald-500/25 dark:bg-emerald-500/15 dark:text-emerald-400';

  if (margem < 0) {
    classes =
      'bg-rose-600 text-white ring-1 ring-inset ring-rose-700 dark:bg-rose-600 dark:text-white';
  } else if (margem < 15) {
    classes =
      'bg-rose-500/12 text-rose-700 ring-1 ring-inset ring-rose-500/25 dark:bg-rose-500/15 dark:text-rose-400';
  } else if (margem < 25) {
    classes =
      'bg-amber-500/15 text-amber-800 ring-1 ring-inset ring-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300';
  }

  return (
    <span
      className={`inline-flex items-center rounded-md px-2 py-0.5 font-mono text-xs font-semibold tabular-nums ${classes}`}
    >
      {formatPercent(margem)}
    </span>
  );
}

export function LastPurchaseBadge({ ultComp }: { ultComp: string | null | undefined }) {
  if (!ultComp) {
    return (
      <span
        className="inline-flex items-center gap-1 rounded-md bg-rose-500/10 px-2 py-0.5 text-[11px] font-medium text-rose-700 ring-1 ring-inset ring-rose-500/20 dark:bg-rose-500/15 dark:text-rose-300"
        title="Item sem registro de última compra"
      >
        <AlertTriangle className="h-3 w-3 shrink-0" />
        Sem compra
      </span>
    );
  }

  const days = daysSinceDate(ultComp);
  const isStale = days !== null && days > 90;

  if (isStale) {
    return (
      <span
        className="inline-flex items-center gap-1 rounded-md bg-amber-500/12 px-2 py-0.5 font-mono text-[11px] font-medium text-amber-800 ring-1 ring-inset ring-amber-500/25 dark:bg-amber-500/15 dark:text-amber-300"
        title={`Última compra há ${days} dias (mais de 90 dias)`}
      >
        <Clock className="h-3 w-3 shrink-0" />
        {formatDateBR(ultComp)}
      </span>
    );
  }

  return (
    <span className="font-mono text-xs text-slate-600 tabular-nums dark:text-slate-300">
      {formatDateBR(ultComp)}
    </span>
  );
}

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Check, ChevronDown, RotateCcw, Search, X } from 'lucide-react';

export interface FilterOption {
  value: string;
  label: string;
  hint?: string;
}

function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

const ROW_HEIGHT = 32;
const VIEWPORT_HEIGHT = 256;
const OVERSCAN = 8;

interface FilterPillProps {
  label: string;
  value: string;
  options: FilterOption[];
  onChange: (value: string) => void;
  allLabel?: string;
  disabled?: boolean;
  loading?: boolean;
  searchable?: boolean;
}

/**
 * Botão de filtro com lista pesquisável e virtualizada (carrega todas as opções
 * sem limite de itens e mantendo fluidez mesmo com milhares de marcas/fornecedores).
 */
export function FilterPill({
  label,
  value,
  options,
  onChange,
  allLabel = 'Todos',
  disabled = false,
  loading = false,
  searchable = true,
}: FilterPillProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const optionsRef = useRef(options);
  const valueRef = useRef(value);
  optionsRef.current = options;
  valueRef.current = value;

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const [scrollTop, setScrollTop] = useState(0);
  const [alignRight, setAlignRight] = useState(false);

  const selected = options.find((o) => o.value === value);
  const isDisabled = disabled || (options.length === 0 && !value);
  const hasQuery = query.trim().length > 0;

  const filtered = useMemo(() => {
    const q = normalize(query.trim());
    if (!q) return options;
    return options.filter((o) => normalize(o.label).includes(q));
  }, [options, query]);

  // Sem busca: índice 0 = "Todos" e 1..N = todas as opções.
  // Com busca: mostra direto as opções filtradas para que Enter selecione o primeiro resultado.
  const rows = useMemo<Array<{ isAll: boolean; option?: FilterOption }>>(
    () =>
      hasQuery
        ? filtered.map((option) => ({ isAll: false, option }))
        : [{ isAll: true }, ...filtered.map((option) => ({ isAll: false, option }))],
    [filtered, hasQuery]
  );

  const totalRows = rows.length;
  const totalHeight = totalRows * ROW_HEIGHT;
  const startIndex = Math.max(0, Math.floor(scrollTop / ROW_HEIGHT) - OVERSCAN);
  const endIndex = Math.min(
    totalRows,
    Math.ceil((scrollTop + VIEWPORT_HEIGHT) / ROW_HEIGHT) + OVERSCAN
  );
  const visibleSlice = rows.slice(startIndex, endIndex);

  useEffect(() => {
    if (!open) return;
    function onDown(e: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setScrollTop(0);
    const currentValue = valueRef.current;
    const selectedIdx = currentValue
      ? optionsRef.current.findIndex((o) => o.value === currentValue) + 1
      : 0;
    const initialActive = selectedIdx > 0 ? selectedIdx : 0;
    setActive(initialActive);

    const rect = rootRef.current?.getBoundingClientRect();
    if (rect) setAlignRight(rect.left + 304 > window.innerWidth - 12);

    window.setTimeout(() => {
      if (searchable) inputRef.current?.focus();
      if (listRef.current && initialActive > 0) {
        const targetTop = Math.max(0, initialActive * ROW_HEIGHT - VIEWPORT_HEIGHT / 2);
        listRef.current.scrollTop = targetTop;
        setScrollTop(targetTop);
      }
    }, 0);
  }, [open, searchable]);

  useEffect(() => {
    setActive(0);
    setScrollTop(0);
    if (listRef.current) listRef.current.scrollTop = 0;
  }, [query]);

  function ensureActiveVisible(nextIndex: number) {
    const el = listRef.current;
    if (!el) return;
    const itemTop = nextIndex * ROW_HEIGHT;
    const itemBottom = itemTop + ROW_HEIGHT;
    if (itemTop < el.scrollTop) {
      el.scrollTop = itemTop;
      setScrollTop(itemTop);
    } else if (itemBottom > el.scrollTop + el.clientHeight) {
      const nextTop = itemBottom - el.clientHeight;
      el.scrollTop = nextTop;
      setScrollTop(nextTop);
    }
  }

  function pick(next: string) {
    onChange(next);
    setOpen(false);
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      const next = Math.min(active + 1, totalRows - 1);
      setActive(next);
      ensureActiveVisible(next);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      const next = Math.max(active - 1, 0);
      setActive(next);
      ensureActiveVisible(next);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const row = rows[active];
      if (!row || row.isAll) pick('');
      else if (row.option) pick(row.option.value);
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  }

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        disabled={isDisabled}
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
        className={`group inline-flex h-8 max-w-full items-center gap-1.5 rounded-md border px-2.5 text-xs transition disabled:cursor-not-allowed disabled:opacity-45 ${
          selected
            ? 'border-slate-300 bg-white text-slate-900 dark:border-white/20 dark:bg-white/[0.07] dark:text-white'
            : 'border-dashed border-slate-300 bg-transparent text-slate-600 hover:border-slate-400 hover:bg-slate-50 dark:border-white/[0.16] dark:text-slate-400 dark:hover:border-white/30 dark:hover:bg-white/[0.04]'
        } ${open ? 'ring-2 ring-slate-400/25 dark:ring-white/15' : ''}`}
      >
        <span className={selected ? 'text-slate-500 dark:text-slate-400' : 'font-medium'}>
          {label}
        </span>
        {selected ? (
          <>
            <span className="h-3 w-px shrink-0 bg-slate-300 dark:bg-white/20" />
            <span className="max-w-[170px] truncate font-semibold">{selected.label}</span>
            <span
              role="button"
              tabIndex={-1}
              aria-label={`Limpar ${label}`}
              onClick={(e) => {
                e.stopPropagation();
                onChange('');
              }}
              className="-mr-1 flex h-4 w-4 shrink-0 items-center justify-center rounded text-slate-400 hover:bg-slate-200 hover:text-slate-800 dark:hover:bg-white/15 dark:hover:text-white"
            >
              <X className="h-3 w-3" />
            </span>
          </>
        ) : (
          <>
            {options.length > 0 && (
              <span className="font-mono text-[10px] text-slate-400 tabular-nums dark:text-slate-500">
                {options.length.toLocaleString('pt-BR')}
              </span>
            )}
            <ChevronDown
              className={`h-3 w-3 shrink-0 text-slate-400 transition ${open ? 'rotate-180' : ''}`}
            />
          </>
        )}
      </button>

      {open && (
        <div
          className={`absolute top-full z-50 mt-1.5 w-[19rem] max-w-[calc(100vw-1.5rem)] overflow-hidden rounded-lg border border-slate-200 bg-white shadow-xl shadow-slate-900/10 dark:border-white/[0.12] dark:bg-surface-850 dark:shadow-black/40 ${
            alignRight ? 'right-0' : 'left-0'
          }`}
          onKeyDown={onKeyDown}
        >
          {searchable && (
            <div className="flex items-center gap-2 border-b border-slate-200 px-3 dark:border-white/[0.08]">
              <Search className="h-3.5 w-3.5 shrink-0 text-slate-400" />
              <input
                ref={inputRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={`Buscar ${label.toLowerCase()}...`}
                className="h-9 w-full bg-transparent text-xs text-slate-900 outline-none placeholder:text-slate-400 dark:text-white"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="text-slate-400 hover:text-slate-600 dark:hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          )}

          <div
            ref={listRef}
            role="listbox"
            onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}
            className="overflow-y-auto p-1"
            style={{ maxHeight: `${VIEWPORT_HEIGHT + 8}px` }}
          >
            {filtered.length === 0 && query.trim() ? (
              <p className="px-3 py-6 text-center text-xs text-slate-400">
                {loading ? 'Carregando...' : 'Nenhum resultado'}
              </p>
            ) : (
              <div className="relative w-full" style={{ height: `${totalHeight}px` }}>
                {visibleSlice.map((row, offset) => {
                  const index = startIndex + offset;
                  const top = index * ROW_HEIGHT;

                  if (row.isAll) {
                    return (
                      <button
                        key="__all__"
                        type="button"
                        role="option"
                        aria-selected={!value}
                        onMouseEnter={() => setActive(index)}
                        onClick={() => pick('')}
                        style={{ top: `${top}px`, height: `${ROW_HEIGHT}px` }}
                        className={`absolute inset-x-0 flex items-center justify-between rounded-md px-2.5 text-left text-xs ${
                          active === index ? 'bg-slate-100 dark:bg-white/[0.08]' : ''
                        }`}
                      >
                        <span className="font-medium text-slate-700 dark:text-slate-200">
                          {allLabel}{' '}
                          <span className="font-mono text-[10px] text-slate-400 tabular-nums">
                            ({filtered.length.toLocaleString('pt-BR')})
                          </span>
                        </span>
                        {!value && <Check className="h-3.5 w-3.5 text-slate-700 dark:text-white" />}
                      </button>
                    );
                  }

                  const opt = row.option!;
                  const isSel = opt.value === value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      role="option"
                      aria-selected={isSel}
                      onMouseEnter={() => setActive(index)}
                      onClick={() => pick(opt.value)}
                      style={{ top: `${top}px`, height: `${ROW_HEIGHT}px` }}
                      className={`absolute inset-x-0 flex items-center justify-between gap-3 rounded-md px-2.5 text-left text-xs ${
                        active === index ? 'bg-slate-100 dark:bg-white/[0.08]' : ''
                      }`}
                    >
                      <span
                        className={`min-w-0 flex-1 truncate ${
                          isSel
                            ? 'font-semibold text-slate-900 dark:text-white'
                            : 'text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {opt.label}
                      </span>
                      {opt.hint && (
                        <span className="shrink-0 font-mono text-[10px] text-slate-400">
                          {opt.hint}
                        </span>
                      )}
                      {isSel && (
                        <Check className="h-3.5 w-3.5 shrink-0 text-slate-700 dark:text-white" />
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

interface SegmentedProps<T extends string> {
  label?: string;
  value: T;
  options: Array<{ value: T; label: string }>;
  onChange: (value: T) => void;
}

export function Segmented<T extends string>({ label, value, options, onChange }: SegmentedProps<T>) {
  return (
    <div className="inline-flex h-8 items-center gap-2">
      {label && (
        <span className="hidden text-[11px] font-medium text-slate-500 sm:inline dark:text-slate-400">
          {label}
        </span>
      )}
      <div className="inline-flex h-8 items-center rounded-md border border-slate-200 bg-slate-100/70 p-0.5 dark:border-white/[0.1] dark:bg-white/[0.04]">
        {options.map((opt) => {
          const on = opt.value === value;
          return (
            <button
              key={opt.value}
              type="button"
              onClick={() => onChange(opt.value)}
              aria-pressed={on}
              className={`h-6 rounded px-2.5 text-xs font-medium transition ${
                on
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-white/[0.14] dark:text-white'
                  : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

interface ToggleChipProps {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}

export function ToggleChip({ active, onClick, children }: ToggleChipProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition ${
        active
          ? 'border-slate-900 bg-slate-900 text-white dark:border-white dark:bg-white dark:text-slate-950'
          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-white/[0.1] dark:bg-transparent dark:text-slate-300 dark:hover:bg-white/[0.05]'
      }`}
    >
      {children}
    </button>
  );
}

export function ClearFiltersButton({ visible, onClick }: { visible: boolean; onClick: () => void }) {
  if (!visible) return null;
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex h-8 items-center gap-1.5 rounded-md px-2 text-xs font-medium text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/[0.06] dark:hover:text-white"
    >
      <RotateCcw className="h-3 w-3" />
      Limpar filtros
    </button>
  );
}

export function FilterBar({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-center gap-2">{children}</div>;
}

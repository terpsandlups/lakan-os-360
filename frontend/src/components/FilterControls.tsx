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

const MAX_RENDERED_OPTIONS = 150;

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
 * Botão de filtro com lista pesquisável (padrão "faceted filter"):
 * vazio = contorno tracejado; selecionado = rótulo + valor + limpar.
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
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const [alignRight, setAlignRight] = useState(false);

  const selected = options.find((o) => o.value === value);
  const isDisabled = disabled || (options.length === 0 && !value);

  const filtered = useMemo(() => {
    const q = normalize(query.trim());
    if (!q) return options;
    return options.filter((o) => normalize(o.label).includes(q));
  }, [options, query]);

  const visible = filtered.slice(0, MAX_RENDERED_OPTIONS);
  // índice 0 é sempre a opção "Todos"
  const totalRows = visible.length + 1;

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
    setActive(0);
    const rect = rootRef.current?.getBoundingClientRect();
    if (rect) setAlignRight(rect.left + 304 > window.innerWidth - 12);
    if (searchable) window.setTimeout(() => inputRef.current?.focus(), 0);
  }, [open, searchable]);

  useEffect(() => {
    setActive(0);
  }, [query]);

  useEffect(() => {
    const el = listRef.current?.querySelector<HTMLElement>(`[data-row="${active}"]`);
    el?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  function pick(next: string) {
    onChange(next);
    setOpen(false);
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((i) => Math.min(i + 1, totalRows - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((i) => Math.max(i - 1, 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (active === 0) pick('');
      else if (visible[active - 1]) pick(visible[active - 1].value);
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
                {options.length}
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
            </div>
          )}

          <div ref={listRef} role="listbox" className="max-h-64 overflow-y-auto p-1">
            <button
              type="button"
              data-row={0}
              onMouseEnter={() => setActive(0)}
              onClick={() => pick('')}
              className={`flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left text-xs ${
                active === 0 ? 'bg-slate-100 dark:bg-white/[0.08]' : ''
              }`}
            >
              <span className="font-medium text-slate-700 dark:text-slate-200">
                {allLabel}{' '}
                <span className="font-mono text-[10px] text-slate-400">({options.length})</span>
              </span>
              {!value && <Check className="h-3.5 w-3.5 text-slate-700 dark:text-white" />}
            </button>

            {visible.map((opt, i) => {
              const row = i + 1;
              const isSel = opt.value === value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  data-row={row}
                  role="option"
                  aria-selected={isSel}
                  onMouseEnter={() => setActive(row)}
                  onClick={() => pick(opt.value)}
                  className={`flex w-full items-center justify-between gap-3 rounded-md px-2.5 py-1.5 text-left text-xs ${
                    active === row ? 'bg-slate-100 dark:bg-white/[0.08]' : ''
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
                    <span className="shrink-0 font-mono text-[10px] text-slate-400">{opt.hint}</span>
                  )}
                  {isSel && <Check className="h-3.5 w-3.5 shrink-0 text-slate-700 dark:text-white" />}
                </button>
              );
            })}

            {filtered.length === 0 && (
              <p className="px-3 py-5 text-center text-xs text-slate-400">
                {loading ? 'Carregando...' : 'Nenhum resultado'}
              </p>
            )}
            {filtered.length > MAX_RENDERED_OPTIONS && (
              <p className="px-3 py-2 text-center text-[11px] text-slate-400">
                Exibindo {MAX_RENDERED_OPTIONS} de {filtered.length}. Digite para refinar.
              </p>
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

/** Controle segmentado compacto (2 a 5 opções). */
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

/** Barra de filtros: linha única que quebra naturalmente, sem grid nem células vazias. */
export function FilterBar({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-center gap-2">{children}</div>;
}

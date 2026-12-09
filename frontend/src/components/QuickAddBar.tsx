import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Loader2,
  Minus,
  Plus,
  ScanLine,
  Search,
  X,
} from 'lucide-react';
import { useDebounce } from '../hooks/useDebounce';
import {
  formatCurrency,
  formatNumber,
  formatPesoEmbalagem,
  isPesavel,
} from '../lib/formatters';
import { buscarProdutos } from '../services/erpService';
import type { Produto } from '../types/erp';

export interface QuickAddFeedback {
  codigo: number;
  descricao: string;
  quantidadeTotal: number;
  unidade: string;
  delta: number;
  timestamp: number;
}

interface QuickAddBarProps {
  demoMode: boolean;
  autoMode: boolean;
  onToggleAutoMode: (next: boolean) => void;
  onAddProduto: (produto: Produto, quantidade: number) => Promise<QuickAddFeedback | null>;
  onOpenScanner: () => void;
  lastFeedback: QuickAddFeedback | null;
  compact?: boolean;
}

export function playScanBeep(success = true): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(success ? 1320 : 320, ctx.currentTime);
    gain.gain.setValueAtTime(0.06, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + (success ? 0.08 : 0.18));
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + (success ? 0.08 : 0.18));
    window.setTimeout(() => {
      void ctx.close();
    }, 260);
  } catch {
    // Ignore audio restrictions
  }
}

export function QuickAddBar({
  demoMode,
  autoMode,
  onToggleAutoMode,
  onAddProduto,
  onOpenScanner,
  lastFeedback,
  compact = false,
}: QuickAddBarProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const qtyInputRef = useRef<HTMLInputElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const [query, setQuery] = useState('');
  const debouncedQuery = useDebounce(query, 150);
  const [results, setResults] = useState<Produto[]>([]);
  const [searching, setSearching] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [highlightIndex, setHighlightIndex] = useState(0);
  const [notFoundMsg, setNotFoundMsg] = useState<string | null>(null);

  // Manual mode state
  const [pendingProduto, setPendingProduto] = useState<Produto | null>(null);
  const [manualQty, setManualQty] = useState('1');
  const [submitting, setSubmitting] = useState(false);

  // Close dropdown on outside click
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Search products as user types
  useEffect(() => {
    const trimmed = debouncedQuery.trim();
    if (!trimmed) {
      setResults([]);
      setSearching(false);
      setHighlightIndex(0);
      return;
    }

    let active = true;
    setSearching(true);
    setNotFoundMsg(null);

    buscarProdutos(
      trimmed,
      { dpto: '', grupo: '', subgrupo: '', marca: '', unidade: '', apenasAtivos: false },
      8,
      demoMode
    )
      .then((res) => {
        if (!active) return;
        setResults(res.produtos);
        setHighlightIndex(0);
        setDropdownOpen(true);
      })
      .catch(() => {
        if (active) setResults([]);
      })
      .finally(() => {
        if (active) setSearching(false);
      });

    return () => {
      active = false;
    };
  }, [debouncedQuery, demoMode]);

  async function commitProduct(produto: Produto, qty: number) {
    setSubmitting(true);
    setNotFoundMsg(null);
    try {
      await onAddProduto(produto, qty);
      playScanBeep(true);
      setQuery('');
      setResults([]);
      setDropdownOpen(false);
      setPendingProduto(null);
      setManualQty('1');
      window.setTimeout(() => {
        inputRef.current?.focus();
      }, 15);
    } finally {
      setSubmitting(false);
    }
  }

  function handleSelectProduct(produto: Produto) {
    if (autoMode) {
      void commitProduct(produto, 1);
      return;
    }

    setPendingProduto(produto);
    setQuery(produto.descricao);
    setManualQty('1');
    setDropdownOpen(false);
    window.setTimeout(() => {
      qtyInputRef.current?.focus();
      qtyInputRef.current?.select();
    }, 20);
  }

  async function handleEnterKey() {
    const trimmed = query.trim();
    if (!trimmed) return;

    // If user already picked a product in manual mode, submit it
    if (!autoMode && pendingProduto) {
      const parsed = Math.max(0.001, Number(manualQty.replace(',', '.')) || 1);
      await commitProduct(pendingProduto, parsed);
      return;
    }

    // Immediate lookup for barcode gun / fast code+Enter before debounce settles
    const isNumericCode = /^\d+$/.test(trimmed);
    let candidates = results;

    if (isNumericCode || trimmed !== debouncedQuery.trim() || candidates.length === 0) {
      setSearching(true);
      try {
        const res = await buscarProdutos(
          trimmed,
          { dpto: '', grupo: '', subgrupo: '', marca: '', unidade: '', apenasAtivos: false },
          8,
          demoMode
        );
        candidates = res.produtos;
        setResults(candidates);
      } catch {
        candidates = [];
      } finally {
        setSearching(false);
      }
    }

    if (candidates.length === 0) {
      playScanBeep(false);
      setNotFoundMsg(`Produto não encontrado para "${trimmed}"`);
      if (isNumericCode) {
        inputRef.current?.select();
      }
      return;
    }

    // Prioritize exact EAN or internal code match
    const exactMatch = candidates.find(
      (p) => String(p.codigo) === trimmed || (p.ean && p.ean === trimmed)
    );
    const chosen = exactMatch ?? candidates[highlightIndex] ?? candidates[0];

    if (chosen) {
      handleSelectProduct(chosen);
    }
  }

  function handleManualConfirm(e: React.FormEvent) {
    e.preventDefault();
    if (!pendingProduto) {
      void handleEnterKey();
      return;
    }
    const parsed = Math.max(0.001, Number(manualQty.replace(',', '.')) || 1);
    void commitProduct(pendingProduto, parsed);
  }

  return (
    <div
      ref={containerRef}
      className={`rounded-xl border border-slate-200/90 bg-slate-50/80 dark:border-white/[0.08] dark:bg-surface-950/70 ${
        compact ? 'p-3' : 'p-3.5'
      }`}
    >
      {/* Top row: mode toggle + camera button (aligned single row, restrained contrast) */}
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={() => {
              const next = !autoMode;
              onToggleAutoMode(next);
              if (next) {
                setPendingProduto(null);
                setManualQty('1');
                inputRef.current?.focus();
              }
            }}
            className={`inline-flex h-7 shrink-0 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition ${
              autoMode
                ? 'border-emerald-600/45 bg-emerald-600/12 text-emerald-700 dark:text-emerald-300'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-white/[0.1] dark:bg-surface-900 dark:text-slate-300'
            }`}
            title="Quando ativo, cada bipe ou Enter soma +1 automaticamente sem pedir quantidade"
          >
            <span
              className={`h-2 w-2 rounded-full ${
                autoMode ? 'bg-emerald-500' : 'bg-slate-400'
              }`}
            />
            <span>Modo +1</span>
            <span className="font-mono text-[10px] uppercase opacity-75">
              {autoMode ? 'ON' : 'OFF'}
            </span>
          </button>

          {!compact && (
            <span className="hidden truncate text-[11px] text-slate-500 xl:inline dark:text-slate-400">
              {autoMode
                ? 'Bipe ou digite e pressione Enter para somar +1'
                : 'Selecione o item e informe a quantidade'}
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={onOpenScanner}
          className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100 dark:border-white/[0.12] dark:bg-surface-900 dark:text-slate-200 dark:hover:bg-surface-800"
        >
          <ScanLine className="h-3.5 w-3.5 text-emerald-500" />
          <span>{autoMode ? 'Câmera (+1)' : 'Câmera'}</span>
        </button>
      </div>

      {/* Input row */}
      <div className="relative">
        <div className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onFocus={() => {
                if (results.length > 0) setDropdownOpen(true);
              }}
              onChange={(e) => {
                setQuery(e.target.value);
                setPendingProduto(null);
                setNotFoundMsg(null);
              }}
              onKeyDown={(e) => {
                if (e.key === 'ArrowDown') {
                  e.preventDefault();
                  setDropdownOpen(true);
                  setHighlightIndex((i) => Math.min(i + 1, Math.max(0, results.length - 1)));
                } else if (e.key === 'ArrowUp') {
                  e.preventDefault();
                  setHighlightIndex((i) => Math.max(0, i - 1));
                } else if (e.key === 'Escape') {
                  setDropdownOpen(false);
                } else if (e.key === 'Enter') {
                  e.preventDefault();
                  void handleEnterKey();
                }
              }}
              placeholder={
                autoMode
                  ? 'Bipar EAN, digitar código ou nome do produto...'
                  : 'Buscar produto por código, EAN ou nome...'
              }
              className="h-10 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-9 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 dark:border-white/[0.1] dark:bg-surface-900 dark:text-white dark:focus:border-emerald-500"
            />

            <div className="absolute right-2.5 top-1/2 -translate-y-1/2">
              {searching || submitting ? (
                <Loader2 className="h-4 w-4 animate-spin text-slate-400" />
              ) : query ? (
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    setResults([]);
                    setPendingProduto(null);
                    setNotFoundMsg(null);
                    inputRef.current?.focus();
                  }}
                  className="rounded p-0.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              ) : null}
            </div>
          </div>

          {/* Manual Qty input when autoMode is OFF */}
          {!autoMode && (
            <form onSubmit={handleManualConfirm} className="flex shrink-0 items-center gap-1.5">
              <div className="relative">
                <input
                  ref={qtyInputRef}
                  type="number"
                  step={pendingProduto && isPesavel(pendingProduto.unidade) ? '0.001' : '1'}
                  min={pendingProduto && isPesavel(pendingProduto.unidade) ? '0.001' : '1'}
                  value={manualQty}
                  onChange={(e) => setManualQty(e.target.value)}
                  className="h-10 w-24 rounded-lg border border-slate-200 bg-white px-2.5 pr-9 text-right font-mono text-sm font-semibold text-slate-900 outline-none focus:border-emerald-500 dark:border-white/[0.1] dark:bg-surface-900 dark:text-white"
                  aria-label="Quantidade"
                />
                <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 font-mono text-[10px] font-semibold text-slate-400">
                  {pendingProduto ? (isPesavel(pendingProduto.unidade) ? 'KG' : 'UN') : 'QTD'}
                </span>
              </div>
              <button
                type="submit"
                disabled={submitting || (!pendingProduto && !query.trim())}
                className="inline-flex h-10 items-center gap-1 rounded-lg bg-emerald-600 px-3 text-xs font-semibold text-white transition hover:bg-emerald-500 disabled:opacity-45"
              >
                <Plus className="h-4 w-4" />
                Incluir
              </button>
            </form>
          )}
        </div>

        {/* Autocomplete Dropdown */}
        {dropdownOpen && results.length > 0 && (
          <div className="absolute inset-x-0 top-full z-40 mt-1.5 max-h-72 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1 shadow-xl dark:border-white/[0.12] dark:bg-surface-900">
            {results.map((prod, idx) => {
              const highlighted = idx === highlightIndex;
              const pesavel = isPesavel(prod.unidade);
              const pesoEmb = !pesavel ? formatPesoEmbalagem(prod.peso_liq) : null;
              return (
                <button
                  key={prod.codigo}
                  type="button"
                  onMouseEnter={() => setHighlightIndex(idx)}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    handleSelectProduct(prod);
                  }}
                  className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-xs transition ${
                    highlighted
                      ? 'bg-slate-100 dark:bg-white/[0.08]'
                      : 'hover:bg-slate-50 dark:hover:bg-white/[0.04]'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate font-semibold text-slate-900 dark:text-white">
                        {prod.descricao}
                      </span>
                      <span
                        className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                          pesavel
                            ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300'
                            : 'bg-slate-200/80 text-slate-600 dark:bg-surface-800 dark:text-slate-300'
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
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2 font-mono text-[11px] text-slate-400">
                      <span>#{prod.codigo}</span>
                      {prod.ean && <span>• {prod.ean}</span>}
                      {prod.marca && <span className="font-sans">• {prod.marca}</span>}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2.5">
                    <span className="font-mono text-xs font-semibold text-slate-900 tabular-nums dark:text-white">
                      {formatCurrency(prod.pr_venda)}
                    </span>
                    <span className="inline-flex items-center gap-0.5 rounded-md bg-emerald-600/15 px-2 py-1 font-mono text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                      {autoMode ? '+1' : 'Selecionar'}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Feedback strip */}
      {notFoundMsg && (
        <div className="mt-2 rounded-lg border border-rose-500/25 bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-700 dark:text-rose-300">
          {notFoundMsg}
        </div>
      )}

      {!notFoundMsg && lastFeedback && (
        <div className="mt-2 flex items-center justify-between gap-2 rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-3 py-1.5 text-xs text-emerald-800 dark:text-emerald-300">
          <div className="flex min-w-0 items-center gap-1.5">
            <Check className="h-3.5 w-3.5 shrink-0" />
            <span className="shrink-0 font-mono font-bold">
              +{formatNumber(lastFeedback.delta)}
            </span>
            <span className="truncate font-medium">{lastFeedback.descricao}</span>
          </div>
          <span className="shrink-0 rounded bg-emerald-600/15 px-2 py-0.5 font-mono text-[11px] font-bold tabular-nums">
            Qtd: {formatNumber(lastFeedback.quantidadeTotal)} {lastFeedback.unidade}
          </span>
        </div>
      )}
    </div>
  );
}

interface QuantityStepperProps {
  value: number;
  unidade: string | null | undefined;
  onChange: (next: number) => void;
}

export function QuantityStepper({ value, unidade, onChange }: QuantityStepperProps) {
  const pesavel = isPesavel(unidade);
  const [draft, setDraft] = useState(String(value));

  useEffect(() => {
    setDraft(String(value));
  }, [value]);

  function commit(raw: string) {
    const parsed = Number(raw.replace(',', '.'));
    if (Number.isFinite(parsed) && parsed > 0) {
      const normalized = pesavel ? Number(parsed.toFixed(3)) : Math.max(1, Math.round(parsed));
      setDraft(String(normalized));
      if (normalized !== value) {
        onChange(normalized);
      }
    } else {
      setDraft(String(value));
    }
  }

  function stepBy(delta: number) {
    const next = pesavel
      ? Math.max(0.001, Number((value + delta).toFixed(3)))
      : Math.max(1, Math.round(value + delta));
    if (next !== value) {
      onChange(next);
    }
  }

  return (
    <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white dark:border-white/[0.1] dark:bg-surface-950">
      <button
        type="button"
        onClick={() => stepBy(-1)}
        disabled={pesavel ? value <= 1 : value <= 1}
        className="flex h-7 w-7 items-center justify-center rounded-l-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 disabled:opacity-35 dark:text-slate-400 dark:hover:bg-white/[0.06] dark:hover:text-white"
        aria-label="Diminuir quantidade"
      >
        <Minus className="h-3 w-3" />
      </button>
      <input
        type="number"
        step={pesavel ? '0.001' : '1'}
        min={pesavel ? '0.001' : '1'}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => commit(draft)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.currentTarget.blur();
          }
        }}
        className="h-7 w-14 border-x border-slate-200 bg-transparent px-1 text-center font-mono text-xs font-semibold text-slate-900 outline-none tabular-nums dark:border-white/[0.08] dark:text-white"
      />
      <button
        type="button"
        onClick={() => stepBy(1)}
        className="flex h-7 w-7 items-center justify-center rounded-r-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/[0.06] dark:hover:text-white"
        aria-label="Aumentar quantidade"
      >
        <Plus className="h-3 w-3" />
      </button>
    </div>
  );
}

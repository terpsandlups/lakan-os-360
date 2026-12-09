import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  BarChart3,
  Barcode,
  Building2,
  CheckCircle2,
  Database,
  FileSpreadsheet,
  FolderTree,
  Layers,
  Loader2,
  Percent,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  Tag,
  TrendingDown,
  Upload,
  X,
} from 'lucide-react';
import {
  formatCurrency,
  formatDateBR,
  formatDateTimeBR,
  formatNumber,
  formatPercent,
} from '../lib/formatters';
import { importarArquivoCatalogo, type ImportProgress } from '../lib/importer';
import {
  atualizarCatalogoDemo,
  carregarDashboardCatalogo,
  carregarLogsCarga,
} from '../services/erpService';
import type {
  CargaLog,
  DashboardCatalogoData,
  DashboardFiltrosState,
  DashboardRankingItem,
  EanFiltroDashboard,
  FaixaMargemDashboard,
  FiltrosCatalogoState,
  SituacaoDashboard,
  UnidadeFiltroDashboard,
} from '../types/erp';
import { MarginBadge } from './MarginBadge';

interface StatusPageProps {
  demoMode: boolean;
  onImportSuccess?: () => void;
  onOpenInCatalog?: (filtros: Partial<FiltrosCatalogoState>, searchTerm?: string) => void;
}

const INITIAL_DASHBOARD_FILTERS: DashboardFiltrosState = {
  dpto: '',
  grupo: '',
  subgrupo: '',
  marca: '',
  fornec: '',
  statusClassif: '',
  situacao: 'todos',
  eanFiltro: 'todos',
  faixaMargem: 'todas',
  unidade: 'todas',
};

const SITUACAO_OPTIONS: Array<{ value: SituacaoDashboard; label: string }> = [
  { value: 'todos', label: 'Todos' },
  { value: 'ativos', label: 'Ativos' },
  { value: 'sem_compra', label: 'Sem compra' },
  { value: 'sem_compra_90d', label: '> 90d s/ compra' },
  { value: 'sem_preco', label: 'Sem preço' },
];

const UNIDADE_OPTIONS: Array<{ value: UnidadeFiltroDashboard; label: string }> = [
  { value: 'todas', label: 'Todas' },
  { value: 'UN', label: 'UN (Unitário)' },
  { value: 'KG', label: 'KG (Pesável)' },
];

const EAN_OPTIONS: Array<{ value: EanFiltroDashboard; label: string }> = [
  { value: 'todos', label: 'Todos' },
  { value: 'com_ean', label: 'Com EAN' },
  { value: 'sem_ean', label: 'Sem EAN' },
];

const MARGEM_META: Record<
  Exclude<FaixaMargemDashboard, 'todas'>,
  { bar: string; dot: string; activeBg: string; text: string; shortLabel: string }
> = {
  negativa: {
    bar: 'bg-rose-500',
    dot: 'bg-rose-500',
    activeBg: 'border-rose-500/50 bg-rose-500/10',
    text: 'text-rose-600 dark:text-rose-400',
    shortLabel: 'Negativa (<0%)',
  },
  baixa: {
    bar: 'bg-amber-500',
    dot: 'bg-amber-500',
    activeBg: 'border-amber-500/50 bg-amber-500/10',
    text: 'text-amber-600 dark:text-amber-400',
    shortLabel: 'Baixa (0–15%)',
  },
  saudavel: {
    bar: 'bg-emerald-500',
    dot: 'bg-emerald-500',
    activeBg: 'border-emerald-500/50 bg-emerald-500/10',
    text: 'text-emerald-600 dark:text-emerald-400',
    shortLabel: 'Saudável (15–30%)',
  },
  alta: {
    bar: 'bg-sky-500',
    dot: 'bg-sky-500',
    activeBg: 'border-sky-500/50 bg-sky-500/10',
    text: 'text-sky-600 dark:text-sky-400',
    shortLabel: 'Alta (>30%)',
  },
  sem_margem: {
    bar: 'bg-slate-400 dark:bg-slate-600',
    dot: 'bg-slate-400 dark:bg-slate-500',
    activeBg: 'border-slate-500/50 bg-slate-500/10',
    text: 'text-slate-600 dark:text-slate-400',
    shortLabel: 'Sem margem',
  },
};

function calcPct(part: number, total: number): number {
  if (!total || total <= 0) return 0;
  return Number(((part / total) * 100).toFixed(1));
}

interface RankingListProps {
  items: DashboardRankingItem[];
  totalSkus: number;
  activeName: string;
  accentClass: string;
  emptyText: string;
  onSelect: (name: string) => void;
  subtitleKey?: 'dpto' | 'grupo';
}

function RankingList({
  items,
  totalSkus,
  activeName,
  accentClass,
  emptyText,
  onSelect,
  subtitleKey,
}: RankingListProps) {
  if (items.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 py-10 text-center text-xs text-slate-400 dark:border-white/[0.08]">
        <BarChart3 className="mb-2 h-6 w-6 opacity-40" />
        <p>{emptyText}</p>
      </div>
    );
  }

  const maxSkus = Math.max(...items.map((i) => i.total_skus), 1);

  return (
    <div className="space-y-2">
      {items.map((item, index) => {
        const isPlaceholder = item.nome.startsWith('Sem ');
        const isSelected = Boolean(activeName && activeName === item.nome);
        const barWidth = Math.max(4, Math.round((item.total_skus / maxSkus) * 100));
        const sharePct = calcPct(item.total_skus, totalSkus);
        const parentLabel =
          subtitleKey === 'dpto' ? item.dpto : subtitleKey === 'grupo' ? item.grupo : null;

        return (
          <button
            key={`${item.nome}-${index}`}
            type="button"
            disabled={isPlaceholder}
            onClick={() => {
              if (!isPlaceholder) onSelect(isSelected ? '' : item.nome);
            }}
            className={`group w-full min-w-0 rounded-lg border p-2.5 text-left transition ${
              isSelected
                ? 'border-slate-900 bg-slate-900/[0.04] dark:border-white/30 dark:bg-white/[0.06]'
                : 'border-slate-200/75 bg-slate-50/40 hover:border-slate-300 hover:bg-slate-50 dark:border-white/[0.06] dark:bg-surface-950/40 dark:hover:border-white/[0.14] dark:hover:bg-surface-850/60'
            } ${isPlaceholder ? 'cursor-default opacity-75' : 'cursor-pointer'}`}
          >
            <div className="flex min-w-0 items-center justify-between gap-3">
              <div className="flex min-w-0 flex-1 items-center gap-2.5">
                <span className="w-5 shrink-0 text-right font-mono text-[11px] font-medium text-slate-400">
                  {index + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {item.nome}
                    </span>
                    {isSelected && (
                      <span className="shrink-0 rounded bg-slate-900 px-1.5 py-0.5 text-[10px] font-medium text-white dark:bg-white dark:text-slate-950">
                        Ativo
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] text-slate-500 dark:text-slate-400">
                    {parentLabel && <span className="truncate">{parentLabel}</span>}
                    <span>{formatNumber(item.skus_ativos)} ativos</span>
                    {item.preco_medio !== null && (
                      <span>• Preço méd. {formatCurrency(item.preco_medio)}</span>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2.5">
                <MarginBadge margem={item.margem_media} />
                <div className="min-w-[64px] text-right">
                  <div className="font-mono text-xs font-semibold text-slate-900 tabular-nums dark:text-white">
                    {formatNumber(item.total_skus)}
                  </div>
                  <div className="font-mono text-[10px] text-slate-400 tabular-nums">
                    {sharePct.toFixed(1).replace('.', ',')}%
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-slate-200/75 dark:bg-surface-800">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  isSelected ? 'bg-slate-900 dark:bg-white' : accentClass
                }`}
                style={{ width: `${barWidth}%` }}
              />
            </div>
          </button>
        );
      })}
    </div>
  );
}

export function StatusPage({ demoMode, onImportSuccess, onOpenInCatalog }: StatusPageProps) {
  const [filtros, setFiltros] = useState<DashboardFiltrosState>(INITIAL_DASHBOARD_FILTERS);
  const [dashboard, setDashboard] = useState<DashboardCatalogoData | null>(null);
  const [logs, setLogs] = useState<CargaLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [hierarchyTab, setHierarchyTab] = useState<'dpto' | 'grupo' | 'subgrupo'>('dpto');
  const [brandTab, setBrandTab] = useState<'marca' | 'fornec'>('marca');
  const [showImporter, setShowImporter] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [importing, setImporting] = useState(false);
  const [importProgress, setImportProgress] = useState<ImportProgress | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [importSuccessMsg, setImportSuccessMsg] = useState<string | null>(null);

  const loadData = useCallback(
    async (activeFiltros: DashboardFiltrosState, includeLogs = false) => {
      setLoading(true);
      setError(null);
      try {
        const [dashRes, logsRes] = await Promise.all([
          carregarDashboardCatalogo(activeFiltros, demoMode),
          includeLogs ? carregarLogsCarga(demoMode) : Promise.resolve(null),
        ]);
        setDashboard(dashRes.data);
        if (logsRes) setLogs(logsRes);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Erro ao carregar indicadores.');
      } finally {
        setLoading(false);
      }
    },
    [demoMode]
  );

  useEffect(() => {
    void loadData(filtros, true);
  }, [demoMode]);

  useEffect(() => {
    void loadData(filtros, false);
  }, [filtros, loadData]);

  function handleDptoChange(dpto: string) {
    setFiltros((prev) => ({
      ...prev,
      dpto,
      grupo: '',
      subgrupo: '',
      marca: '',
      fornec: '',
    }));
    if (dpto && hierarchyTab === 'dpto') setHierarchyTab('grupo');
  }

  function handleGrupoChange(grupo: string) {
    setFiltros((prev) => ({
      ...prev,
      grupo,
      subgrupo: '',
      marca: '',
      fornec: '',
    }));
    if (grupo && hierarchyTab === 'grupo') setHierarchyTab('subgrupo');
  }

  function handleSubgrupoChange(subgrupo: string) {
    setFiltros((prev) => ({
      ...prev,
      subgrupo,
      marca: '',
      fornec: '',
    }));
  }

  function handleMarcaChange(marca: string) {
    setFiltros((prev) => ({
      ...prev,
      marca,
      fornec: '',
    }));
  }

  function handleResetFilters() {
    setFiltros(INITIAL_DASHBOARD_FILTERS);
    setHierarchyTab('dpto');
  }

  const activeFilterTags = useMemo(() => {
    const tags: Array<{ key: string; label: string; clear: () => void }> = [];
    if (filtros.dpto) {
      tags.push({ key: 'dpto', label: `Depto: ${filtros.dpto}`, clear: () => handleDptoChange('') });
    }
    if (filtros.grupo) {
      tags.push({ key: 'grupo', label: `Grupo: ${filtros.grupo}`, clear: () => handleGrupoChange('') });
    }
    if (filtros.subgrupo) {
      tags.push({
        key: 'subgrupo',
        label: `Subgrupo: ${filtros.subgrupo}`,
        clear: () => handleSubgrupoChange(''),
      });
    }
    if (filtros.marca) {
      tags.push({ key: 'marca', label: `Marca: ${filtros.marca}`, clear: () => handleMarcaChange('') });
    }
    if (filtros.fornec) {
      tags.push({
        key: 'fornec',
        label: `Fornecedor: ${filtros.fornec}`,
        clear: () => setFiltros((p) => ({ ...p, fornec: '' })),
      });
    }
    if (filtros.statusClassif) {
      tags.push({
        key: 'statusClassif',
        label: `Classif.: ${filtros.statusClassif}`,
        clear: () => setFiltros((p) => ({ ...p, statusClassif: '' })),
      });
    }
    if (filtros.unidade !== 'todas') {
      tags.push({
        key: 'unidade',
        label: `Unidade: ${filtros.unidade === 'KG' ? 'KG (Pesável)' : 'UN (Unitário)'}`,
        clear: () => setFiltros((p) => ({ ...p, unidade: 'todas' })),
      });
    }
    if (filtros.situacao !== 'todos') {
      const lbl =
        SITUACAO_OPTIONS.find((s) => s.value === filtros.situacao)?.label ?? filtros.situacao;
      tags.push({
        key: 'situacao',
        label: `Situação: ${lbl}`,
        clear: () => setFiltros((p) => ({ ...p, situacao: 'todos' })),
      });
    }
    if (filtros.eanFiltro !== 'todos') {
      const lbl = EAN_OPTIONS.find((e) => e.value === filtros.eanFiltro)?.label ?? filtros.eanFiltro;
      tags.push({
        key: 'eanFiltro',
        label: `EAN: ${lbl}`,
        clear: () => setFiltros((p) => ({ ...p, eanFiltro: 'todos' })),
      });
    }
    if (filtros.faixaMargem !== 'todas') {
      tags.push({
        key: 'faixaMargem',
        label: `Margem: ${MARGEM_META[filtros.faixaMargem].shortLabel}`,
        clear: () => setFiltros((p) => ({ ...p, faixaMargem: 'todas' })),
      });
    }
    return tags;
  }, [filtros]);

  async function handleFileSelected(file: File | null) {
    if (!file) return;
    setImporting(true);
    setImportError(null);
    setImportSuccessMsg(null);
    setImportProgress({ phase: 'lendo', percent: 5, message: `Lendo ${file.name}...` });

    try {
      const result = await importarArquivoCatalogo(file, demoMode, setImportProgress);
      if (demoMode) {
        atualizarCatalogoDemo(result.produtos, {
          arquivo: result.arquivo,
          aba: result.aba,
          totalLido: result.totalLido,
          totalErros: result.totalErros,
          duracaoSegundos: result.duracaoSegundos,
        });
      }
      setImportSuccessMsg(
        `${result.totalEnviado.toLocaleString('pt-BR')} itens processados (${result.duracaoSegundos}s).`
      );
      setFiltros(INITIAL_DASHBOARD_FILTERS);
      await loadData(INITIAL_DASHBOARD_FILTERS, true);
      onImportSuccess?.();
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Falha ao importar arquivo.');
    } finally {
      setImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }

  const kpis = dashboard?.kpis;
  const opcoes = dashboard?.opcoes;
  const totalBase = kpis?.total_skus_base ?? 0;
  const totalRecorte = kpis?.total_skus ?? 0;
  const pctRecorte = totalBase > 0 ? calcPct(totalRecorte, totalBase) : 0;
  const pctAtivos = calcPct(kpis?.skus_ativos ?? 0, totalRecorte);
  const pctEan = calcPct(kpis?.skus_com_ean ?? 0, totalRecorte);
  const pctSemCompra = calcPct(kpis?.skus_sem_compra ?? 0, totalRecorte);
  const pctMargemCritica = calcPct(kpis?.skus_margem_critica ?? 0, totalRecorte);

  const isEmptyBase = totalBase === 0;
  const importerVisible =
    isEmptyBase || showImporter || importing || Boolean(importSuccessMsg) || Boolean(importError);

  return (
    <div className="min-w-0 space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h1 className="font-display text-xl font-bold tracking-tight text-slate-900 dark:text-white">
            Dashboard
          </h1>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {kpis?.ultima_atualizacao
              ? `Atualizado em ${formatDateTimeBR(kpis.ultima_atualizacao)}`
              : 'Visão geral do catálogo comercial'}
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowImporter((v) => !v)}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition hover:bg-slate-50 dark:border-white/[0.1] dark:bg-surface-900 dark:text-slate-200 dark:hover:bg-surface-800"
          >
            <Upload className="h-3.5 w-3.5" />
            Importar base
          </button>

          {onOpenInCatalog && totalRecorte > 0 && (
            <button
              type="button"
              onClick={() =>
                onOpenInCatalog({
                  dpto: filtros.dpto,
                  grupo: filtros.grupo,
                  subgrupo: filtros.subgrupo,
                  marca: filtros.marca,
                  unidade: filtros.unidade === 'todas' ? '' : filtros.unidade,
                  apenasAtivos: filtros.situacao === 'ativos',
                })
              }
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition hover:bg-slate-50 dark:border-white/[0.1] dark:bg-surface-900 dark:text-slate-200 dark:hover:bg-surface-800"
            >
              Abrir no Catálogo
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          )}

          <button
            type="button"
            onClick={() => void loadData(filtros, true)}
            disabled={loading}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-slate-900 px-3 text-xs font-medium text-white transition hover:bg-slate-800 disabled:opacity-50 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Atualizar
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-50 p-3.5 text-xs font-medium text-rose-700 dark:bg-rose-500/10 dark:text-rose-300">
          {error}
        </div>
      )}

      {/* Importer Panel */}
      {importerVisible && (
        <div className="lakan-card p-4 sm:p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                Importação de Cadastro (.XLSX ou .ZIP)
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Selecione a planilha padronizada para atualizar preços, margens e classificação de
                unidades (UN / KG).
              </p>
            </div>

            <div className="shrink-0">
              <input
                ref={fileInputRef}
                type="file"
                accept=".zip,.xlsx,.xls"
                disabled={importing}
                onChange={(e) => void handleFileSelected(e.target.files?.[0] ?? null)}
                className="hidden"
              />
              <button
                type="button"
                disabled={importing}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex h-9 w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 text-xs font-semibold text-white transition hover:bg-emerald-500 disabled:opacity-50 sm:w-auto"
              >
                {importing ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Processando...
                  </>
                ) : (
                  <>
                    <Upload className="h-4 w-4" />
                    Selecionar arquivo
                  </>
                )}
              </button>
            </div>
          </div>

          {importing && importProgress && (
            <div className="mt-4 space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="truncate font-medium text-slate-700 dark:text-slate-300">
                  {importProgress.message}
                </span>
                <span className="shrink-0 font-mono font-semibold text-slate-600 tabular-nums dark:text-slate-300">
                  {importProgress.percent}%
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-surface-800">
                <div
                  className="h-full rounded-full bg-emerald-600 transition-all duration-300"
                  style={{ width: `${importProgress.percent}%` }}
                />
              </div>
            </div>
          )}

          {importSuccessMsg && (
            <div className="mt-3 flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs font-medium text-emerald-800 dark:text-emerald-300">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{importSuccessMsg}</span>
            </div>
          )}

          {importError && (
            <div className="mt-3 flex items-center gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-700 dark:text-rose-300">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>{importError}</span>
            </div>
          )}
        </div>
      )}

      {/* Filters Panel */}
      <section className="lakan-card p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="h-4 w-4 text-slate-400" />
            <h2 className="font-display text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
              Filtros
            </h2>
            {activeFilterTags.length > 0 && (
              <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-700 dark:bg-surface-800 dark:text-slate-200">
                {activeFilterTags.length}
              </span>
            )}
          </div>

          <button
            type="button"
            disabled={activeFilterTags.length === 0}
            onClick={handleResetFilters}
            className="inline-flex h-7 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 text-[11px] font-medium text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-white/[0.08] dark:bg-surface-950 dark:text-slate-300 dark:hover:bg-surface-800"
          >
            <RotateCcw className="h-3 w-3" />
            Limpar
          </button>
        </div>

        {/* Row 1: Cascade Selects */}
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          <div className="min-w-0">
            <label className="mb-1 block truncate text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Departamento
            </label>
            <select
              value={filtros.dpto}
              onChange={(e) => handleDptoChange(e.target.value)}
              disabled={loading && !opcoes}
              className="lakan-select"
            >
              <option value="">Todos ({opcoes?.dptos.length ?? 0})</option>
              {(opcoes?.dptos ?? []).map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>

          <div className="min-w-0">
            <label className="mb-1 block truncate text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Grupo
            </label>
            <select
              value={filtros.grupo}
              onChange={(e) => handleGrupoChange(e.target.value)}
              disabled={(loading && !opcoes) || (opcoes?.grupos.length ?? 0) === 0}
              className="lakan-select"
            >
              <option value="">Todos ({opcoes?.grupos.length ?? 0})</option>
              {(opcoes?.grupos ?? []).map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </div>

          <div className="min-w-0">
            <label className="mb-1 block truncate text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Subgrupo
            </label>
            <select
              value={filtros.subgrupo}
              onChange={(e) => handleSubgrupoChange(e.target.value)}
              disabled={(loading && !opcoes) || (opcoes?.subgrupos.length ?? 0) === 0}
              className="lakan-select"
            >
              <option value="">Todos ({opcoes?.subgrupos.length ?? 0})</option>
              {(opcoes?.subgrupos ?? []).map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          <div className="min-w-0">
            <label className="mb-1 block truncate text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Marca
            </label>
            <select
              value={filtros.marca}
              onChange={(e) => handleMarcaChange(e.target.value)}
              disabled={(loading && !opcoes) || (opcoes?.marcas.length ?? 0) === 0}
              className="lakan-select"
            >
              <option value="">Todas ({opcoes?.marcas.length ?? 0})</option>
              {(opcoes?.marcas ?? []).map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>

          <div className="min-w-0">
            <label className="mb-1 block truncate text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Fornecedor
            </label>
            <select
              value={filtros.fornec}
              onChange={(e) => setFiltros((p) => ({ ...p, fornec: e.target.value }))}
              disabled={(loading && !opcoes) || (opcoes?.fornecedores.length ?? 0) === 0}
              className="lakan-select"
            >
              <option value="">Todos ({opcoes?.fornecedores.length ?? 0})</option>
              {(opcoes?.fornecedores ?? []).map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>
          </div>

          <div className="min-w-0">
            <label className="mb-1 block truncate text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Classificação
            </label>
            <select
              value={filtros.statusClassif}
              onChange={(e) => setFiltros((p) => ({ ...p, statusClassif: e.target.value }))}
              disabled={(loading && !opcoes) || (opcoes?.status_classifs.length ?? 0) === 0}
              className="lakan-select"
            >
              <option value="">Todas ({opcoes?.status_classifs.length ?? 0})</option>
              {(opcoes?.status_classifs ?? []).map((sc) => (
                <option key={sc} value={sc}>
                  {sc}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Row 2: Operational Filters */}
        <div className="mt-3.5 grid grid-cols-1 gap-3 border-t border-slate-200/70 pt-3.5 lg:grid-cols-12 dark:border-white/[0.06]">
          <div className="min-w-0 lg:col-span-4">
            <span className="mb-1.5 block text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Situação
            </span>
            <div className="flex flex-wrap gap-1">
              {SITUACAO_OPTIONS.map((opt) => {
                const active = filtros.situacao === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setFiltros((p) => ({ ...p, situacao: opt.value }))}
                    className={`rounded-md border px-2.5 py-1 text-xs font-medium transition ${
                      active
                        ? 'border-slate-900 bg-slate-900 text-white dark:border-white/25 dark:bg-white/[0.12] dark:text-white'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-white/[0.08] dark:bg-surface-950 dark:text-slate-300 dark:hover:bg-surface-800'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="min-w-0 lg:col-span-3">
            <span className="mb-1.5 block text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Unidade de Venda
            </span>
            <div className="flex flex-wrap gap-1">
              {UNIDADE_OPTIONS.map((opt) => {
                const active = filtros.unidade === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setFiltros((p) => ({ ...p, unidade: opt.value }))}
                    className={`rounded-md border px-2.5 py-1 text-xs font-medium transition ${
                      active
                        ? 'border-slate-900 bg-slate-900 text-white dark:border-white/25 dark:bg-white/[0.12] dark:text-white'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-white/[0.08] dark:bg-surface-950 dark:text-slate-300 dark:hover:bg-surface-800'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="min-w-0 lg:col-span-2">
            <span className="mb-1.5 block text-[11px] font-medium text-slate-500 dark:text-slate-400">
              EAN
            </span>
            <div className="flex flex-wrap gap-1">
              {EAN_OPTIONS.map((opt) => {
                const active = filtros.eanFiltro === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setFiltros((p) => ({ ...p, eanFiltro: opt.value }))}
                    className={`rounded-md border px-2 py-1 text-xs font-medium transition ${
                      active
                        ? 'border-slate-900 bg-slate-900 text-white dark:border-white/25 dark:bg-white/[0.12] dark:text-white'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-white/[0.08] dark:bg-surface-950 dark:text-slate-300 dark:hover:bg-surface-800'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="min-w-0 lg:col-span-3">
            <label className="mb-1.5 block text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Faixa de Margem
            </label>
            <select
              value={filtros.faixaMargem}
              onChange={(e) =>
                setFiltros((p) => ({
                  ...p,
                  faixaMargem: e.target.value as FaixaMargemDashboard,
                }))
              }
              className="lakan-select"
            >
              <option value="todas">Todas</option>
              <option value="negativa">Negativa (&lt; 0%)</option>
              <option value="baixa">Baixa (0% a 15%)</option>
              <option value="saudavel">Saudável (15% a 30%)</option>
              <option value="alta">Alta (&gt; 30%)</option>
              <option value="sem_margem">Sem margem / Preço 0</option>
            </select>
          </div>
        </div>

        {/* Active Filter Chips */}
        {activeFilterTags.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-slate-200/70 pt-3 dark:border-white/[0.06]">
            {activeFilterTags.map((tag) => (
              <button
                key={tag.key}
                type="button"
                onClick={tag.clear}
                className="inline-flex max-w-full items-center gap-1 rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700 transition hover:bg-slate-200 dark:border-white/[0.1] dark:bg-surface-800 dark:text-slate-200 dark:hover:bg-surface-850"
              >
                <span className="truncate">{tag.label}</span>
                <X className="h-3 w-3 shrink-0 text-slate-400" />
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Executive KPI Grid (3x2) */}
      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {/* 1. Total SKUs + UN/KG split */}
        <div className="lakan-card p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {activeFilterTags.length > 0 ? 'SKUs no recorte' : 'Total de SKUs'}
            </span>
            <Database className="h-4 w-4 shrink-0 text-slate-400" />
          </div>
          <p className="mt-2 font-display text-2xl font-bold tracking-tight text-slate-900 tabular-nums sm:text-[28px] dark:text-white">
            {kpis ? formatNumber(kpis.total_skus) : '—'}
          </p>
          <p className="mt-1.5 truncate text-xs text-slate-500 dark:text-slate-400">
            {kpis?.skus_unitarios !== undefined && kpis?.skus_pesaveis !== undefined
              ? `${formatNumber(kpis.skus_unitarios)} UN • ${formatNumber(kpis.skus_pesaveis)} KG`
              : activeFilterTags.length > 0 && totalBase > 0
                ? `${pctRecorte.toFixed(1).replace('.', ',')}% de ${formatNumber(totalBase)}`
                : '—'}
          </p>
        </div>

        {/* 2. SKUs Ativos */}
        <button
          type="button"
          onClick={() =>
            setFiltros((p) => ({
              ...p,
              situacao: p.situacao === 'ativos' ? 'todos' : 'ativos',
            }))
          }
          className={`min-w-0 rounded-xl border p-4 text-left transition sm:p-5 ${
            filtros.situacao === 'ativos'
              ? 'border-slate-900 bg-white shadow-card-light dark:border-white/30 dark:bg-surface-850 dark:shadow-card-dark'
              : 'border-slate-200/90 bg-white shadow-card-light hover:border-slate-300 dark:border-white/[0.08] dark:bg-surface-900 dark:shadow-card-dark dark:hover:border-white/[0.16]'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              SKUs ativos
            </span>
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
          </div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <p className="font-display text-2xl font-bold tracking-tight text-slate-900 tabular-nums sm:text-[28px] dark:text-white">
              {kpis ? formatNumber(kpis.skus_ativos) : '—'}
            </p>
            <span className="font-mono text-xs font-semibold text-emerald-600 tabular-nums dark:text-emerald-400">
              {pctAtivos.toFixed(1).replace('.', ',')}%
            </span>
          </div>
          <div className="mt-2.5 h-1 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-surface-800">
            <div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${pctAtivos}%` }} />
          </div>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            Com compra e preço ativo
          </p>
        </button>

        {/* 3. Cobertura EAN */}
        <button
          type="button"
          onClick={() =>
            setFiltros((p) => ({
              ...p,
              eanFiltro: p.eanFiltro === 'com_ean' ? 'todos' : 'com_ean',
            }))
          }
          className={`min-w-0 rounded-xl border p-4 text-left transition sm:p-5 ${
            filtros.eanFiltro === 'com_ean'
              ? 'border-slate-900 bg-white shadow-card-light dark:border-white/30 dark:bg-surface-850 dark:shadow-card-dark'
              : 'border-slate-200/90 bg-white shadow-card-light hover:border-slate-300 dark:border-white/[0.08] dark:bg-surface-900 dark:shadow-card-dark dark:hover:border-white/[0.16]'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Cobertura EAN
            </span>
            <Barcode className="h-4 w-4 shrink-0 text-slate-400" />
          </div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <p className="font-display text-2xl font-bold tracking-tight text-slate-900 tabular-nums sm:text-[28px] dark:text-white">
              {kpis ? formatNumber(kpis.skus_com_ean) : '—'}
            </p>
            <span className="font-mono text-xs font-semibold text-slate-600 tabular-nums dark:text-slate-300">
              {pctEan.toFixed(1).replace('.', ',')}%
            </span>
          </div>
          <div className="mt-2.5 h-1 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-surface-800">
            <div className="h-full rounded-full bg-sky-500 transition-all" style={{ width: `${pctEan}%` }} />
          </div>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            Com código de barras cadastrado
          </p>
        </button>

        {/* 4. Margem Média & Preços */}
        <div className="lakan-card p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Margem média
            </span>
            <Percent className="h-4 w-4 shrink-0 text-slate-400" />
          </div>
          <p className="mt-2 font-display text-2xl font-bold tracking-tight text-slate-900 tabular-nums sm:text-[28px] dark:text-white">
            {kpis ? formatPercent(kpis.margem_media) : '—'}
          </p>
          <p className="mt-1.5 truncate text-xs text-slate-500 dark:text-slate-400">
            Venda {formatCurrency(kpis?.preco_medio)} • Custo {formatCurrency(kpis?.custo_medio)}
          </p>
        </div>

        {/* 5. Sem Compra */}
        <button
          type="button"
          onClick={() =>
            setFiltros((p) => ({
              ...p,
              situacao: p.situacao === 'sem_compra' ? 'todos' : 'sem_compra',
            }))
          }
          className={`min-w-0 rounded-xl border p-4 text-left transition sm:p-5 ${
            filtros.situacao === 'sem_compra'
              ? 'border-slate-900 bg-white shadow-card-light dark:border-white/30 dark:bg-surface-850 dark:shadow-card-dark'
              : 'border-slate-200/90 bg-white shadow-card-light hover:border-slate-300 dark:border-white/[0.08] dark:bg-surface-900 dark:shadow-card-dark dark:hover:border-white/[0.16]'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Sem compra
            </span>
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-500" />
          </div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <p className="font-display text-2xl font-bold tracking-tight text-amber-600 tabular-nums sm:text-[28px] dark:text-amber-400">
              {kpis ? formatNumber(kpis.skus_sem_compra) : '—'}
            </p>
            <span className="font-mono text-xs font-semibold text-slate-500 tabular-nums dark:text-slate-400">
              {pctSemCompra.toFixed(1).replace('.', ',')}%
            </span>
          </div>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            {kpis ? `${formatNumber(kpis.skus_compra_antiga_90d)} sem compra há mais de 90 dias` : '—'}
          </p>
        </button>

        {/* 6. Margem < 15% */}
        <button
          type="button"
          onClick={() =>
            setFiltros((p) => ({
              ...p,
              faixaMargem: p.faixaMargem === 'baixa' ? 'todas' : 'baixa',
            }))
          }
          className={`min-w-0 rounded-xl border p-4 text-left transition sm:p-5 ${
            filtros.faixaMargem === 'baixa' || filtros.faixaMargem === 'negativa'
              ? 'border-slate-900 bg-white shadow-card-light dark:border-white/30 dark:bg-surface-850 dark:shadow-card-dark'
              : 'border-slate-200/90 bg-white shadow-card-light hover:border-slate-300 dark:border-white/[0.08] dark:bg-surface-900 dark:shadow-card-dark dark:hover:border-white/[0.16]'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Margem abaixo de 15%
            </span>
            <TrendingDown className="h-4 w-4 shrink-0 text-rose-500" />
          </div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <p className="font-display text-2xl font-bold tracking-tight text-rose-600 tabular-nums sm:text-[28px] dark:text-rose-400">
              {kpis ? formatNumber(kpis.skus_margem_critica) : '—'}
            </p>
            <span className="font-mono text-xs font-semibold text-slate-500 tabular-nums dark:text-slate-400">
              {pctMargemCritica.toFixed(1).replace('.', ',')}%
            </span>
          </div>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            Itens para revisão de preço ou custo
          </p>
        </button>
      </section>

      {/* Structure Counts */}
      <section className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
        {[
          { label: 'Departamentos', value: kpis?.total_dptos ?? 0, icon: Layers },
          { label: 'Grupos', value: kpis?.total_grupos ?? 0, icon: FolderTree },
          { label: 'Subgrupos', value: kpis?.total_subgrupos ?? 0, icon: FolderTree },
          { label: 'Marcas', value: kpis?.total_marcas ?? 0, icon: Tag },
          { label: 'Fornecedores', value: kpis?.total_fornecedores ?? 0, icon: Building2 },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <div
              key={item.label}
              className="lakan-card flex items-center justify-between gap-2 px-3.5 py-2.5"
            >
              <div className="flex min-w-0 items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <Icon className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                <span className="truncate">{item.label}</span>
              </div>
              <span className="shrink-0 font-mono text-sm font-semibold text-slate-900 tabular-nums dark:text-white">
                {formatNumber(item.value)}
              </span>
            </div>
          );
        })}
      </section>

      {/* Margin Distribution */}
      <section className="lakan-card p-4 sm:p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-sm font-semibold tracking-tight text-slate-900 dark:text-white">
            Distribuição de Margem
          </h2>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Última compra:{' '}
            <strong className="font-mono font-medium text-slate-700 dark:text-slate-200">
              {kpis?.ultima_compra_recente ? formatDateBR(kpis.ultima_compra_recente) : '—'}
            </strong>
          </span>
        </div>

        <div className="flex h-3 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-surface-800">
          {(dashboard?.distribuicao_margem ?? []).map((bucket) => {
            const pct = calcPct(bucket.quantidade, totalRecorte);
            if (pct <= 0) return null;
            const meta = MARGEM_META[bucket.faixa];
            return (
              <button
                key={bucket.faixa}
                type="button"
                title={`${bucket.label}: ${formatNumber(bucket.quantidade)} (${pct}%)`}
                onClick={() =>
                  setFiltros((p) => ({
                    ...p,
                    faixaMargem: p.faixaMargem === bucket.faixa ? 'todas' : bucket.faixa,
                  }))
                }
                className={`h-full transition-opacity hover:opacity-85 ${meta.bar}`}
                style={{ width: `${pct}%` }}
              />
            );
          })}
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
          {(dashboard?.distribuicao_margem ?? []).map((bucket) => {
            const meta = MARGEM_META[bucket.faixa];
            const pct = calcPct(bucket.quantidade, totalRecorte);
            const active = filtros.faixaMargem === bucket.faixa;
            return (
              <button
                key={bucket.faixa}
                type="button"
                onClick={() =>
                  setFiltros((p) => ({
                    ...p,
                    faixaMargem: p.faixaMargem === bucket.faixa ? 'todas' : bucket.faixa,
                  }))
                }
                className={`min-w-0 rounded-lg border p-2.5 text-left transition ${
                  active
                    ? meta.activeBg
                    : 'border-slate-200/80 bg-slate-50/50 hover:border-slate-300 dark:border-white/[0.06] dark:bg-surface-950/40 dark:hover:border-white/[0.14]'
                }`}
              >
                <div className="flex min-w-0 items-center gap-1.5">
                  <span className={`h-2 w-2 shrink-0 rounded-full ${meta.dot}`} />
                  <span className="truncate text-[11px] font-medium text-slate-600 dark:text-slate-300">
                    {meta.shortLabel}
                  </span>
                </div>
                <div className="mt-1.5 flex items-baseline justify-between gap-2">
                  <span className={`font-mono text-sm font-bold tabular-nums ${meta.text}`}>
                    {formatNumber(bucket.quantidade)}
                  </span>
                  <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                    {pct.toFixed(1).replace('.', ',')}%
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Breakdown Rankings */}
      <section className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        {/* Left: Hierarchy */}
        <div className="lakan-card p-4 sm:p-5">
          <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-sm font-semibold tracking-tight text-slate-900 dark:text-white">
              Hierarquia Comercial
            </h2>

            <div className="inline-flex shrink-0 rounded-lg border border-slate-200 bg-slate-50 p-0.5 dark:border-white/[0.08] dark:bg-surface-950">
              {(
                [
                  { id: 'dpto', label: 'Deptos' },
                  { id: 'grupo', label: 'Grupos' },
                  { id: 'subgrupo', label: 'Subgrupos' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setHierarchyTab(tab.id)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                    hierarchyTab === tab.id
                      ? 'bg-white text-slate-900 shadow-sm dark:bg-surface-800 dark:text-white'
                      : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {hierarchyTab === 'dpto' && (
            <RankingList
              items={dashboard?.top_departamentos ?? []}
              totalSkus={totalRecorte}
              activeName={filtros.dpto}
              accentClass="bg-emerald-500/80"
              emptyText="Nenhum departamento encontrado."
              onSelect={handleDptoChange}
            />
          )}

          {hierarchyTab === 'grupo' && (
            <RankingList
              items={dashboard?.top_grupos ?? []}
              totalSkus={totalRecorte}
              activeName={filtros.grupo}
              accentClass="bg-teal-500/80"
              emptyText="Nenhum grupo encontrado."
              onSelect={handleGrupoChange}
              subtitleKey="dpto"
            />
          )}

          {hierarchyTab === 'subgrupo' && (
            <RankingList
              items={dashboard?.top_subgrupos ?? []}
              totalSkus={totalRecorte}
              activeName={filtros.subgrupo}
              accentClass="bg-cyan-500/80"
              emptyText="Nenhum subgrupo encontrado."
              onSelect={handleSubgrupoChange}
              subtitleKey="grupo"
            />
          )}
        </div>

        {/* Right: Brands & Suppliers */}
        <div className="lakan-card p-4 sm:p-5">
          <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-sm font-semibold tracking-tight text-slate-900 dark:text-white">
              Marcas e Fornecedores
            </h2>

            <div className="inline-flex shrink-0 rounded-lg border border-slate-200 bg-slate-50 p-0.5 dark:border-white/[0.08] dark:bg-surface-950">
              {(
                [
                  { id: 'marca', label: 'Marcas' },
                  { id: 'fornec', label: 'Fornecedores' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setBrandTab(tab.id)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                    brandTab === tab.id
                      ? 'bg-white text-slate-900 shadow-sm dark:bg-surface-800 dark:text-white'
                      : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {brandTab === 'marca' && (
            <RankingList
              items={dashboard?.top_marcas ?? []}
              totalSkus={totalRecorte}
              activeName={filtros.marca}
              accentClass="bg-sky-500/80"
              emptyText="Nenhuma marca encontrada."
              onSelect={handleMarcaChange}
            />
          )}

          {brandTab === 'fornec' && (
            <RankingList
              items={dashboard?.top_fornecedores ?? []}
              totalSkus={totalRecorte}
              activeName={filtros.fornec}
              accentClass="bg-indigo-500/80"
              emptyText="Nenhum fornecedor encontrado."
              onSelect={(fornec) => setFiltros((p) => ({ ...p, fornec }))}
            />
          )}
        </div>
      </section>

      {/* Lowest Margin SKUs */}
      <section className="lakan-card">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 px-4 py-3 sm:px-5 dark:border-white/[0.07]">
          <h2 className="font-display text-sm font-semibold tracking-tight text-slate-900 dark:text-white">
            Menores Margens do Recorte
          </h2>
          <span className="text-xs text-slate-400">Top 8 itens</span>
        </div>

        <div className="overflow-x-auto rounded-b-xl">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200/80 bg-slate-50/80 text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:border-white/[0.07] dark:bg-surface-950/60 dark:text-slate-400">
                <th className="whitespace-nowrap px-4 py-2.5">Código</th>
                <th className="px-4 py-2.5">Produto</th>
                <th className="px-4 py-2.5">Departamento / Grupo</th>
                <th className="whitespace-nowrap px-4 py-2.5 text-right">Custo</th>
                <th className="whitespace-nowrap px-4 py-2.5 text-right">Venda</th>
                <th className="whitespace-nowrap px-4 py-2.5 text-right">Margem</th>
                <th className="whitespace-nowrap px-4 py-2.5">Últ. Compra</th>
                {onOpenInCatalog && <th className="whitespace-nowrap px-4 py-2.5 text-right" />}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-white/[0.05]">
              {(dashboard?.alertas_margem ?? []).length === 0 ? (
                <tr>
                  <td
                    colSpan={onOpenInCatalog ? 8 : 7}
                    className="px-4 py-8 text-center text-xs text-slate-400"
                  >
                    Nenhum registro encontrado.
                  </td>
                </tr>
              ) : (
                (dashboard?.alertas_margem ?? []).map((item) => (
                  <tr
                    key={item.codigo}
                    className="transition hover:bg-slate-50/80 dark:hover:bg-white/[0.02]"
                  >
                    <td className="whitespace-nowrap px-4 py-2.5 font-mono text-xs text-slate-600 dark:text-slate-300">
                      {item.codigo}
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="max-w-xs truncate font-medium text-slate-900 dark:text-slate-100">
                        {item.descricao}
                      </div>
                      <div className="text-[11px] text-slate-400">{item.marca || 'Sem Marca'}</div>
                    </td>
                    <td className="px-4 py-2.5 text-xs text-slate-500 dark:text-slate-400">
                      <div className="truncate">{item.dpto || '—'}</div>
                      <div className="truncate text-[11px] opacity-75">{item.grupo || '—'}</div>
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {formatCurrency(item.custo_empresa)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-right font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                      {formatCurrency(item.pr_venda)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-right">
                      <MarginBadge margem={item.margem} />
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 font-mono text-xs text-slate-500 dark:text-slate-400">
                      {formatDateBR(item.ult_comp)}
                    </td>
                    {onOpenInCatalog && (
                      <td className="whitespace-nowrap px-4 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => onOpenInCatalog({}, String(item.codigo))}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 dark:border-white/[0.1] dark:text-slate-300 dark:hover:bg-white/[0.06] dark:hover:text-white"
                        >
                          Ver
                          <ArrowUpRight className="h-3 w-3" />
                        </button>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Import History */}
      <section className="lakan-card">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 px-4 py-3 sm:px-5 dark:border-white/[0.07]">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="h-4 w-4 text-slate-400" />
            <h2 className="font-display text-sm font-semibold tracking-tight text-slate-900 dark:text-white">
              Histórico de Importações
            </h2>
          </div>
          <span className="text-xs text-slate-400">{logs.length} registros</span>
        </div>

        <div className="overflow-x-auto rounded-b-xl">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200/80 bg-slate-50/80 text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:border-white/[0.07] dark:bg-surface-950/60 dark:text-slate-400">
                <th className="whitespace-nowrap px-4 py-2.5">Data / Hora</th>
                <th className="px-4 py-2.5">Arquivo</th>
                <th className="whitespace-nowrap px-4 py-2.5 text-right">Lidos</th>
                <th className="whitespace-nowrap px-4 py-2.5 text-right">Importados</th>
                <th className="whitespace-nowrap px-4 py-2.5 text-right">Erros</th>
                <th className="whitespace-nowrap px-4 py-2.5 text-right">Tempo</th>
                <th className="whitespace-nowrap px-4 py-2.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-white/[0.05]">
              {logs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-xs text-slate-400">
                    Nenhuma importação registrada.
                  </td>
                </tr>
              ) : (
                logs.map((log) => (
                  <tr key={log.id} className="transition hover:bg-slate-50/60 dark:hover:bg-white/[0.02]">
                    <td className="whitespace-nowrap px-4 py-2.5 font-mono text-xs text-slate-600 dark:text-slate-300">
                      {formatDateTimeBR(log.executado_em)}
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="font-mono text-xs font-medium text-slate-900 dark:text-slate-100">
                        {log.arquivo}
                      </div>
                      <div className="text-[11px] text-slate-400">{log.aba || '—'}</div>
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-right font-mono tabular-nums">
                      {formatNumber(log.total_lido)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-right font-mono font-semibold text-emerald-600 tabular-nums dark:text-emerald-400">
                      {formatNumber(log.total_enviado)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-right font-mono text-rose-600 tabular-nums dark:text-rose-400">
                      {formatNumber(log.total_erros)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-right font-mono text-slate-500 tabular-nums">
                      {log.duracao_segundos !== null ? `${log.duracao_segundos}s` : '—'}
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5">
                      <span
                        className={`inline-flex rounded px-2 py-0.5 text-[10px] font-semibold uppercase ${
                          log.status === 'sucesso'
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                            : log.status === 'parcial'
                              ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                              : 'bg-rose-500/15 text-rose-700 dark:text-rose-400'
                        }`}
                      >
                        {log.status}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

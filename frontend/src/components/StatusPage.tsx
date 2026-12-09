import { useCallback, useEffect, useRef, useState } from 'react';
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
  Tag,
  TrendingDown,
  Upload,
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
import {
  ClearFiltersButton,
  FilterBar,
  FilterPill,
  Segmented,
  type FilterOption,
} from './FilterControls';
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

const SITUACAO_OPTIONS: FilterOption[] = [
  { value: 'ativos', label: 'Ativos' },
  { value: 'sem_compra', label: 'Sem compra' },
  { value: 'sem_compra_90d', label: '> 90d s/ compra' },
  { value: 'sem_preco', label: 'Sem preço' },
];

const MARGEM_OPTIONS: FilterOption[] = [
  { value: 'negativa', label: 'Negativa (< 0%)' },
  { value: 'baixa', label: 'Baixa (0–15%)' },
  { value: 'saudavel', label: 'Saudável (15–30%)' },
  { value: 'alta', label: 'Alta (> 30%)' },
  { value: 'sem_margem', label: 'Sem margem' },
];

const UNIDADE_OPTIONS: Array<{ value: UnidadeFiltroDashboard; label: string }> = [
  { value: 'todas', label: 'Todas' },
  { value: 'UN', label: 'UN' },
  { value: 'KG', label: 'KG' },
];

const EAN_OPTIONS: Array<{ value: EanFiltroDashboard; label: string }> = [
  { value: 'todos', label: 'EAN: Todos' },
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

const toOptions = (list: string[] | undefined): FilterOption[] =>
  (list ?? []).map((v) => ({ value: v, label: v }));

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
                      <span>• Méd. {formatCurrency(item.preco_medio)}</span>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2.5">
                <MarginBadge margem={item.margem_media} />
                <div className="min-w-[60px] text-right">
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

  const hasAnyFilter = Boolean(
    filtros.dpto ||
      filtros.grupo ||
      filtros.subgrupo ||
      filtros.marca ||
      filtros.fornec ||
      filtros.statusClassif ||
      filtros.unidade !== 'todas' ||
      filtros.situacao !== 'todos' ||
      filtros.eanFiltro !== 'todos' ||
      filtros.faixaMargem !== 'todas'
  );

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
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition hover:bg-slate-50 dark:border-white/[0.1] dark:bg-surface-900 dark:text-slate-200 dark:hover:bg-surface-800"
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
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition hover:bg-slate-50 dark:border-white/[0.1] dark:bg-surface-900 dark:text-slate-200 dark:hover:bg-surface-800"
            >
              Abrir no Catálogo
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          )}

          <button
            type="button"
            onClick={() => void loadData(filtros, true)}
            disabled={loading}
            className="inline-flex h-8 items-center gap-1.5 rounded-md bg-slate-900 px-3 text-xs font-medium text-white transition hover:bg-slate-800 disabled:opacity-50 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200"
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
                Selecione a planilha padronizada para atualizar preços, margens e unidades (UN / KG).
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

      {/* Faceted Filter Toolbar (zero native select misalignment, zero wasted space) */}
      <section className="space-y-2.5">
        <FilterBar>
          <FilterPill
            label="Departamento"
            value={filtros.dpto}
            options={toOptions(opcoes?.dptos)}
            loading={loading && !opcoes}
            onChange={handleDptoChange}
          />
          <FilterPill
            label="Grupo"
            value={filtros.grupo}
            options={toOptions(opcoes?.grupos)}
            loading={loading && !opcoes}
            onChange={handleGrupoChange}
          />
          <FilterPill
            label="Subgrupo"
            value={filtros.subgrupo}
            options={toOptions(opcoes?.subgrupos)}
            loading={loading && !opcoes}
            onChange={handleSubgrupoChange}
          />
          <FilterPill
            label="Marca"
            value={filtros.marca}
            options={toOptions(opcoes?.marcas)}
            allLabel="Todas"
            loading={loading && !opcoes}
            onChange={handleMarcaChange}
          />
          <FilterPill
            label="Fornecedor"
            value={filtros.fornec}
            options={toOptions(opcoes?.fornecedores)}
            loading={loading && !opcoes}
            onChange={(fornec) => setFiltros((p) => ({ ...p, fornec }))}
          />
          <FilterPill
            label="Classificação"
            value={filtros.statusClassif}
            options={toOptions(opcoes?.status_classifs)}
            allLabel="Todas"
            loading={loading && !opcoes}
            onChange={(statusClassif) => setFiltros((p) => ({ ...p, statusClassif }))}
          />
        </FilterBar>

        <FilterBar>
          <FilterPill
            label="Situação"
            value={filtros.situacao === 'todos' ? '' : filtros.situacao}
            options={SITUACAO_OPTIONS}
            searchable={false}
            onChange={(v) =>
              setFiltros((p) => ({ ...p, situacao: (v || 'todos') as SituacaoDashboard }))
            }
          />
          <FilterPill
            label="Margem"
            value={filtros.faixaMargem === 'todas' ? '' : filtros.faixaMargem}
            options={MARGEM_OPTIONS}
            allLabel="Todas"
            searchable={false}
            onChange={(v) =>
              setFiltros((p) => ({ ...p, faixaMargem: (v || 'todas') as FaixaMargemDashboard }))
            }
          />
          <span className="mx-0.5 hidden h-5 w-px bg-slate-200 sm:block dark:bg-white/[0.1]" />
          <Segmented
            value={filtros.unidade}
            options={UNIDADE_OPTIONS}
            onChange={(unidade) => setFiltros((p) => ({ ...p, unidade }))}
          />
          <Segmented
            value={filtros.eanFiltro}
            options={EAN_OPTIONS}
            onChange={(eanFiltro) => setFiltros((p) => ({ ...p, eanFiltro }))}
          />
          <ClearFiltersButton visible={hasAnyFilter} onClick={handleResetFilters} />
        </FilterBar>
      </section>

      {/* Executive KPI Grid (3x2 with uniform heights) */}
      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {/* 1. Total SKUs */}
        <div className="lakan-card flex flex-col justify-between p-4 sm:p-5">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {hasAnyFilter ? 'SKUs no recorte' : 'Total de SKUs'}
              </span>
              <Database className="h-4 w-4 shrink-0 text-slate-400" />
            </div>
            <div className="mt-2 flex items-baseline justify-between gap-2">
              <p className="font-display text-2xl font-bold tracking-tight text-slate-900 tabular-nums sm:text-[28px] dark:text-white">
                {kpis ? formatNumber(kpis.total_skus) : '—'}
              </p>
              {hasAnyFilter && totalBase > 0 && (
                <span className="font-mono text-xs font-medium text-slate-500 tabular-nums dark:text-slate-400">
                  {pctRecorte.toFixed(1).replace('.', ',')}%
                </span>
              )}
            </div>
          </div>
          <div className="mt-3">
            <div className="h-1 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-surface-800">
              <div
                className="h-full rounded-full bg-slate-400 dark:bg-slate-500"
                style={{ width: `${hasAnyFilter ? pctRecorte : 100}%` }}
              />
            </div>
            <p className="mt-1.5 truncate text-xs text-slate-500 dark:text-slate-400">
              {kpis?.skus_unitarios !== undefined && kpis?.skus_pesaveis !== undefined
                ? `${formatNumber(kpis.skus_unitarios)} UN • ${formatNumber(kpis.skus_pesaveis)} KG`
                : '—'}
            </p>
          </div>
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
          className={`flex min-w-0 flex-col justify-between rounded-xl border p-4 text-left transition sm:p-5 ${
            filtros.situacao === 'ativos'
              ? 'border-slate-900 bg-white shadow-card-light dark:border-white/30 dark:bg-surface-850 dark:shadow-card-dark'
              : 'border-slate-200/90 bg-white shadow-card-light hover:border-slate-300 dark:border-white/[0.08] dark:bg-surface-900 dark:shadow-card-dark dark:hover:border-white/[0.16]'
          }`}
        >
          <div>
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
          </div>
          <div className="mt-3">
            <div className="h-1 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-surface-800">
              <div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${pctAtivos}%` }} />
            </div>
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
              Com compra e preço ativo
            </p>
          </div>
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
          className={`flex min-w-0 flex-col justify-between rounded-xl border p-4 text-left transition sm:p-5 ${
            filtros.eanFiltro === 'com_ean'
              ? 'border-slate-900 bg-white shadow-card-light dark:border-white/30 dark:bg-surface-850 dark:shadow-card-dark'
              : 'border-slate-200/90 bg-white shadow-card-light hover:border-slate-300 dark:border-white/[0.08] dark:bg-surface-900 dark:shadow-card-dark dark:hover:border-white/[0.16]'
          }`}
        >
          <div>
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
          </div>
          <div className="mt-3">
            <div className="h-1 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-surface-800">
              <div className="h-full rounded-full bg-sky-500 transition-all" style={{ width: `${pctEan}%` }} />
            </div>
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
              Com código de barras cadastrado
            </p>
          </div>
        </button>

        {/* 4. Margem Média */}
        <div className="lakan-card flex flex-col justify-between p-4 sm:p-5">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Margem média
              </span>
              <Percent className="h-4 w-4 shrink-0 text-slate-400" />
            </div>
            <p className="mt-2 font-display text-2xl font-bold tracking-tight text-slate-900 tabular-nums sm:text-[28px] dark:text-white">
              {kpis ? formatPercent(kpis.margem_media) : '—'}
            </p>
          </div>
          <div className="mt-3">
            <div className="h-1 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-surface-800">
              <div
                className="h-full rounded-full bg-emerald-500"
                style={{ width: `${Math.max(0, Math.min(100, kpis?.margem_media ?? 0))}%` }}
              />
            </div>
            <p className="mt-1.5 truncate text-xs text-slate-500 dark:text-slate-400">
              Venda {formatCurrency(kpis?.preco_medio)} • Custo {formatCurrency(kpis?.custo_medio)}
            </p>
          </div>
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
          className={`flex min-w-0 flex-col justify-between rounded-xl border p-4 text-left transition sm:p-5 ${
            filtros.situacao === 'sem_compra'
              ? 'border-slate-900 bg-white shadow-card-light dark:border-white/30 dark:bg-surface-850 dark:shadow-card-dark'
              : 'border-slate-200/90 bg-white shadow-card-light hover:border-slate-300 dark:border-white/[0.08] dark:bg-surface-900 dark:shadow-card-dark dark:hover:border-white/[0.16]'
          }`}
        >
          <div>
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
          </div>
          <div className="mt-3">
            <div className="h-1 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-surface-800">
              <div className="h-full rounded-full bg-amber-500 transition-all" style={{ width: `${pctSemCompra}%` }} />
            </div>
            <p className="mt-1.5 truncate text-xs text-slate-500 dark:text-slate-400">
              {kpis ? `${formatNumber(kpis.skus_compra_antiga_90d)} sem compra há > 90 dias` : '—'}
            </p>
          </div>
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
          className={`flex min-w-0 flex-col justify-between rounded-xl border p-4 text-left transition sm:p-5 ${
            filtros.faixaMargem === 'baixa' || filtros.faixaMargem === 'negativa'
              ? 'border-slate-900 bg-white shadow-card-light dark:border-white/30 dark:bg-surface-850 dark:shadow-card-dark'
              : 'border-slate-200/90 bg-white shadow-card-light hover:border-slate-300 dark:border-white/[0.08] dark:bg-surface-900 dark:shadow-card-dark dark:hover:border-white/[0.16]'
          }`}
        >
          <div>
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
          </div>
          <div className="mt-3">
            <div className="h-1 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-surface-800">
              <div className="h-full rounded-full bg-rose-500 transition-all" style={{ width: `${pctMargemCritica}%` }} />
            </div>
            <p className="mt-1.5 truncate text-xs text-slate-500 dark:text-slate-400">
              Itens para revisão de preço ou custo
            </p>
          </div>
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

        <div className="flex h-3 w-full gap-0.5 overflow-hidden rounded-full bg-slate-100 dark:bg-surface-800">
          {(dashboard?.distribuicao_margem ?? []).map((bucket) => {
            if (bucket.quantidade <= 0) return null;
            const pct = calcPct(bucket.quantidade, totalRecorte);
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
                className={`h-full min-w-[12px] transition-opacity hover:opacity-85 ${meta.bar}`}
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
        <div className="lakan-card p-4 sm:p-5">
          <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-sm font-semibold tracking-tight text-slate-900 dark:text-white">
              Hierarquia Comercial
            </h2>

            <Segmented
              value={hierarchyTab}
              options={[
                { value: 'dpto', label: 'Deptos' },
                { value: 'grupo', label: 'Grupos' },
                { value: 'subgrupo', label: 'Subgrupos' },
              ]}
              onChange={setHierarchyTab}
            />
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

        <div className="lakan-card p-4 sm:p-5">
          <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-sm font-semibold tracking-tight text-slate-900 dark:text-white">
              Marcas e Fornecedores
            </h2>

            <Segmented
              value={brandTab}
              options={[
                { value: 'marca', label: 'Marcas' },
                { value: 'fornec', label: 'Fornecedores' },
              ]}
              onChange={setBrandTab}
            />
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

      {/* Lowest Margin SKUs (fixed table widths — zero horizontal clipping at 1280px) */}
      <section className="lakan-card">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 px-4 py-3 sm:px-5 dark:border-white/[0.07]">
          <h2 className="font-display text-sm font-semibold tracking-tight text-slate-900 dark:text-white">
            Menores Margens do Recorte
          </h2>
          <span className="text-xs text-slate-400">Top 8 itens</span>
        </div>

        <div className="overflow-x-auto rounded-b-xl">
          <table className="w-full table-fixed border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200/80 bg-slate-50/80 text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:border-white/[0.07] dark:bg-surface-950/60 dark:text-slate-400">
                <th className="w-[78px] px-3 py-2.5">Código</th>
                <th className="px-3 py-2.5">Produto</th>
                <th className="hidden w-[150px] px-3 py-2.5 md:table-cell">Depto / Grupo</th>
                <th className="hidden w-[98px] px-3 py-2.5 text-right sm:table-cell">Custo</th>
                <th className="w-[90px] px-3 py-2.5 text-right">Venda</th>
                <th className="w-[82px] px-3 py-2.5 text-right">Margem</th>
                <th className="hidden w-[108px] whitespace-nowrap px-3 py-2.5 xl:table-cell">Últ. Compra</th>
                {onOpenInCatalog && <th className="w-[62px] px-3 py-2.5 text-right" />}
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
                    <td className="truncate px-3 py-2.5 font-mono text-xs text-slate-600 dark:text-slate-300">
                      {item.codigo}
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="truncate font-medium text-slate-900 dark:text-slate-100">
                        {item.descricao}
                      </div>
                      <div className="truncate text-[11px] text-slate-400">
                        {item.marca || 'Sem Marca'}
                      </div>
                    </td>
                    <td className="hidden px-3 py-2.5 text-xs text-slate-500 md:table-cell dark:text-slate-400">
                      <div className="truncate">{item.dpto || '—'}</div>
                      <div className="truncate text-[11px] opacity-75">{item.grupo || '—'}</div>
                    </td>
                    <td className="hidden whitespace-nowrap px-3 py-2.5 text-right font-mono tabular-nums text-slate-500 sm:table-cell dark:text-slate-400">
                      {formatCurrency(item.custo_empresa)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                      {formatCurrency(item.pr_venda)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right">
                      <MarginBadge margem={item.margem} />
                    </td>
                    <td className="hidden whitespace-nowrap px-3 py-2.5 font-mono text-xs text-slate-500 xl:table-cell dark:text-slate-400">
                      {formatDateBR(item.ult_comp)}
                    </td>
                    {onOpenInCatalog && (
                      <td className="whitespace-nowrap px-3 py-2.5 text-right">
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

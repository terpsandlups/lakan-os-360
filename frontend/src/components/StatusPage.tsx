import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  BarChart3,
  Barcode,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Database,
  FileArchive,
  FileSpreadsheet,
  Filter,
  FolderTree,
  Layers,
  Loader2,
  Percent,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  Tag,
  Terminal,
  TrendingDown,
  Upload,
  X,
  Zap,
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
};

const SITUACAO_OPTIONS: Array<{ value: SituacaoDashboard; label: string }> = [
  { value: 'todos', label: 'Todos' },
  { value: 'ativos', label: 'Ativos' },
  { value: 'sem_compra', label: 'Sem Compra' },
  { value: 'sem_compra_90d', label: '> 90d s/ compra' },
  { value: 'sem_preco', label: 'Preço R$ 0' },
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
    activeBg: 'border-rose-500/60 bg-rose-500/12 dark:bg-rose-500/15',
    text: 'text-rose-600 dark:text-rose-400',
    shortLabel: 'Negativa (<0%)',
  },
  baixa: {
    bar: 'bg-amber-500',
    dot: 'bg-amber-500',
    activeBg: 'border-amber-500/60 bg-amber-500/12 dark:bg-amber-500/15',
    text: 'text-amber-600 dark:text-amber-400',
    shortLabel: 'Baixa (0–15%)',
  },
  saudavel: {
    bar: 'bg-emerald-500',
    dot: 'bg-emerald-500',
    activeBg: 'border-emerald-500/60 bg-emerald-500/12 dark:bg-emerald-500/15',
    text: 'text-emerald-600 dark:text-emerald-400',
    shortLabel: 'Saudável (15–30%)',
  },
  alta: {
    bar: 'bg-sky-500',
    dot: 'bg-sky-500',
    activeBg: 'border-sky-500/60 bg-sky-500/12 dark:bg-sky-500/15',
    text: 'text-sky-600 dark:text-sky-400',
    shortLabel: 'Alta (>30%)',
  },
  sem_margem: {
    bar: 'bg-slate-400 dark:bg-slate-600',
    dot: 'bg-slate-400 dark:bg-slate-500',
    activeBg: 'border-slate-500/60 bg-slate-500/12 dark:bg-slate-500/15',
    text: 'text-slate-600 dark:text-slate-400',
    shortLabel: 'Sem Margem',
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
      <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200/80 py-10 text-center text-xs text-slate-400 dark:border-slate-800/80">
        <BarChart3 className="mb-2.5 h-7 w-7 opacity-40" />
        <p className="max-w-xs leading-relaxed">{emptyText}</p>
      </div>
    );
  }

  const maxSkus = Math.max(...items.map((i) => i.total_skus), 1);

  return (
    <div className="space-y-2.5">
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
            className={`group w-full min-w-0 rounded-xl border p-3 text-left transition ${
              isSelected
                ? 'border-emerald-500/60 bg-emerald-500/10 dark:bg-emerald-500/15'
                : 'border-slate-200/80 bg-slate-50/50 hover:border-slate-300 hover:bg-slate-50 dark:border-slate-800/90 dark:bg-surface-950/50 dark:hover:border-slate-700 dark:hover:bg-surface-850/80'
            } ${isPlaceholder ? 'cursor-default opacity-80' : 'cursor-pointer'}`}
          >
            <div className="flex min-w-0 items-center justify-between gap-3">
              <div className="flex min-w-0 flex-1 items-center gap-2.5">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-slate-200/80 font-mono text-[11px] font-bold text-slate-600 dark:bg-surface-800 dark:text-slate-300">
                  {index + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <span className="truncate text-[13px] font-semibold text-slate-900 dark:text-white">
                      {item.nome}
                    </span>
                    {isSelected && (
                      <span className="shrink-0 rounded-md bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-bold uppercase text-emerald-700 dark:text-emerald-300">
                        Filtrado
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                    {parentLabel && <span className="truncate">{parentLabel}</span>}
                    <span>{formatNumber(item.skus_ativos)} ativos</span>
                    {item.preco_medio !== null && (
                      <span>• Méd: {formatCurrency(item.preco_medio)}</span>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2.5">
                <MarginBadge margem={item.margem_media} />
                <div className="min-w-[68px] text-right">
                  <div className="font-mono text-xs font-bold text-slate-900 tabular-nums dark:text-white">
                    {formatNumber(item.total_skus)}
                  </div>
                  <div className="font-mono text-[11px] text-slate-400 tabular-nums">
                    {sharePct.toFixed(1).replace('.', ',')}%
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200/75 dark:bg-surface-800">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  isSelected ? 'bg-emerald-500' : accentClass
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
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [logs, setLogs] = useState<CargaLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Interactive tabs for breakdown panels
  const [hierarchyTab, setHierarchyTab] = useState<'dpto' | 'grupo' | 'subgrupo'>('dpto');
  const [brandTab, setBrandTab] = useState<'marca' | 'fornec'>('marca');
  const [showImporter, setShowImporter] = useState(true);
  const [showCliRef, setShowCliRef] = useState(false);

  // Importer state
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
        setLatencyMs(dashRes.latencyMs);
        if (logsRes) setLogs(logsRes);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Erro ao carregar dashboard do catálogo.');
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
      tags.push({
        key: 'dpto',
        label: `Depto: ${filtros.dpto}`,
        clear: () => handleDptoChange(''),
      });
    }
    if (filtros.grupo) {
      tags.push({
        key: 'grupo',
        label: `Grupo: ${filtros.grupo}`,
        clear: () => handleGrupoChange(''),
      });
    }
    if (filtros.subgrupo) {
      tags.push({
        key: 'subgrupo',
        label: `Subgrupo: ${filtros.subgrupo}`,
        clear: () => handleSubgrupoChange(''),
      });
    }
    if (filtros.marca) {
      tags.push({
        key: 'marca',
        label: `Marca: ${filtros.marca}`,
        clear: () => handleMarcaChange(''),
      });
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
    setImportProgress({ phase: 'lendo', percent: 5, message: `Preparando ${file.name}...` });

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
        `Importação concluída: ${result.totalEnviado.toLocaleString('pt-BR')} SKUs processados de "${result.arquivo}" em ${result.duracaoSegundos}s.`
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
    <div className="min-w-0 space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-display text-xl font-bold tracking-tight text-slate-900 sm:text-2xl dark:text-white">
              Dashboard Analítico &amp; Saúde do Catálogo
            </h1>
            {latencyMs !== null && !loading && (
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                <Zap className="h-3 w-3" />
                {latencyMs} ms
              </span>
            )}
          </div>
          <p className="mt-1 text-xs leading-relaxed text-slate-500 sm:text-[13px] dark:text-slate-400">
            Visão executiva de <code className="font-mono text-slate-700 dark:text-slate-300">cad_produtos</code> com
            filtros em cascata por departamento, grupo, subgrupo, marca, fornecedor e margem comercial.
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {!isEmptyBase && (
            <button
              type="button"
              onClick={() => setShowImporter((v) => !v)}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3.5 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-500/20 dark:text-emerald-400"
            >
              <Upload className="h-3.5 w-3.5" />
              {showImporter ? 'Ocultar Carga' : 'Importar Planilha'}
            </button>
          )}

          {onOpenInCatalog && totalRecorte > 0 && (
            <button
              type="button"
              onClick={() =>
                onOpenInCatalog({
                  dpto: filtros.dpto,
                  grupo: filtros.grupo,
                  subgrupo: filtros.subgrupo,
                  marca: filtros.marca,
                  apenasAtivos: filtros.situacao === 'ativos',
                })
              }
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200/90 bg-white px-3.5 text-xs font-semibold text-slate-700 shadow-sm transition hover:border-emerald-500/50 hover:text-emerald-700 dark:border-slate-800 dark:bg-surface-900 dark:text-slate-200 dark:hover:text-emerald-400"
            >
              Ver no Catálogo
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          )}

          <button
            type="button"
            onClick={() => void loadData(filtros, true)}
            disabled={loading}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200/90 bg-white px-3.5 text-xs font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 disabled:opacity-50 dark:border-slate-800 dark:bg-surface-900 dark:text-slate-200 dark:hover:bg-surface-800"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Atualizar
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-2xl border border-rose-500/35 bg-rose-50 p-4 text-xs font-medium text-rose-700 dark:bg-rose-500/10 dark:text-rose-300">
          {error}
        </div>
      )}

      {/* Browser ZIP / XLSX Importer */}
      {importerVisible && (
        <div className="min-w-0 rounded-2xl border border-emerald-500/35 bg-gradient-to-br from-white via-white to-emerald-50/40 p-5 shadow-card-light dark:from-surface-900 dark:via-surface-900 dark:to-emerald-950/20 dark:shadow-card-dark">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-start gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-600 ring-1 ring-inset ring-emerald-500/25 dark:text-emerald-400">
                <FileArchive className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                  Importar Catálogo (.ZIP ou .XLSX)
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                  Selecione o arquivo <code className="font-mono text-slate-700 dark:text-slate-300">.zip</code> ou a
                  planilha{' '}
                  <code className="font-mono text-slate-700 dark:text-slate-300">
                    cadastro_padronizado_varejo-v2.xlsx
                  </code>{' '}
                  (aba <strong className="text-slate-700 dark:text-slate-200">Cadastro Padronizado</strong>) para
                  carregar em lotes de 1.000 SKUs direto pelo navegador.
                </p>
              </div>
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
                className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 text-xs font-semibold text-white shadow-sm shadow-emerald-600/25 transition hover:bg-emerald-500 disabled:opacity-50 sm:w-auto"
              >
                {importing ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Importando...
                  </>
                ) : (
                  <>
                    <Upload className="h-4 w-4" />
                    Selecionar .ZIP ou .XLSX
                  </>
                )}
              </button>
            </div>
          </div>

          {importing && importProgress && (
            <div className="mt-4 space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="truncate font-medium text-emerald-700 dark:text-emerald-400">
                  {importProgress.message}
                </span>
                <span className="shrink-0 font-mono font-bold text-slate-600 tabular-nums dark:text-slate-300">
                  {importProgress.percent}%
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200/80 dark:bg-surface-800">
                <div
                  className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                  style={{ width: `${importProgress.percent}%` }}
                />
              </div>
            </div>
          )}

          {importSuccessMsg && (
            <div className="mt-3.5 flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs font-medium text-emerald-800 dark:text-emerald-300">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{importSuccessMsg}</span>
            </div>
          )}

          {importError && (
            <div className="mt-3.5 flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-300">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>{importError}</span>
            </div>
          )}
        </div>
      )}

      {/* Analytical Filters Panel */}
      <section className="lakan-card p-4 sm:p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="h-4 w-4 text-emerald-500" />
            <h2 className="font-display text-sm font-semibold tracking-tight text-slate-800 dark:text-slate-100">
              Filtros Analíticos em Cascata
            </h2>
            {activeFilterTags.length > 0 && (
              <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 font-mono text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                {activeFilterTags.length} {activeFilterTags.length === 1 ? 'ativo' : 'ativos'}
              </span>
            )}
          </div>

          <button
            type="button"
            disabled={activeFilterTags.length === 0}
            onClick={handleResetFilters}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200/90 bg-slate-50 px-3 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700/80 dark:bg-surface-850 dark:text-slate-300 dark:hover:bg-surface-800"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Limpar Filtros
          </button>
        </div>

        {/* Row 1: Cascading Hierarchy & Origin Selects (every child has min-w-0 to prevent border clipping!) */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          <div className="min-w-0">
            <label className="mb-1.5 flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              <Filter className="h-3 w-3 shrink-0" />
              <span className="truncate">Departamento</span>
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
            <label className="mb-1.5 block truncate text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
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
            <label className="mb-1.5 block truncate text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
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
            <label className="mb-1.5 block truncate text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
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
            <label className="mb-1.5 block truncate text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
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
            <label className="mb-1.5 block truncate text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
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

        {/* Row 2: Quick Segmented Filters */}
        <div className="mt-4 grid grid-cols-1 gap-4 border-t border-slate-200/70 pt-4 lg:grid-cols-12 dark:border-slate-800/80">
          <div className="min-w-0 lg:col-span-5">
            <span className="mb-2 block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Situação Operacional
            </span>
            <div className="flex flex-wrap gap-1.5">
              {SITUACAO_OPTIONS.map((opt) => {
                const active = filtros.situacao === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setFiltros((p) => ({ ...p, situacao: opt.value }))}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                      active
                        ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        : 'border-slate-200/90 bg-slate-50/70 text-slate-600 hover:bg-slate-100 dark:border-slate-700/80 dark:bg-surface-950 dark:text-slate-300 dark:hover:bg-surface-800'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="min-w-0 lg:col-span-3">
            <span className="mb-2 block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Código de Barras (EAN)
            </span>
            <div className="flex flex-wrap gap-1.5">
              {EAN_OPTIONS.map((opt) => {
                const active = filtros.eanFiltro === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setFiltros((p) => ({ ...p, eanFiltro: opt.value }))}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                      active
                        ? 'border-sky-500/50 bg-sky-500/15 text-sky-700 dark:text-sky-300'
                        : 'border-slate-200/90 bg-slate-50/70 text-slate-600 hover:bg-slate-100 dark:border-slate-700/80 dark:bg-surface-950 dark:text-slate-300 dark:hover:bg-surface-800'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="min-w-0 lg:col-span-4">
            <label className="mb-2 block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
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
              <option value="todas">Todas as faixas</option>
              <option value="negativa">Negativa (&lt; 0%)</option>
              <option value="baixa">Baixa (0% a 15%)</option>
              <option value="saudavel">Saudável (15% a 30%)</option>
              <option value="alta">Alta (&gt; 30%)</option>
              <option value="sem_margem">Sem margem / Preço R$ 0</option>
            </select>
          </div>
        </div>

        {/* Active Filter Chips */}
        {activeFilterTags.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-200/70 pt-3 dark:border-slate-800/80">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Recorte ativo:
            </span>
            {activeFilterTags.map((tag) => (
              <button
                key={tag.key}
                type="button"
                onClick={tag.clear}
                className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-500/20 dark:text-emerald-300"
              >
                <span className="truncate">{tag.label}</span>
                <X className="h-3.5 w-3.5 shrink-0" />
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Executive KPI Bento Grid (3x2 balanced grid — never cramped on medium screens) */}
      <section className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
        {/* 1. Total SKUs */}
        <div className="lakan-card p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {activeFilterTags.length > 0 ? 'SKUs no Recorte' : 'Total de SKUs'}
            </span>
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500/12 text-emerald-600 dark:text-emerald-400">
              <Database className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-3 font-display text-3xl font-bold tracking-tight text-slate-900 tabular-nums dark:text-white">
            {kpis ? formatNumber(kpis.total_skus) : '—'}
          </p>
          <p className="mt-1.5 truncate text-xs text-slate-500 dark:text-slate-400">
            {activeFilterTags.length > 0 && totalBase > 0
              ? `${pctRecorte.toFixed(1).replace('.', ',')}% de ${formatNumber(totalBase)} na base`
              : kpis
                ? `${formatNumber(kpis.total_dptos)} departamentos • ${formatNumber(kpis.total_grupos)} grupos`
                : 'Aguardando dados'}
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
          className={`min-w-0 rounded-2xl border p-5 text-left transition ${
            filtros.situacao === 'ativos'
              ? 'border-emerald-500/60 bg-emerald-500/10 shadow-card-light dark:bg-emerald-500/15 dark:shadow-card-dark'
              : 'border-slate-200/90 bg-white shadow-card-light hover:border-emerald-500/45 dark:border-slate-800/90 dark:bg-surface-900 dark:shadow-card-dark dark:hover:border-emerald-500/45'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              SKUs Ativos
            </span>
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500/12 text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline justify-between gap-2">
            <p className="font-display text-3xl font-bold tracking-tight text-emerald-600 tabular-nums dark:text-emerald-400">
              {kpis ? formatNumber(kpis.skus_ativos) : '—'}
            </p>
            <span className="font-mono text-xs font-semibold text-emerald-600/80 tabular-nums dark:text-emerald-400/90">
              {pctAtivos.toFixed(1).replace('.', ',')}%
            </span>
          </div>
          <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-surface-800">
            <div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${pctAtivos}%` }} />
          </div>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            Com última compra e preço ativo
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
          className={`min-w-0 rounded-2xl border p-5 text-left transition ${
            filtros.eanFiltro === 'com_ean'
              ? 'border-sky-500/60 bg-sky-500/10 shadow-card-light dark:bg-sky-500/15 dark:shadow-card-dark'
              : 'border-slate-200/90 bg-white shadow-card-light hover:border-sky-500/45 dark:border-slate-800/90 dark:bg-surface-900 dark:shadow-card-dark dark:hover:border-sky-500/45'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Cobertura EAN
            </span>
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-sky-500/12 text-sky-600 dark:text-sky-400">
              <Barcode className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline justify-between gap-2">
            <p className="font-display text-3xl font-bold tracking-tight text-slate-900 tabular-nums dark:text-white">
              {kpis ? formatNumber(kpis.skus_com_ean) : '—'}
            </p>
            <span className="font-mono text-xs font-semibold text-sky-600 tabular-nums dark:text-sky-400">
              {pctEan.toFixed(1).replace('.', ',')}%
            </span>
          </div>
          <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-surface-800">
            <div className="h-full rounded-full bg-sky-500 transition-all" style={{ width: `${pctEan}%` }} />
          </div>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            Prontos para leitura por câmera
          </p>
        </button>

        {/* 4. Margem Média & Preços */}
        <div className="lakan-card p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Margem Média
            </span>
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500/12 text-emerald-600 dark:text-emerald-400">
              <Percent className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-3 font-display text-3xl font-bold tracking-tight text-slate-900 tabular-nums dark:text-white">
            {kpis ? formatPercent(kpis.margem_media) : '—'}
          </p>
          <p className="mt-1.5 truncate text-xs text-slate-500 dark:text-slate-400">
            Venda: <strong className="font-mono text-slate-700 dark:text-slate-200">{formatCurrency(kpis?.preco_medio)}</strong>{' '}
            • Custo: <strong className="font-mono text-slate-700 dark:text-slate-200">{formatCurrency(kpis?.custo_medio)}</strong>
          </p>
        </div>

        {/* 5. Sem Compra / Parados */}
        <button
          type="button"
          onClick={() =>
            setFiltros((p) => ({
              ...p,
              situacao: p.situacao === 'sem_compra' ? 'todos' : 'sem_compra',
            }))
          }
          className={`min-w-0 rounded-2xl border p-5 text-left transition ${
            filtros.situacao === 'sem_compra'
              ? 'border-amber-500/60 bg-amber-500/10 shadow-card-light dark:bg-amber-500/15 dark:shadow-card-dark'
              : 'border-slate-200/90 bg-white shadow-card-light hover:border-amber-500/45 dark:border-slate-800/90 dark:bg-surface-900 dark:shadow-card-dark dark:hover:border-amber-500/45'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Sem Compra
            </span>
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-500/12 text-amber-600 dark:text-amber-400">
              <AlertTriangle className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline justify-between gap-2">
            <p className="font-display text-3xl font-bold tracking-tight text-amber-600 tabular-nums dark:text-amber-400">
              {kpis ? formatNumber(kpis.skus_sem_compra) : '—'}
            </p>
            <span className="font-mono text-xs font-semibold text-amber-600/80 tabular-nums dark:text-amber-400/90">
              {pctSemCompra.toFixed(1).replace('.', ',')}%
            </span>
          </div>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            Sem data de compra •{' '}
            <span className="font-mono font-semibold text-slate-700 dark:text-slate-300">
              {kpis ? formatNumber(kpis.skus_compra_antiga_90d) : '0'}
            </span>{' '}
            &gt; 90 dias
          </p>
        </button>

        {/* 6. Margem Crítica (<15%) */}
        <button
          type="button"
          onClick={() =>
            setFiltros((p) => ({
              ...p,
              faixaMargem: p.faixaMargem === 'baixa' ? 'todas' : 'baixa',
            }))
          }
          className={`min-w-0 rounded-2xl border p-5 text-left transition ${
            filtros.faixaMargem === 'baixa' || filtros.faixaMargem === 'negativa'
              ? 'border-rose-500/60 bg-rose-500/10 shadow-card-light dark:bg-rose-500/15 dark:shadow-card-dark'
              : 'border-slate-200/90 bg-white shadow-card-light hover:border-rose-500/45 dark:border-slate-800/90 dark:bg-surface-900 dark:shadow-card-dark dark:hover:border-rose-500/45'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Margem Crítica (&lt; 15%)
            </span>
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-rose-500/12 text-rose-600 dark:text-rose-400">
              <TrendingDown className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline justify-between gap-2">
            <p className="font-display text-3xl font-bold tracking-tight text-rose-600 tabular-nums dark:text-rose-400">
              {kpis ? formatNumber(kpis.skus_margem_critica) : '—'}
            </p>
            <span className="font-mono text-xs font-semibold text-rose-600/80 tabular-nums dark:text-rose-400/90">
              {pctMargemCritica.toFixed(1).replace('.', ',')}%
            </span>
          </div>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            Itens em atenção comercial / revisão
          </p>
        </button>
      </section>

      {/* Diversity Strip (safe responsive grid: 2 -> 3 -> 5 cols) */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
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
              className="lakan-card flex items-center justify-between gap-2 px-4 py-3"
            >
              <div className="flex min-w-0 items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-400">
                <Icon className="h-4 w-4 shrink-0 text-emerald-500" />
                <span className="truncate">{item.label}</span>
              </div>
              <span className="shrink-0 font-mono text-sm font-bold text-slate-900 tabular-nums dark:text-white">
                {formatNumber(item.value)}
              </span>
            </div>
          );
        })}
      </section>

      {/* Margin Distribution Bar */}
      <section className="lakan-card p-4 sm:p-5">
        <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="font-display text-sm font-semibold tracking-tight text-slate-800 dark:text-slate-100">
              Distribuição por Faixa de Margem Comercial
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Clique em qualquer faixa abaixo para filtrar o dashboard instantaneamente.
            </p>
          </div>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Última compra no recorte:{' '}
            <strong className="font-mono text-slate-700 dark:text-slate-200">
              {kpis?.ultima_compra_recente ? formatDateBR(kpis.ultima_compra_recente) : '—'}
            </strong>
          </span>
        </div>

        {/* Stacked Progress Bar */}
        <div className="flex h-3.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-surface-800">
          {(dashboard?.distribuicao_margem ?? []).map((bucket) => {
            const pct = calcPct(bucket.quantidade, totalRecorte);
            if (pct <= 0) return null;
            const meta = MARGEM_META[bucket.faixa];
            return (
              <button
                key={bucket.faixa}
                type="button"
                title={`${bucket.label}: ${formatNumber(bucket.quantidade)} SKUs (${pct}%)`}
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

        {/* Legend Clickable Cards (safe responsive grid: 2 -> 3 -> 5 cols) */}
        <div className="mt-3.5 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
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
                className={`min-w-0 rounded-xl border p-3 text-left transition ${
                  active
                    ? meta.activeBg
                    : 'border-slate-200/80 bg-slate-50/60 hover:border-slate-300 dark:border-slate-800 dark:bg-surface-950/50 dark:hover:border-slate-700'
                }`}
              >
                <div className="flex min-w-0 items-center gap-1.5">
                  <span className={`h-2 w-2 shrink-0 rounded-full ${meta.dot}`} />
                  <span className="truncate text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                    {meta.shortLabel}
                  </span>
                </div>
                <div className="mt-2 flex items-baseline justify-between gap-2">
                  <span className={`font-mono text-base font-bold tabular-nums ${meta.text}`}>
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

      {/* Interactive Breakdown Charts (2-Column Grid) */}
      <section className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        {/* Left: Hierarchy Ranking */}
        <div className="lakan-card p-4 sm:p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2.5">
            <div className="min-w-0">
              <h2 className="font-display text-sm font-semibold tracking-tight text-slate-800 dark:text-slate-100">
                Ranking por Hierarquia Comercial
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Clique em uma barra para filtrar o dashboard por esse nível.
              </p>
            </div>

            <div className="inline-flex shrink-0 rounded-xl border border-slate-200/90 bg-slate-50 p-1 dark:border-slate-800 dark:bg-surface-950">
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
                  className={`rounded-lg px-3 py-1 text-xs font-semibold transition ${
                    hierarchyTab === tab.id
                      ? 'bg-emerald-600 text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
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
              accentClass="bg-emerald-500/85"
              emptyText="Importe a planilha ou limpe os filtros para visualizar o ranking por Departamento."
              onSelect={handleDptoChange}
            />
          )}

          {hierarchyTab === 'grupo' && (
            <RankingList
              items={dashboard?.top_grupos ?? []}
              totalSkus={totalRecorte}
              activeName={filtros.grupo}
              accentClass="bg-teal-500/85"
              emptyText="Nenhum grupo encontrado para o recorte atual."
              onSelect={handleGrupoChange}
              subtitleKey="dpto"
            />
          )}

          {hierarchyTab === 'subgrupo' && (
            <RankingList
              items={dashboard?.top_subgrupos ?? []}
              totalSkus={totalRecorte}
              activeName={filtros.subgrupo}
              accentClass="bg-cyan-500/85"
              emptyText="Nenhum subgrupo encontrado para o recorte atual."
              onSelect={handleSubgrupoChange}
              subtitleKey="grupo"
            />
          )}
        </div>

        {/* Right: Brands & Suppliers Ranking */}
        <div className="lakan-card p-4 sm:p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2.5">
            <div className="min-w-0">
              <h2 className="font-display text-sm font-semibold tracking-tight text-slate-800 dark:text-slate-100">
                Ranking por Marca &amp; Fornecedor
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Concentração de SKUs, margem média e ticket por marca ou fornecedor.
              </p>
            </div>

            <div className="inline-flex shrink-0 rounded-xl border border-slate-200/90 bg-slate-50 p-1 dark:border-slate-800 dark:bg-surface-950">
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
                  className={`rounded-lg px-3 py-1 text-xs font-semibold transition ${
                    brandTab === tab.id
                      ? 'bg-sky-600 text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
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
              accentClass="bg-sky-500/85"
              emptyText="Importe a planilha ou ajuste os filtros para visualizar o ranking por Marca."
              onSelect={handleMarcaChange}
            />
          )}

          {brandTab === 'fornec' && (
            <RankingList
              items={dashboard?.top_fornecedores ?? []}
              totalSkus={totalRecorte}
              activeName={filtros.fornec}
              accentClass="bg-indigo-500/85"
              emptyText="Nenhum fornecedor encontrado para o recorte atual."
              onSelect={(fornec) => setFiltros((p) => ({ ...p, fornec }))}
            />
          )}
        </div>
      </section>

      {/* Commercial Attention Radar: Lowest Margin SKUs */}
      <section className="lakan-card">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 px-5 py-3.5 dark:border-slate-800/90">
          <div className="flex items-center gap-2">
            <TrendingDown className="h-4 w-4 text-rose-500" />
            <h2 className="font-display text-sm font-semibold tracking-tight text-slate-800 dark:text-slate-100">
              Radar de Atenção Comercial — Menores Margens
            </h2>
          </div>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Top 8 SKUs com menor margem no filtro atual
          </span>
        </div>

        <div className="overflow-x-auto rounded-b-2xl">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200/80 bg-slate-50/90 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800/90 dark:bg-surface-950/60 dark:text-slate-400">
                <th className="whitespace-nowrap px-4 py-3">Código</th>
                <th className="px-4 py-3">Produto / Marca</th>
                <th className="px-4 py-3">Depto / Grupo</th>
                <th className="whitespace-nowrap px-4 py-3 text-right">Custo</th>
                <th className="whitespace-nowrap px-4 py-3 text-right">Pr. Venda</th>
                <th className="whitespace-nowrap px-4 py-3 text-right">Margem</th>
                <th className="whitespace-nowrap px-4 py-3">Últ. Compra</th>
                {onOpenInCatalog && <th className="whitespace-nowrap px-4 py-3 text-right">Ação</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {(dashboard?.alertas_margem ?? []).length === 0 ? (
                <tr>
                  <td
                    colSpan={onOpenInCatalog ? 8 : 7}
                    className="px-5 py-10 text-center text-xs text-slate-400"
                  >
                    {isEmptyBase
                      ? 'Faça a carga da planilha acima para ativar o radar de margens críticas.'
                      : 'Nenhum SKU com preço e margem informados para o recorte atual.'}
                  </td>
                </tr>
              ) : (
                (dashboard?.alertas_margem ?? []).map((item) => (
                  <tr
                    key={item.codigo}
                    className="transition hover:bg-slate-50/80 dark:hover:bg-surface-850/60"
                  >
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-xs font-semibold text-slate-600 dark:text-slate-300">
                      {item.codigo}
                    </td>
                    <td className="px-4 py-3">
                      <div className="max-w-xs truncate font-semibold text-slate-900 dark:text-white">
                        {item.descricao}
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-400">
                        {item.marca || 'Sem Marca'}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400">
                      <div className="truncate">{item.dpto || '—'}</div>
                      <div className="truncate text-[11px] opacity-80">{item.grupo || '—'}</div>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {formatCurrency(item.custo_empresa)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                      {formatCurrency(item.pr_venda)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      <MarginBadge margem={item.margem} />
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-slate-500 dark:text-slate-400">
                      {formatDateBR(item.ult_comp)}
                    </td>
                    {onOpenInCatalog && (
                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => onOpenInCatalog({}, String(item.codigo))}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-600 transition hover:border-emerald-500/50 hover:text-emerald-600 dark:border-slate-700 dark:text-slate-300 dark:hover:text-emerald-400"
                        >
                          Abrir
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

      {/* ETL Audit Log Table */}
      <section className="lakan-card">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 px-5 py-3.5 dark:border-slate-800/90">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="h-4 w-4 text-emerald-500" />
            <h2 className="font-display text-sm font-semibold tracking-tight text-slate-800 dark:text-slate-100">
              Histórico de Cargas Excel (op_cargas_log)
            </h2>
          </div>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Atualizado: {kpis ? formatDateTimeBR(kpis.ultima_atualizacao) : '—'}
          </span>
        </div>

        <div className="overflow-x-auto rounded-b-2xl">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200/80 bg-slate-50/90 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800/90 dark:bg-surface-950/60 dark:text-slate-400">
                <th className="whitespace-nowrap px-4 py-3">Data / Hora</th>
                <th className="px-4 py-3">Arquivo / Aba</th>
                <th className="whitespace-nowrap px-4 py-3 text-right">Lidos</th>
                <th className="whitespace-nowrap px-4 py-3 text-right">Enviados</th>
                <th className="whitespace-nowrap px-4 py-3 text-right">Erros</th>
                <th className="whitespace-nowrap px-4 py-3 text-right">Duração</th>
                <th className="whitespace-nowrap px-4 py-3">Status</th>
                <th className="px-4 py-3">Mensagem</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {logs.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-5 py-10 text-center text-xs text-slate-400">
                    Nenhuma carga registrada ainda. Use o botão{' '}
                    <strong className="text-slate-600 dark:text-slate-200">
                      Selecionar .ZIP ou .XLSX
                    </strong>{' '}
                    acima para importar a planilha.
                  </td>
                </tr>
              ) : (
                logs.map((log) => (
                  <tr key={log.id} className="transition hover:bg-slate-50/60 dark:hover:bg-surface-850/40">
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-slate-600 dark:text-slate-300">
                      {formatDateTimeBR(log.executado_em)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-mono text-xs font-semibold text-slate-900 dark:text-white">
                        {log.arquivo}
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-400">{log.aba || '—'}</div>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right font-mono tabular-nums">
                      {formatNumber(log.total_lido)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right font-mono font-semibold text-emerald-600 tabular-nums dark:text-emerald-400">
                      {formatNumber(log.total_enviado)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right font-mono text-rose-600 tabular-nums dark:text-rose-400">
                      {formatNumber(log.total_erros)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right font-mono text-slate-500 tabular-nums">
                      {log.duracao_segundos !== null ? `${log.duracao_segundos}s` : '—'}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <span
                        className={`inline-flex rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${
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
                    <td className="max-w-xs truncate px-4 py-3 text-xs text-slate-500 dark:text-slate-400">
                      {log.mensagem || '—'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Collapsible Quick ETL CLI Reference */}
      <section className="lakan-card">
        <button
          type="button"
          onClick={() => setShowCliRef((v) => !v)}
          className="flex w-full items-center justify-between px-5 py-3.5 text-left text-xs font-semibold text-slate-700 dark:text-slate-200"
        >
          <span className="flex items-center gap-2">
            <Terminal className="h-4 w-4 text-emerald-500" />
            Referência Rápida de Carga via Python ETL (.xlsx ou .zip)
          </span>
          {showCliRef ? (
            <ChevronUp className="h-4 w-4 text-slate-400" />
          ) : (
            <ChevronDown className="h-4 w-4 text-slate-400" />
          )}
        </button>
        {showCliRef && (
          <div className="border-t border-slate-200/80 p-4 dark:border-slate-800/90">
            <pre className="overflow-x-auto rounded-xl bg-slate-950 p-3.5 font-mono text-[11px] leading-relaxed text-emerald-300">
{`# 1. Execute sql/01_schema_varejo.sql no SQL Editor do Supabase
# 2. Importe diretamente a planilha .xlsx ou um arquivo .zip contendo a planilha:
etl/.venv/bin/python etl/importar_cadastro.py --arquivo cadastro_padronizado_varejo-v2.xlsx
# ou a partir de um .zip:
etl/.venv/bin/python etl/importar_cadastro.py --arquivo seu_arquivo.zip`}
            </pre>
          </div>
        )}
      </section>
    </div>
  );
}

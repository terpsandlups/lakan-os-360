import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Barcode,
  CheckCircle2,
  Database,
  FileArchive,
  FileSpreadsheet,
  Loader2,
  Percent,
  RefreshCw,
  Terminal,
  Upload,
} from 'lucide-react';
import { formatDateTimeBR, formatNumber, formatPercent } from '../lib/formatters';
import { importarArquivoCatalogo, type ImportProgress } from '../lib/importer';
import {
  atualizarCatalogoDemo,
  carregarLogsCarga,
  carregarResumoCatalogo,
} from '../services/erpService';
import type { CargaLog, ResumoCatalogo } from '../types/erp';

interface StatusPageProps {
  demoMode: boolean;
  onImportSuccess?: () => void;
}

export function StatusPage({ demoMode, onImportSuccess }: StatusPageProps) {
  const [resumo, setResumo] = useState<ResumoCatalogo | null>(null);
  const [logs, setLogs] = useState<CargaLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [importing, setImporting] = useState(false);
  const [importProgress, setImportProgress] = useState<ImportProgress | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [importSuccessMsg, setImportSuccessMsg] = useState<string | null>(null);

  async function refresh() {
    setLoading(true);
    setError(null);
    try {
      const [r, l] = await Promise.all([
        carregarResumoCatalogo(demoMode),
        carregarLogsCarga(demoMode),
      ]);
      setResumo(r);
      setLogs(l);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar status do banco.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void refresh();
  }, [demoMode]);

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
      await refresh();
      onImportSuccess?.();
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Falha ao importar arquivo.');
    } finally {
      setImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold tracking-tight text-slate-900 dark:text-white">
            Saúde do Catálogo & Auditoria ETL
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Métricas consolidadas da base <code className="font-mono">cad_produtos</code> e
            histórico de importações em <code className="font-mono">op_cargas_log</code>.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void refresh()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50 dark:border-slate-800 dark:bg-surface-900 dark:text-slate-200"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Atualizar
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-50 p-3.5 text-xs text-rose-700 dark:bg-rose-500/10 dark:text-rose-300">
          {error}
        </div>
      )}

      {/* Browser ZIP / XLSX Importer */}
      <div className="rounded-xl border border-emerald-500/30 bg-white p-5 shadow-sm dark:bg-surface-900">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
              <FileArchive className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Importar Catálogo (.ZIP ou .XLSX)
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Selecione o arquivo <code className="font-mono">.zip</code> ou a planilha{' '}
                <code className="font-mono">cadastro_padronizado_varejo-v2.xlsx</code> (aba{' '}
                <strong>Cadastro Padronizado</strong>) para carregar em lotes de 1.000 SKUs direto
                pelo navegador.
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
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white shadow-sm shadow-emerald-600/20 transition hover:bg-emerald-500 disabled:opacity-50 sm:w-auto"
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
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-emerald-700 dark:text-emerald-400">
                {importProgress.message}
              </span>
              <span className="font-mono font-bold text-slate-600 dark:text-slate-300">
                {importProgress.percent}%
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-surface-800">
              <div
                className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                style={{ width: `${importProgress.percent}%` }}
              />
            </div>
          </div>
        )}

        {importSuccessMsg && (
          <div className="mt-3 flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs font-medium text-emerald-800 dark:text-emerald-300">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {importSuccessMsg}
          </div>
        )}

        {importError && (
          <div className="mt-3 flex items-center gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-700 dark:text-rose-300">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            {importError}
          </div>
        )}
      </div>

      {/* Executive KPIs */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <div className="rounded-xl border border-slate-200/80 bg-white p-4 dark:border-slate-800 dark:bg-surface-900">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-[11px] font-semibold uppercase">Total SKUs</span>
            <Database className="h-4 w-4 text-emerald-500" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums dark:text-white">
            {resumo ? formatNumber(resumo.total_skus) : '—'}
          </p>
          <p className="mt-1 text-[11px] text-slate-400">
            {resumo ? `${resumo.total_dptos} departamentos` : ''}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200/80 bg-white p-4 dark:border-slate-800 dark:bg-surface-900">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-[11px] font-semibold uppercase">SKUs Ativos</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-500" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold text-emerald-600 tabular-nums dark:text-emerald-400">
            {resumo ? formatNumber(resumo.skus_ativos) : '—'}
          </p>
          <p className="mt-1 text-[11px] text-slate-400">Com compra & preço ativo</p>
        </div>

        <div className="rounded-xl border border-slate-200/80 bg-white p-4 dark:border-slate-800 dark:bg-surface-900">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-[11px] font-semibold uppercase">Sem Compra</span>
            <AlertTriangle className="h-4 w-4 text-amber-500" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold text-amber-600 tabular-nums dark:text-amber-400">
            {resumo ? formatNumber(resumo.skus_sem_compra) : '—'}
          </p>
          <p className="mt-1 text-[11px] text-slate-400">Sem data de última compra</p>
        </div>

        <div className="rounded-xl border border-slate-200/80 bg-white p-4 dark:border-slate-800 dark:bg-surface-900">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-[11px] font-semibold uppercase">Com EAN</span>
            <Barcode className="h-4 w-4 text-sky-500" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums dark:text-white">
            {resumo ? formatNumber(resumo.skus_com_ean) : '—'}
          </p>
          <p className="mt-1 text-[11px] text-slate-400">Prontos p/ leitor de câmera</p>
        </div>

        <div className="col-span-2 rounded-xl border border-slate-200/80 bg-white p-4 lg:col-span-1 dark:border-slate-800 dark:bg-surface-900">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-[11px] font-semibold uppercase">Margem Média</span>
            <Percent className="h-4 w-4 text-emerald-500" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums dark:text-white">
            {resumo ? formatPercent(resumo.margem_media) : '—'}
          </p>
          <p className="mt-1 text-[11px] text-slate-400">
            Atualizado: {resumo ? formatDateTimeBR(resumo.ultima_atualizacao) : '—'}
          </p>
        </div>
      </div>

      {/* ETL Audit Log Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200/80 bg-white dark:border-slate-800 dark:bg-surface-900">
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="h-4 w-4 text-emerald-500" />
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
              Histórico de Cargas Excel (op_cargas_log)
            </h2>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-surface-950/60 dark:text-slate-400">
                <th className="px-4 py-2.5">Data / Hora</th>
                <th className="px-4 py-2.5">Arquivo / Aba</th>
                <th className="px-4 py-2.5 text-right">Lidos</th>
                <th className="px-4 py-2.5 text-right">Enviados</th>
                <th className="px-4 py-2.5 text-right">Erros</th>
                <th className="px-4 py-2.5 text-right">Duração</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5">Mensagem</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {logs.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-slate-400">
                    Nenhuma carga registrada ainda. Execute o script Python ETL para importar a
                    planilha.
                  </td>
                </tr>
              ) : (
                logs.map((log) => (
                  <tr key={log.id}>
                    <td className="whitespace-nowrap px-4 py-2.5 font-mono text-[11px] text-slate-600 dark:text-slate-300">
                      {formatDateTimeBR(log.executado_em)}
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="font-mono text-[11px] font-semibold text-slate-900 dark:text-white">
                        {log.arquivo}
                      </div>
                      <div className="text-[10px] text-slate-400">{log.aba || '—'}</div>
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
                    <td className="max-w-xs truncate px-4 py-2.5 text-[11px] text-slate-500 dark:text-slate-400">
                      {log.mensagem || '—'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Quick ETL & SQL reference */}
      <div className="rounded-xl border border-slate-200/80 bg-white p-4 dark:border-slate-800 dark:bg-surface-900">
        <div className="mb-2 flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-200">
          <Terminal className="h-4 w-4 text-emerald-500" />
          Referência Rápida de Carga (.xlsx ou .zip)
        </div>
        <pre className="overflow-x-auto rounded-lg bg-slate-950 p-3 font-mono text-[11px] leading-relaxed text-emerald-300">
{`# 1. Execute sql/01_schema_varejo.sql no SQL Editor do Supabase
# 2. Importe diretamente a planilha .xlsx ou um arquivo .zip contendo a planilha:
etl/.venv/bin/python etl/importar_cadastro.py --arquivo cadastro_padronizado_varejo-v2.xlsx
# ou a partir de um .zip:
etl/.venv/bin/python etl/importar_cadastro.py --arquivo seu_arquivo.zip`}
        </pre>
      </div>
    </div>
  );
}

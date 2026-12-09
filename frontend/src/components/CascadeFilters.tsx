import { CheckCircle2, RotateCcw } from 'lucide-react';
import type { FiltrosCascata, FiltrosCatalogoState } from '../types/erp';

interface CascadeFiltersProps {
  opcoes: FiltrosCascata;
  filtros: FiltrosCatalogoState;
  loading?: boolean;
  onChange: (next: FiltrosCatalogoState) => void;
}

export function CascadeFilters({ opcoes, filtros, loading, onChange }: CascadeFiltersProps) {
  const hasAnyFilter = Boolean(
    filtros.dpto ||
      filtros.grupo ||
      filtros.subgrupo ||
      filtros.marca ||
      filtros.unidade ||
      filtros.apenasAtivos
  );

  function handleDptoChange(dpto: string) {
    onChange({
      ...filtros,
      dpto,
      grupo: '',
      subgrupo: '',
      marca: '',
    });
  }

  function handleGrupoChange(grupo: string) {
    onChange({
      ...filtros,
      grupo,
      subgrupo: '',
      marca: '',
    });
  }

  function handleSubgrupoChange(subgrupo: string) {
    onChange({
      ...filtros,
      subgrupo,
      marca: '',
    });
  }

  function handleMarcaChange(marca: string) {
    onChange({
      ...filtros,
      marca,
    });
  }

  function handleReset() {
    onChange({
      dpto: '',
      grupo: '',
      subgrupo: '',
      marca: '',
      unidade: '',
      apenasAtivos: false,
    });
  }

  return (
    <div className="lakan-card p-3.5 sm:p-4">
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
        {/* Departamento */}
        <div className="min-w-0">
          <label className="mb-1 block truncate text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Departamento
          </label>
          <select
            value={filtros.dpto}
            onChange={(e) => handleDptoChange(e.target.value)}
            disabled={loading}
            className="lakan-select"
          >
            <option value="">Todos ({opcoes.dptos.length})</option>
            {opcoes.dptos.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </div>

        {/* Grupo */}
        <div className="min-w-0">
          <label className="mb-1 block truncate text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Grupo
          </label>
          <select
            value={filtros.grupo}
            onChange={(e) => handleGrupoChange(e.target.value)}
            disabled={loading || opcoes.grupos.length === 0}
            className="lakan-select"
          >
            <option value="">Todos ({opcoes.grupos.length})</option>
            {opcoes.grupos.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
        </div>

        {/* Subgrupo */}
        <div className="min-w-0">
          <label className="mb-1 block truncate text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Subgrupo
          </label>
          <select
            value={filtros.subgrupo}
            onChange={(e) => handleSubgrupoChange(e.target.value)}
            disabled={loading || opcoes.subgrupos.length === 0}
            className="lakan-select"
          >
            <option value="">Todos ({opcoes.subgrupos.length})</option>
            {opcoes.subgrupos.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>

        {/* Marca */}
        <div className="min-w-0">
          <label className="mb-1 block truncate text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Marca
          </label>
          <select
            value={filtros.marca}
            onChange={(e) => handleMarcaChange(e.target.value)}
            disabled={loading || opcoes.marcas.length === 0}
            className="lakan-select"
          >
            <option value="">Todas ({opcoes.marcas.length})</option>
            {opcoes.marcas.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </div>

        {/* Unidade */}
        <div className="min-w-0">
          <label className="mb-1 block truncate text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Unidade
          </label>
          <select
            value={filtros.unidade}
            onChange={(e) =>
              onChange({ ...filtros, unidade: e.target.value as '' | 'UN' | 'KG' })
            }
            className="lakan-select"
          >
            <option value="">Todas</option>
            <option value="UN">UN (Unitário)</option>
            <option value="KG">KG (Pesável)</option>
          </select>
        </div>

        {/* Apenas Ativos */}
        <div className="flex min-w-0 flex-col justify-end">
          <button
            type="button"
            onClick={() => onChange({ ...filtros, apenasAtivos: !filtros.apenasAtivos })}
            className={`flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition ${
              filtros.apenasAtivos
                ? 'border-emerald-600/50 bg-emerald-600/12 text-emerald-700 dark:text-emerald-300'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-white/[0.1] dark:bg-surface-950 dark:text-slate-300 dark:hover:bg-surface-800'
            }`}
          >
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">Somente ativos</span>
          </button>
        </div>

        {/* Reset */}
        <div className="flex min-w-0 flex-col justify-end">
          <button
            type="button"
            disabled={!hasAnyFilter}
            onClick={handleReset}
            className="flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-medium text-slate-600 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40 dark:border-white/[0.1] dark:bg-surface-950 dark:text-slate-300 dark:hover:bg-surface-800"
          >
            <RotateCcw className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">Limpar</span>
          </button>
        </div>
      </div>
    </div>
  );
}

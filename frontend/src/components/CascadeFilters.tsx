import { CheckCircle2, Filter, RotateCcw } from 'lucide-react';
import type { FiltrosCascata, FiltrosCatalogoState } from '../types/erp';

interface CascadeFiltersProps {
  opcoes: FiltrosCascata;
  filtros: FiltrosCatalogoState;
  loading?: boolean;
  onChange: (next: FiltrosCatalogoState) => void;
}

export function CascadeFilters({ opcoes, filtros, loading, onChange }: CascadeFiltersProps) {
  const hasAnyFilter = Boolean(
    filtros.dpto || filtros.grupo || filtros.subgrupo || filtros.marca || filtros.apenasAtivos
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
      apenasAtivos: false,
    });
  }

  const selectClass =
    'h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 disabled:opacity-50 dark:border-slate-800 dark:bg-surface-900 dark:text-slate-200 dark:focus:border-emerald-500';

  return (
    <div className="rounded-xl border border-slate-200/80 bg-white/80 p-3 backdrop-blur-sm dark:border-slate-800/80 dark:bg-surface-900/70">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        {/* Departamento */}
        <div>
          <label className="mb-1 flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            <Filter className="h-3 w-3" />
            Departamento
          </label>
          <select
            value={filtros.dpto}
            onChange={(e) => handleDptoChange(e.target.value)}
            disabled={loading}
            className={selectClass}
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
        <div>
          <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Grupo
          </label>
          <select
            value={filtros.grupo}
            onChange={(e) => handleGrupoChange(e.target.value)}
            disabled={loading || opcoes.grupos.length === 0}
            className={selectClass}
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
        <div>
          <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Subgrupo
          </label>
          <select
            value={filtros.subgrupo}
            onChange={(e) => handleSubgrupoChange(e.target.value)}
            disabled={loading || opcoes.subgrupos.length === 0}
            className={selectClass}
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
        <div>
          <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Marca
          </label>
          <select
            value={filtros.marca}
            onChange={(e) => handleMarcaChange(e.target.value)}
            disabled={loading || opcoes.marcas.length === 0}
            className={selectClass}
          >
            <option value="">Todas ({opcoes.marcas.length})</option>
            {opcoes.marcas.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </div>

        {/* Quick filter: Apenas Ativos */}
        <div className="flex flex-col justify-end">
          <button
            type="button"
            onClick={() => onChange({ ...filtros, apenasAtivos: !filtros.apenasAtivos })}
            className={`flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition ${
              filtros.apenasAtivos
                ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:bg-surface-900 dark:text-slate-300 dark:hover:bg-surface-800'
            }`}
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            Apenas Ativos
          </button>
        </div>

        {/* Reset */}
        <div className="flex flex-col justify-end">
          <button
            type="button"
            disabled={!hasAnyFilter}
            onClick={handleReset}
            className="flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-medium text-slate-600 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-800 dark:bg-surface-850 dark:text-slate-300 dark:hover:bg-surface-800"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Limpar Filtros
          </button>
        </div>
      </div>
    </div>
  );
}

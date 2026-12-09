import { CheckCircle2 } from 'lucide-react';
import type { FiltrosCascata, FiltrosCatalogoState } from '../types/erp';
import {
  ClearFiltersButton,
  FilterBar,
  FilterPill,
  Segmented,
  ToggleChip,
  type FilterOption,
} from './FilterControls';

interface CascadeFiltersProps {
  opcoes: FiltrosCascata;
  filtros: FiltrosCatalogoState;
  loading?: boolean;
  onChange: (next: FiltrosCatalogoState) => void;
}

const toOptions = (list: string[]): FilterOption[] => list.map((v) => ({ value: v, label: v }));

export function CascadeFilters({ opcoes, filtros, loading, onChange }: CascadeFiltersProps) {
  const hasAnyFilter = Boolean(
    filtros.dpto ||
      filtros.grupo ||
      filtros.subgrupo ||
      filtros.marca ||
      filtros.unidade ||
      filtros.apenasAtivos
  );

  return (
    <FilterBar>
      <FilterPill
        label="Departamento"
        value={filtros.dpto}
        options={toOptions(opcoes.dptos)}
        loading={loading}
        onChange={(dpto) => onChange({ ...filtros, dpto, grupo: '', subgrupo: '', marca: '' })}
      />
      <FilterPill
        label="Grupo"
        value={filtros.grupo}
        options={toOptions(opcoes.grupos)}
        loading={loading}
        onChange={(grupo) => onChange({ ...filtros, grupo, subgrupo: '', marca: '' })}
      />
      <FilterPill
        label="Subgrupo"
        value={filtros.subgrupo}
        options={toOptions(opcoes.subgrupos)}
        loading={loading}
        onChange={(subgrupo) => onChange({ ...filtros, subgrupo, marca: '' })}
      />
      <FilterPill
        label="Marca"
        value={filtros.marca}
        options={toOptions(opcoes.marcas)}
        allLabel="Todas"
        loading={loading}
        onChange={(marca) => onChange({ ...filtros, marca })}
      />

      <span className="mx-1 hidden h-5 w-px bg-slate-200 sm:block dark:bg-white/[0.1]" />

      <Segmented
        value={filtros.unidade || 'todas'}
        options={[
          { value: 'todas', label: 'Todas' },
          { value: 'UN', label: 'UN' },
          { value: 'KG', label: 'KG' },
        ]}
        onChange={(v) => onChange({ ...filtros, unidade: v === 'todas' ? '' : (v as 'UN' | 'KG') })}
      />

      <ToggleChip
        active={filtros.apenasAtivos}
        onClick={() => onChange({ ...filtros, apenasAtivos: !filtros.apenasAtivos })}
      >
        <CheckCircle2 className="h-3.5 w-3.5" />
        Somente ativos
      </ToggleChip>

      <ClearFiltersButton
        visible={hasAnyFilter}
        onClick={() =>
          onChange({ dpto: '', grupo: '', subgrupo: '', marca: '', unidade: '', apenasAtivos: false })
        }
      />
    </FilterBar>
  );
}

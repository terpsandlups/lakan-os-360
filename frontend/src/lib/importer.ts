import JSZip from 'jszip';
import * as XLSX from 'xlsx';
import { supabase } from './supabase';
import type { Produto } from '../types/erp';

const COLUNAS_MAP: Record<string, keyof Produto> = {
  'Código': 'codigo',
  'Cod Barras': 'ean',
  'Descrição': 'descricao',
  'Descr Pdv': 'descr_pdv',
  'Marca Padronizada': 'marca',
  'Novo Dpto': 'dpto',
  'Novo Grupo': 'grupo',
  'Novo Subgrupo': 'subgrupo',
  'Unidade Medida': 'unidade',
  'Peso Liq': 'peso_liq',
  'Pr Venda': 'pr_venda',
  'Custo Empresa': 'custo_empresa',
  'Margem': 'margem',
  'Pr Sug': 'pr_sug',
  'Pr Min': 'pr_min',
  'Ult Comp': 'ult_comp',
  'Fornec': 'fornec',
  'Status Classificação': 'status_classif',
};

function normKey(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function cleanCodigo(val: unknown): number | null {
  if (val === null || val === undefined) return null;
  const digits = String(val)
    .trim()
    .replace(/\.0+$/, '')
    .replace(/[^\d]/g, '');
  if (!digits) return null;
  const n = Number(digits);
  return Number.isSafeInteger(n) ? n : null;
}

function cleanEan(val: unknown): string | null {
  if (val === null || val === undefined) return null;
  if (typeof val === 'number') {
    if (!Number.isFinite(val) || val === 0) return null;
    return val.toFixed(0);
  }
  const s = String(val)
    .trim()
    .replace(/\.0+$/, '')
    .replace(/\s+/g, '');
  if (!s || s === '0' || s.toLowerCase() === 'nan') return null;
  return s;
}

function cleanText(val: unknown): string | null {
  if (val === null || val === undefined) return null;
  const s = String(val).replace(/\s+/g, ' ').trim();
  if (!s || ['nan', 'null', 'none', 'nat'].includes(s.toLowerCase())) return null;
  return s;
}

/**
 * Classifica unidade de venda: KG apenas para itens pesáveis de balança;
 * itens unitários com peso líquido (ex.: Nutella Pte 650g, bebidas 500ml) são sempre UN.
 */
export function normalizarUnidadeVenda(
  descricao: string,
  unidadeBruta: string | null,
  ean: string | null,
  pesoLiq: number | null,
  dpto: string | null
): 'KG' | 'UN' {
  const desc = descricao.toUpperCase();
  const cleanEan = (ean ?? '').trim();
  const un = (unidadeBruta ?? '').trim().toUpperCase();
  const dep = (dpto ?? '').trim();

  const hasStandaloneKg =
    /(?:^|[^A-Z0-9])(KG|QUILO)(?:$|[^A-Z0-9])/.test(desc) &&
    !/[0-9]+(?:[.,][0-9]+)?\s*(KG|QUILO)(?:$|[^A-Z0-9])/.test(desc);
  const hasGranel = /(?:^|[^A-Z0-9])GRANEL(?:$|[^A-Z0-9])/.test(desc);
  const hasFixedUnitCue =
    /(?:^|[^A-Z])(UN|UND|UNID|CADA|MACO|PCT\s*[0-9]|PTE\s*[0-9]|C\/[0-9]+)(?:[^A-Z0-9]|$)/.test(
      desc
    );

  if ((hasStandaloneKg || hasGranel) && !hasFixedUnitCue) {
    return 'KG';
  }

  const isPluOrNoEan = cleanEan === '' || cleanEan.length <= 7 || cleanEan.startsWith('2');
  const hasFixedMeasure =
    /[0-9]+(?:[.,][0-9]+)?\s*(G|GR|KG|ML|L|LT|UN|UND)(?:$|[^A-Z0-9])/.test(desc);
  const hasPackTerm =
    /(?:^|[^A-Z])(UN|UND|UNID|PCT|PTE|PT|CX|CAIXA|BDJ|BANDEJA|KIT|CADA|LTA|LATA|GFA|PET|FD|SC)(?:[^A-Z]|$)/.test(
      desc
    );

  if (
    (dep === 'Açougue' || dep === 'Peixaria') &&
    isPluOrNoEan &&
    (un === '' || un === 'KG') &&
    (pesoLiq === null || pesoLiq === 0 || pesoLiq === 1) &&
    !hasFixedMeasure &&
    !hasPackTerm
  ) {
    return 'KG';
  }

  return 'UN';
}

export function calcularMargemComercial(
  prVenda: number | null,
  custoEmpresa: number | null
): number | null {
  if (
    prVenda === null ||
    custoEmpresa === null ||
    !Number.isFinite(prVenda) ||
    !Number.isFinite(custoEmpresa) ||
    prVenda <= 0 ||
    custoEmpresa <= 0
  ) {
    return null;
  }
  const raw = ((prVenda - custoEmpresa) / prVenda) * 100;
  const clamped = Math.max(-999.99, Math.min(99.99, raw));
  return Number(clamped.toFixed(2));
}

function cleanNumber(val: unknown, decimals = 2): number | null {
  if (val === null || val === undefined || val === '') return null;
  if (typeof val === 'number') {
    if (!Number.isFinite(val)) return null;
    return Number(val.toFixed(decimals));
  }
  let s = String(val).replace(/R\$/g, '').replace(/%/g, '').replace(/\s+/g, '').trim();
  if (!s || s === '-') return null;
  if (s.includes(',') && s.includes('.')) {
    if (s.lastIndexOf(',') > s.lastIndexOf('.')) {
      s = s.replace(/\./g, '').replace(',', '.');
    } else {
      s = s.replace(/,/g, '');
    }
  } else if (s.includes(',')) {
    s = s.replace(',', '.');
  }
  const n = Number(s);
  return Number.isFinite(n) ? Number(n.toFixed(decimals)) : null;
}

function cleanDate(val: unknown): string | null {
  if (val === null || val === undefined || val === '') return null;
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    return val.toISOString().slice(0, 10);
  }
  if (typeof val === 'number' && val > 20000 && val < 80000) {
    const parsed = XLSX.SSF.parse_date_code(val);
    if (parsed) {
      const m = String(parsed.m).padStart(2, '0');
      const d = String(parsed.d).padStart(2, '0');
      return `${parsed.y}-${m}-${d}`;
    }
  }
  const s = String(val).trim();
  const br = s.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  if (br) return `${br[3]}-${br[2]}-${br[1]}`;
  const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  return null;
}

export interface ImportProgress {
  phase: 'lendo' | 'transformando' | 'enviando' | 'concluido';
  percent: number;
  message: string;
}

export interface ImportResult {
  arquivo: string;
  aba: string;
  totalLido: number;
  totalEnviado: number;
  totalErros: number;
  duracaoSegundos: number;
  produtos: Produto[];
}

export async function importarArquivoCatalogo(
  file: File,
  demoMode: boolean,
  onProgress: (p: ImportProgress) => void
): Promise<ImportResult> {
  const start = performance.now();
  onProgress({ phase: 'lendo', percent: 10, message: `Lendo ${file.name}...` });

  let excelBuffer: ArrayBuffer;
  let nomeOrigem = file.name;

  if (file.name.toLowerCase().endsWith('.zip')) {
    const zip = await JSZip.loadAsync(file);
    const entries = Object.values(zip.files).filter(
      (f) => !f.dir && f.name.toLowerCase().endsWith('.xlsx') && !f.name.split('/').pop()?.startsWith('~$')
    );
    if (entries.length === 0) {
      throw new Error('Nenhum arquivo .xlsx encontrado dentro do .zip.');
    }
    const target =
      entries.find((e) => e.name.toLowerCase().includes('cadastro_padronizado')) ?? entries[0];
    nomeOrigem = `${file.name}::${target.name}`;
    onProgress({ phase: 'lendo', percent: 25, message: `Extraindo ${target.name}...` });
    excelBuffer = await target.async('arraybuffer');
  } else {
    excelBuffer = await file.arrayBuffer();
  }

  onProgress({ phase: 'transformando', percent: 40, message: 'Interpretando planilha Excel...' });
  const workbook = XLSX.read(excelBuffer, { type: 'array', cellDates: false });
  const sheetName =
    workbook.SheetNames.find((n) => normKey(n) === normKey('Cadastro Padronizado')) ??
    workbook.SheetNames[0];

  if (!sheetName) {
    throw new Error('A planilha não possui abas válidas.');
  }

  const sheet = workbook.Sheets[sheetName];
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: null });
  const totalLido = rawRows.length;

  if (totalLido === 0) {
    throw new Error(`A aba "${sheetName}" está vazia.`);
  }

  // Resolve header mapping
  const sampleKeys = Object.keys(rawRows[0]);
  const normKeyMap = new Map(sampleKeys.map((k) => [normKey(k), k]));
  const headerToDb = new Map<string, keyof Produto>();

  for (const [excelCol, dbCol] of Object.entries(COLUNAS_MAP)) {
    if (sampleKeys.includes(excelCol)) {
      headerToDb.set(excelCol, dbCol);
    } else {
      const found = normKeyMap.get(normKey(excelCol));
      if (found) headerToDb.set(found, dbCol);
    }
  }

  const mapByCodigo = new Map<number, Produto>();
  let invalidos = 0;

  for (const raw of rawRows) {
    const getVal = (target: keyof Produto): unknown => {
      for (const [h, dbCol] of headerToDb.entries()) {
        if (dbCol === target) return raw[h];
      }
      return null;
    };

    const codigo = cleanCodigo(getVal('codigo'));
    const descricao = cleanText(getVal('descricao'));
    if (codigo === null || !descricao) {
      invalidos++;
      continue;
    }

    const ean = cleanEan(getVal('ean'));
    const dpto = cleanText(getVal('dpto'));
    const pesoLiq = cleanNumber(getVal('peso_liq'), 4);
    const unidadeBruta = cleanText(getVal('unidade'));
    const prVenda = cleanNumber(getVal('pr_venda'), 2);
    const custoEmpresa = cleanNumber(getVal('custo_empresa'), 4);

    mapByCodigo.set(codigo, {
      codigo,
      ean,
      descricao,
      descr_pdv: cleanText(getVal('descr_pdv')),
      marca: cleanText(getVal('marca')),
      dpto,
      grupo: cleanText(getVal('grupo')),
      subgrupo: cleanText(getVal('subgrupo')),
      unidade: normalizarUnidadeVenda(descricao, unidadeBruta, ean, pesoLiq, dpto),
      peso_liq: pesoLiq,
      pr_venda: prVenda,
      custo_empresa: custoEmpresa,
      margem: calcularMargemComercial(prVenda, custoEmpresa),
      pr_sug: cleanNumber(getVal('pr_sug'), 2),
      pr_min: cleanNumber(getVal('pr_min'), 2),
      ult_comp: cleanDate(getVal('ult_comp')),
      fornec: cleanText(getVal('fornec')),
      status_classif: cleanText(getVal('status_classif')),
      atualizado_em: new Date().toISOString(),
    });
  }

  const produtos = Array.from(mapByCodigo.values());

  let totalEnviado = 0;
  let errosEnvio = 0;

  if (!demoMode && supabase) {
    const batchSize = 1000;
    const totalBatches = Math.ceil(produtos.length / batchSize);

    for (let i = 0; i < produtos.length; i += batchSize) {
      const batchNum = Math.floor(i / batchSize) + 1;
      const batch = produtos.slice(i, i + batchSize).map(({ atualizado_em: _u, ...rest }) => rest);
      const pct = 45 + Math.round((batchNum / totalBatches) * 50);
      onProgress({
        phase: 'enviando',
        percent: pct,
        message: `Enviando lote ${batchNum}/${totalBatches} (${Math.min(i + batchSize, produtos.length).toLocaleString('pt-BR')} SKUs)...`,
      });

      const { error } = await supabase
        .from('cad_produtos')
        .upsert(batch, { onConflict: 'codigo' });

      if (error) {
        errosEnvio += batch.length;
        throw new Error(`Erro no lote ${batchNum}: ${error.message}`);
      } else {
        totalEnviado += batch.length;
      }
    }

    const duracao = Number(((performance.now() - start) / 1000).toFixed(2));
    await supabase.from('op_cargas_log').insert({
      arquivo: nomeOrigem,
      aba: sheetName,
      total_lido: totalLido,
      total_enviado: totalEnviado,
      total_erros: invalidos + errosEnvio,
      duracao_segundos: duracao,
      status: errosEnvio === 0 ? 'sucesso' : 'parcial',
      mensagem: `Importação via navegador: ${totalEnviado.toLocaleString('pt-BR')} SKUs em ${duracao}s.`,
    });

    onProgress({
      phase: 'concluido',
      percent: 100,
      message: `Carga concluída: ${totalEnviado.toLocaleString('pt-BR')} SKUs importados!`,
    });

    return {
      arquivo: nomeOrigem,
      aba: sheetName,
      totalLido,
      totalEnviado,
      totalErros: invalidos + errosEnvio,
      duracaoSegundos: duracao,
      produtos,
    };
  }

  // Demo mode: loads into memory immediately
  totalEnviado = produtos.length;
  const duracao = Number(((performance.now() - start) / 1000).toFixed(2));
  onProgress({
    phase: 'concluido',
    percent: 100,
    message: `${totalEnviado.toLocaleString('pt-BR')} SKUs carregados no catálogo local!`,
  });

  return {
    arquivo: nomeOrigem,
    aba: sheetName,
    totalLido,
    totalEnviado,
    totalErros: invalidos,
    duracaoSegundos: duracao,
    produtos,
  };
}

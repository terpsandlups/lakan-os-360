import { supabase } from '../lib/supabase';
import {
  DEMO_CARGAS_LOG,
  DEMO_ITENS_INICIAIS,
  DEMO_LISTAS_INICIAIS,
  DEMO_PRODUTOS,
  DEMO_RESUMO,
} from '../lib/mockData';
import type {
  CargaLog,
  DashboardCatalogoData,
  DashboardFiltrosState,
  DashboardRankingItem,
  FiltrosCascata,
  FiltrosCatalogoState,
  MotivoRebaixa,
  OpLista,
  OpListaItem,
  Produto,
  ResumoCatalogo,
  StatusLista,
  TipoLista,
} from '../types/erp';

// Estado em memória para Modo Demonstração (quando Supabase não está configurado)
let demoProdutos: Produto[] = structuredClone(DEMO_PRODUTOS);
let demoListas: OpLista[] = structuredClone(DEMO_LISTAS_INICIAIS);
let demoItens: OpListaItem[] = structuredClone(DEMO_ITENS_INICIAIS);
let demoLogs: CargaLog[] = structuredClone(DEMO_CARGAS_LOG);

export function atualizarCatalogoDemo(
  produtos: Produto[],
  logInfo: { arquivo: string; aba: string; totalLido: number; totalErros: number; duracaoSegundos: number }
): void {
  demoProdutos = produtos;
  demoLogs = [
    {
      id: `demo-carga-${Date.now()}`,
      arquivo: logInfo.arquivo,
      aba: logInfo.aba,
      total_lido: logInfo.totalLido,
      total_enviado: produtos.length,
      total_erros: logInfo.totalErros,
      duracao_segundos: logInfo.duracaoSegundos,
      status: 'sucesso',
      mensagem: `Importado via navegador (${produtos.length.toLocaleString('pt-BR')} SKUs em memória).`,
      executado_em: new Date().toISOString(),
    },
    ...demoLogs,
  ];
}

function normalizeText(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export interface SearchProductsResult {
  produtos: Produto[];
  total: number;
  latencyMs: number;
}

export async function buscarProdutosPaginado(params: {
  termo: string;
  filtros: FiltrosCatalogoState;
  sortField: string;
  sortDir: 'asc' | 'desc';
  limite: number;
  offset: number;
  demoMode?: boolean;
}): Promise<SearchProductsResult> {
  const { termo, filtros, sortField, sortDir, limite, offset, demoMode = false } = params;
  const start = performance.now();

  if (demoMode || !supabase) {
    const raw = termo.trim();
    const norm = normalizeText(raw);
    const tokens = norm ? norm.split(/\s+/) : [];

    const filtered = demoProdutos.filter((p) => {
      if (filtros.dpto && p.dpto !== filtros.dpto) return false;
      if (filtros.grupo && p.grupo !== filtros.grupo) return false;
      if (filtros.subgrupo && p.subgrupo !== filtros.subgrupo) return false;
      if (filtros.marca && p.marca !== filtros.marca) return false;
      if (filtros.unidade && (p.unidade ?? 'UN').toUpperCase() !== filtros.unidade) return false;
      if (filtros.apenasAtivos && (!p.ult_comp || (p.pr_venda ?? 0) <= 0)) return false;

      if (tokens.length > 0) {
        const hay = normalizeText(
          `${p.codigo} ${p.ean ?? ''} ${p.descricao} ${p.marca ?? ''}`
        );
        return tokens.every((tok) => hay.includes(tok));
      }
      return true;
    });

    const sorted = [...filtered].sort((a, b) => {
      const aExact = raw && (String(a.codigo) === raw || a.ean === raw) ? 0 : 1;
      const bExact = raw && (String(b.codigo) === raw || b.ean === raw) ? 0 : 1;
      if (aExact !== bExact) return aExact - bExact;

      const valA = a[sortField as keyof Produto];
      const valB = b[sortField as keyof Produto];
      if (valA === null || valA === undefined) return 1;
      if (valB === null || valB === undefined) return -1;

      let cmp = 0;
      if (typeof valA === 'number' && typeof valB === 'number') {
        cmp = valA - valB;
      } else {
        cmp = String(valA).localeCompare(String(valB), 'pt-BR');
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });

    return {
      produtos: sorted.slice(offset, offset + limite),
      total: sorted.length,
      latencyMs: Math.max(1, Math.round(performance.now() - start)),
    };
  }

  const { data, error } = await supabase.rpc('buscar_produtos_paginado', {
    termo: termo.trim() || null,
    p_dpto: filtros.dpto || null,
    p_grupo: filtros.grupo || null,
    p_marca: filtros.marca || null,
    p_subgrupo: filtros.subgrupo || null,
    p_apenas_ativos: filtros.apenasAtivos,
    p_unidade: filtros.unidade || null,
    p_sort_field: sortField,
    p_sort_dir: sortDir,
    p_limite: limite,
    p_offset: offset,
  });

  if (error) {
    throw new Error(`Erro ao consultar catálogo: ${error.message}`);
  }

  const payload = (data ?? { total: 0, items: [] }) as { total: number; items: Produto[] };

  return {
    produtos: payload.items ?? [],
    total: Number(payload.total ?? 0),
    latencyMs: Math.max(1, Math.round(performance.now() - start)),
  };
}

export async function buscarProdutos(
  termo: string,
  filtros: FiltrosCatalogoState,
  limite = 100,
  demoMode = false
): Promise<SearchProductsResult> {
  const start = performance.now();

  if (demoMode || !supabase) {
    const raw = termo.trim();
    const norm = normalizeText(raw);
    const tokens = norm ? norm.split(/\s+/) : [];

    let list = demoProdutos.filter((p) => {
      if (filtros.dpto && p.dpto !== filtros.dpto) return false;
      if (filtros.grupo && p.grupo !== filtros.grupo) return false;
      if (filtros.subgrupo && p.subgrupo !== filtros.subgrupo) return false;
      if (filtros.marca && p.marca !== filtros.marca) return false;
      if (filtros.unidade && (p.unidade ?? 'UN').toUpperCase() !== filtros.unidade) return false;
      if (filtros.apenasAtivos && (!p.ult_comp || (p.pr_venda ?? 0) <= 0)) return false;

      if (tokens.length > 0) {
        const hay = normalizeText(
          `${p.codigo} ${p.ean ?? ''} ${p.descricao} ${p.marca ?? ''}`
        );
        return tokens.every((tok) => hay.includes(tok));
      }
      return true;
    });

    list = list.sort((a, b) => {
      const aExact = raw && (String(a.codigo) === raw || a.ean === raw) ? 0 : 1;
      const bExact = raw && (String(b.codigo) === raw || b.ean === raw) ? 0 : 1;
      if (aExact !== bExact) return aExact - bExact;
      if (!a.ult_comp && !b.ult_comp) return a.descricao.localeCompare(b.descricao);
      if (!a.ult_comp) return 1;
      if (!b.ult_comp) return -1;
      return b.ult_comp.localeCompare(a.ult_comp);
    });

    return {
      produtos: list.slice(0, limite),
      total: list.length,
      latencyMs: Math.max(1, Math.round(performance.now() - start)),
    };
  }

  const { data, error } = await supabase.rpc('buscar_produtos', {
    termo: termo.trim() || null,
    p_dpto: filtros.dpto || null,
    p_grupo: filtros.grupo || null,
    p_marca: filtros.marca || null,
    p_limite: limite,
    p_subgrupo: filtros.subgrupo || null,
    p_apenas_ativos: filtros.apenasAtivos,
    p_unidade: filtros.unidade || null,
  });

  if (error) {
    throw new Error(`Erro ao consultar catálogo: ${error.message}`);
  }

  const items = (data ?? []) as Produto[];
  return {
    produtos: items,
    total: items.length,
    latencyMs: Math.max(1, Math.round(performance.now() - start)),
  };
}

export async function listarFiltrosCascata(
  dpto: string,
  grupo: string,
  subgrupo: string,
  demoMode = false
): Promise<FiltrosCascata> {
  if (demoMode || !supabase) {
    const uniq = (arr: (string | null)[]) =>
      Array.from(new Set(arr.filter((v): v is string => Boolean(v)))).sort();

    const byDpto = demoProdutos.filter((p) => !dpto || p.dpto === dpto);
    const byGrupo = byDpto.filter((p) => !grupo || p.grupo === grupo);
    const bySub = byGrupo.filter((p) => !subgrupo || p.subgrupo === subgrupo);

    return {
      dptos: uniq(demoProdutos.map((p) => p.dpto)),
      grupos: uniq(byDpto.map((p) => p.grupo)),
      subgrupos: uniq(byGrupo.map((p) => p.subgrupo)),
      marcas: uniq(bySub.map((p) => p.marca)),
    };
  }

  const { data, error } = await supabase.rpc('listar_filtros_cascata', {
    p_dpto: dpto || null,
    p_grupo: grupo || null,
    p_subgrupo: subgrupo || null,
  });

  if (error) {
    throw new Error(`Erro ao carregar filtros: ${error.message}`);
  }

  return {
    dptos: data?.dptos ?? [],
    grupos: data?.grupos ?? [],
    subgrupos: data?.subgrupos ?? [],
    marcas: data?.marcas ?? [],
  };
}

export async function listarOpListas(demoMode = false): Promise<OpLista[]> {
  if (demoMode || !supabase) {
    return demoListas
      .map((l) => ({
        ...l,
        itens_count: demoItens.filter((i) => i.lista_id === l.id).length,
      }))
      .sort((a, b) => b.atualizado_em.localeCompare(a.atualizado_em));
  }

  const { data, error } = await supabase
    .from('op_listas')
    .select('*, op_lista_itens(count)')
    .order('atualizado_em', { ascending: false });

  if (error) {
    throw new Error(`Erro ao carregar listas: ${error.message}`);
  }

  return (data ?? []).map((row) => {
    const countArr = row.op_lista_itens as Array<{ count: number }> | undefined;
    return {
      id: row.id,
      titulo: row.titulo,
      tipo: row.tipo as TipoLista,
      loja: row.loja,
      status: row.status as StatusLista,
      observacao: row.observacao,
      criado_por: row.criado_por,
      criado_em: row.criado_em,
      atualizado_em: row.atualizado_em,
      itens_count: countArr?.[0]?.count ?? 0,
    };
  });
}

export async function criarOpLista(
  payload: {
    titulo: string;
    tipo: TipoLista;
    loja?: string;
    observacao?: string;
  },
  demoMode = false
): Promise<OpLista> {
  if (demoMode || !supabase) {
    const now = new Date().toISOString();
    const nova: OpLista = {
      id: `demo-lista-${Date.now()}`,
      titulo: payload.titulo.trim(),
      tipo: payload.tipo,
      loja: payload.loja?.trim() || null,
      status: 'aberta',
      observacao: payload.observacao?.trim() || null,
      criado_por: 'demo-user',
      criado_em: now,
      atualizado_em: now,
      itens_count: 0,
    };
    demoListas = [nova, ...demoListas];
    return nova;
  }

  const { data, error } = await supabase
    .from('op_listas')
    .insert({
      titulo: payload.titulo.trim(),
      tipo: payload.tipo,
      loja: payload.loja?.trim() || null,
      observacao: payload.observacao?.trim() || null,
      status: 'aberta',
    })
    .select()
    .single();

  if (error) {
    throw new Error(`Erro ao criar lista: ${error.message}`);
  }

  return { ...(data as OpLista), itens_count: 0 };
}

export async function atualizarOpLista(
  listaId: string,
  updates: Partial<Pick<OpLista, 'titulo' | 'tipo' | 'loja' | 'status' | 'observacao'>>,
  demoMode = false
): Promise<OpLista> {
  if (demoMode || !supabase) {
    const now = new Date().toISOString();
    demoListas = demoListas.map((l) =>
      l.id === listaId ? { ...l, ...updates, atualizado_em: now } : l
    );
    const updated = demoListas.find((l) => l.id === listaId);
    if (!updated) throw new Error('Lista não encontrada.');
    return updated;
  }

  const { data, error } = await supabase
    .from('op_listas')
    .update(updates)
    .eq('id', listaId)
    .select()
    .single();

  if (error) {
    throw new Error(`Erro ao atualizar lista: ${error.message}`);
  }

  return data as OpLista;
}

export async function excluirOpLista(listaId: string, demoMode = false): Promise<void> {
  if (demoMode || !supabase) {
    demoListas = demoListas.filter((l) => l.id !== listaId);
    demoItens = demoItens.filter((i) => i.lista_id !== listaId);
    return;
  }

  const { error } = await supabase.from('op_listas').delete().eq('id', listaId);
  if (error) {
    throw new Error(`Erro ao excluir lista: ${error.message}`);
  }
}

export async function carregarItensLista(
  listaId: string,
  demoMode = false
): Promise<OpListaItem[]> {
  if (demoMode || !supabase) {
    return demoItens
      .filter((i) => i.lista_id === listaId)
      .map((i) => ({
        ...i,
        produto: i.produto ?? demoProdutos.find((p) => p.codigo === i.produto_codigo),
      }));
  }

  const { data, error } = await supabase
    .from('op_lista_itens')
    .select('*, cad_produtos(*)')
    .eq('lista_id', listaId)
    .order('adicionado_em', { ascending: false });

  if (error) {
    throw new Error(`Erro ao carregar itens da lista: ${error.message}`);
  }

  return (data ?? []).map((row) => ({
    id: row.id,
    lista_id: row.lista_id,
    produto_codigo: row.produto_codigo,
    quantidade: Number(row.quantidade),
    preco_atual: row.preco_atual !== null ? Number(row.preco_atual) : null,
    preco_sugerido_rebaixa:
      row.preco_sugerido_rebaixa !== null ? Number(row.preco_sugerido_rebaixa) : null,
    motivo_rebaixa: row.motivo_rebaixa as MotivoRebaixa | null,
    data_validade: row.data_validade,
    observacao: row.observacao,
    adicionado_em: row.adicionado_em,
    produto: row.cad_produtos as Produto | undefined,
  }));
}

export async function adicionarItemLista(
  payload: {
    lista_id: string;
    produto: Produto;
    quantidade: number;
    preco_sugerido_rebaixa?: number | null;
    motivo_rebaixa?: MotivoRebaixa | null;
    data_validade?: string | null;
    observacao?: string | null;
  },
  demoMode = false
): Promise<OpListaItem> {
  if (demoMode || !supabase) {
    const novo: OpListaItem = {
      id: `demo-item-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      lista_id: payload.lista_id,
      produto_codigo: payload.produto.codigo,
      quantidade: payload.quantidade,
      preco_atual: payload.produto.pr_venda,
      preco_sugerido_rebaixa: payload.preco_sugerido_rebaixa ?? null,
      motivo_rebaixa: payload.motivo_rebaixa ?? null,
      data_validade: payload.data_validade ?? null,
      observacao: payload.observacao ?? null,
      adicionado_em: new Date().toISOString(),
      produto: payload.produto,
    };
    demoItens = [novo, ...demoItens];
    demoListas = demoListas.map((l) =>
      l.id === payload.lista_id ? { ...l, atualizado_em: new Date().toISOString() } : l
    );
    return novo;
  }

  const { data, error } = await supabase
    .from('op_lista_itens')
    .insert({
      lista_id: payload.lista_id,
      produto_codigo: payload.produto.codigo,
      quantidade: payload.quantidade,
      preco_atual: payload.produto.pr_venda,
      preco_sugerido_rebaixa: payload.preco_sugerido_rebaixa ?? null,
      motivo_rebaixa: payload.motivo_rebaixa ?? null,
      data_validade: payload.data_validade ?? null,
      observacao: payload.observacao ?? null,
    })
    .select('*, cad_produtos(*)')
    .single();

  if (error) {
    throw new Error(`Erro ao adicionar item à lista: ${error.message}`);
  }

  // Toca atualizado_em da lista pai
  await supabase
    .from('op_listas')
    .update({ atualizado_em: new Date().toISOString() })
    .eq('id', payload.lista_id);

  return {
    id: data.id,
    lista_id: data.lista_id,
    produto_codigo: data.produto_codigo,
    quantidade: Number(data.quantidade),
    preco_atual: data.preco_atual !== null ? Number(data.preco_atual) : null,
    preco_sugerido_rebaixa:
      data.preco_sugerido_rebaixa !== null ? Number(data.preco_sugerido_rebaixa) : null,
    motivo_rebaixa: data.motivo_rebaixa as MotivoRebaixa | null,
    data_validade: data.data_validade,
    observacao: data.observacao,
    adicionado_em: data.adicionado_em,
    produto: (data.cad_produtos as Produto) ?? payload.produto,
  };
}

export async function atualizarItemLista(
  itemId: string,
  updates: Partial<
    Pick<
      OpListaItem,
      'quantidade' | 'preco_sugerido_rebaixa' | 'motivo_rebaixa' | 'data_validade' | 'observacao'
    >
  >,
  demoMode = false
): Promise<void> {
  if (demoMode || !supabase) {
    demoItens = demoItens.map((i) => (i.id === itemId ? { ...i, ...updates } : i));
    return;
  }

  const { error } = await supabase.from('op_lista_itens').update(updates).eq('id', itemId);
  if (error) {
    throw new Error(`Erro ao atualizar item: ${error.message}`);
  }
}

export async function removerItemLista(itemId: string, demoMode = false): Promise<void> {
  if (demoMode || !supabase) {
    demoItens = demoItens.filter((i) => i.id !== itemId);
    return;
  }

  const { error } = await supabase.from('op_lista_itens').delete().eq('id', itemId);
  if (error) {
    throw new Error(`Erro ao remover item: ${error.message}`);
  }
}

export async function carregarResumoCatalogo(demoMode = false): Promise<ResumoCatalogo> {
  if (demoMode || !supabase) {
    const comMargem = demoProdutos.filter((p) => p.margem !== null && (p.pr_venda ?? 0) > 0);
    const margemMedia =
      comMargem.length > 0
        ? Number((comMargem.reduce((acc, p) => acc + (p.margem ?? 0), 0) / comMargem.length).toFixed(2))
        : DEMO_RESUMO.margem_media;
    return {
      total_skus: demoProdutos.length,
      skus_ativos: demoProdutos.filter((p) => p.ult_comp !== null && (p.pr_venda ?? 0) > 0).length,
      skus_sem_compra: demoProdutos.filter((p) => p.ult_comp === null).length,
      skus_com_ean: demoProdutos.filter((p) => Boolean(p.ean)).length,
      margem_media: margemMedia,
      total_dptos: new Set(demoProdutos.map((p) => p.dpto).filter(Boolean)).size,
      ultima_atualizacao: new Date().toISOString(),
    };
  }

  const { data, error } = await supabase.rpc('resumo_catalogo');
  if (error) {
    throw new Error(`Erro ao carregar resumo do catálogo: ${error.message}`);
  }

  return data as ResumoCatalogo;
}

export async function carregarLogsCarga(demoMode = false): Promise<CargaLog[]> {
  if (demoMode || !supabase) {
    return demoLogs;
  }

  const { data, error } = await supabase
    .from('op_cargas_log')
    .select('*')
    .order('executado_em', { ascending: false })
    .limit(25);

  if (error) {
    throw new Error(`Erro ao carregar logs de carga: ${error.message}`);
  }

  return (data ?? []) as CargaLog[];
}

export interface DashboardCatalogoResult {
  data: DashboardCatalogoData;
  latencyMs: number;
}

function isProdutoAtivo(p: Produto): boolean {
  return Boolean(
    p.ult_comp &&
      (p.pr_venda ?? 0) > 0 &&
      !(p.status_classif ?? '').toLowerCase().includes('inativ')
  );
}

function isCompraAntiga90d(ultComp: string | null): boolean {
  if (!ultComp) return false;
  const parsed = new Date(`${ultComp.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return false;
  const diffDays = (Date.now() - parsed.getTime()) / (1000 * 60 * 60 * 24);
  return diffDays > 90;
}

function buildDemoRanking(
  list: Produto[],
  getKey: (p: Produto) => string,
  extra?: (p: Produto) => { dpto?: string | null; grupo?: string | null }
): DashboardRankingItem[] {
  const buckets = new Map<
    string,
    {
      nome: string;
      dpto?: string | null;
      grupo?: string | null;
      total_skus: number;
      skus_ativos: number;
      skus_com_ean: number;
      margemSum: number;
      margemCount: number;
      precoSum: number;
      precoCount: number;
    }
  >();

  for (const p of list) {
    const key = getKey(p);
    let b = buckets.get(key);
    if (!b) {
      const ex = extra ? extra(p) : {};
      b = {
        nome: key,
        dpto: ex.dpto,
        grupo: ex.grupo,
        total_skus: 0,
        skus_ativos: 0,
        skus_com_ean: 0,
        margemSum: 0,
        margemCount: 0,
        precoSum: 0,
        precoCount: 0,
      };
      buckets.set(key, b);
    }
    b.total_skus += 1;
    if (isProdutoAtivo(p)) b.skus_ativos += 1;
    if (p.ean && p.ean.trim() !== '') b.skus_com_ean += 1;
    if ((p.pr_venda ?? 0) > 0) {
      b.precoSum += p.pr_venda!;
      b.precoCount += 1;
      if (p.margem !== null) {
        b.margemSum += p.margem;
        b.margemCount += 1;
      }
    }
  }

  return Array.from(buckets.values())
    .sort((a, b) => b.total_skus - a.total_skus || a.nome.localeCompare(b.nome, 'pt-BR'))
    .slice(0, 12)
    .map((b) => ({
      nome: b.nome,
      dpto: b.dpto,
      grupo: b.grupo,
      total_skus: b.total_skus,
      skus_ativos: b.skus_ativos,
      skus_com_ean: b.skus_com_ean,
      margem_media: b.margemCount > 0 ? Number((b.margemSum / b.margemCount).toFixed(2)) : null,
      preco_medio: b.precoCount > 0 ? Number((b.precoSum / b.precoCount).toFixed(2)) : null,
    }));
}

export async function carregarDashboardCatalogo(
  filtros: DashboardFiltrosState,
  demoMode = false
): Promise<DashboardCatalogoResult> {
  const start = performance.now();

  if (demoMode || !supabase) {
    const uniq = (arr: (string | null | undefined)[]) =>
      Array.from(new Set(arr.filter((v): v is string => Boolean(v && v.trim())))).sort((a, b) =>
        a.localeCompare(b, 'pt-BR')
      );

    const byDpto = demoProdutos.filter((p) => !filtros.dpto || p.dpto === filtros.dpto);
    const byGrupo = byDpto.filter((p) => !filtros.grupo || p.grupo === filtros.grupo);
    const bySub = byGrupo.filter((p) => !filtros.subgrupo || p.subgrupo === filtros.subgrupo);
    const byMarca = bySub.filter((p) => !filtros.marca || p.marca === filtros.marca);

    const filtered = demoProdutos.filter((p) => {
      if (filtros.dpto && p.dpto !== filtros.dpto) return false;
      if (filtros.grupo && p.grupo !== filtros.grupo) return false;
      if (filtros.subgrupo && p.subgrupo !== filtros.subgrupo) return false;
      if (filtros.marca && p.marca !== filtros.marca) return false;
      if (filtros.fornec && p.fornec !== filtros.fornec) return false;
      if (filtros.statusClassif && p.status_classif !== filtros.statusClassif) return false;
      if (filtros.unidade !== 'todas' && (p.unidade ?? 'UN').toUpperCase() !== filtros.unidade)
        return false;

      if (filtros.situacao === 'ativos' && !isProdutoAtivo(p)) return false;
      if (filtros.situacao === 'sem_compra' && p.ult_comp !== null) return false;
      if (filtros.situacao === 'sem_compra_90d' && !isCompraAntiga90d(p.ult_comp)) return false;
      if (filtros.situacao === 'sem_preco' && (p.pr_venda ?? 0) > 0) return false;

      const hasEan = Boolean(p.ean && p.ean.trim() !== '');
      if (filtros.eanFiltro === 'com_ean' && !hasEan) return false;
      if (filtros.eanFiltro === 'sem_ean' && hasEan) return false;

      const validPrice = (p.pr_venda ?? 0) > 0;
      const m = p.margem;
      if (filtros.faixaMargem === 'negativa' && !(validPrice && m !== null && m < 0)) return false;
      if (filtros.faixaMargem === 'baixa' && !(validPrice && m !== null && m >= 0 && m < 15))
        return false;
      if (filtros.faixaMargem === 'saudavel' && !(validPrice && m !== null && m >= 15 && m < 30))
        return false;
      if (filtros.faixaMargem === 'alta' && !(validPrice && m !== null && m >= 30)) return false;
      if (filtros.faixaMargem === 'sem_margem' && !(m === null || !validPrice)) return false;

      return true;
    });

    const comMargem = filtered.filter((p) => p.margem !== null && (p.pr_venda ?? 0) > 0);
    const comPreco = filtered.filter((p) => (p.pr_venda ?? 0) > 0);
    const comCusto = filtered.filter((p) => (p.custo_empresa ?? 0) > 0);

    const neg = comMargem.filter((p) => (p.margem ?? 0) < 0).length;
    const baixa = comMargem.filter((p) => (p.margem ?? 0) >= 0 && (p.margem ?? 0) < 15).length;
    const saud = comMargem.filter((p) => (p.margem ?? 0) >= 15 && (p.margem ?? 0) < 30).length;
    const alta = comMargem.filter((p) => (p.margem ?? 0) >= 30).length;
    const semMarg = filtered.length - comMargem.length;

    const datasCompra = filtered
      .map((p) => p.ult_comp)
      .filter((d): d is string => Boolean(d))
      .sort();

    const data: DashboardCatalogoData = {
      kpis: {
        total_skus: filtered.length,
        total_skus_base: demoProdutos.length,
        skus_ativos: filtered.filter(isProdutoAtivo).length,
        skus_sem_compra: filtered.filter((p) => p.ult_comp === null).length,
        skus_compra_antiga_90d: filtered.filter((p) => isCompraAntiga90d(p.ult_comp)).length,
        skus_com_ean: filtered.filter((p) => Boolean(p.ean && p.ean.trim() !== '')).length,
        skus_sem_preco: filtered.filter((p) => (p.pr_venda ?? 0) <= 0).length,
        skus_margem_critica: comMargem.filter((p) => (p.margem ?? 0) < 15).length,
        skus_unitarios: filtered.filter((p) => (p.unidade ?? 'UN').toUpperCase() !== 'KG').length,
        skus_pesaveis: filtered.filter((p) => (p.unidade ?? 'UN').toUpperCase() === 'KG').length,
        margem_media:
          comMargem.length > 0
            ? Number(
                (comMargem.reduce((acc, p) => acc + (p.margem ?? 0), 0) / comMargem.length).toFixed(2)
              )
            : null,
        preco_medio:
          comPreco.length > 0
            ? Number(
                (comPreco.reduce((acc, p) => acc + (p.pr_venda ?? 0), 0) / comPreco.length).toFixed(2)
              )
            : null,
        custo_medio:
          comCusto.length > 0
            ? Number(
                (comCusto.reduce((acc, p) => acc + (p.custo_empresa ?? 0), 0) / comCusto.length).toFixed(2)
              )
            : null,
        total_dptos: uniq(filtered.map((p) => p.dpto)).length,
        total_grupos: uniq(filtered.map((p) => p.grupo)).length,
        total_subgrupos: uniq(filtered.map((p) => p.subgrupo)).length,
        total_marcas: uniq(filtered.map((p) => p.marca)).length,
        total_fornecedores: uniq(filtered.map((p) => p.fornec)).length,
        ultima_atualizacao: new Date().toISOString(),
        ultima_compra_recente: datasCompra[datasCompra.length - 1] ?? null,
      },
      distribuicao_margem: [
        { faixa: 'negativa', label: 'Negativa (< 0%)', quantidade: neg },
        { faixa: 'baixa', label: 'Baixa (0% a 15%)', quantidade: baixa },
        { faixa: 'saudavel', label: 'Saudável (15% a 30%)', quantidade: saud },
        { faixa: 'alta', label: 'Alta (> 30%)', quantidade: alta },
        { faixa: 'sem_margem', label: 'Sem margem / Preço 0', quantidade: semMarg },
      ],
      top_departamentos: buildDemoRanking(filtered, (p) => p.dpto?.trim() || 'Sem Departamento'),
      top_grupos: buildDemoRanking(
        filtered,
        (p) => p.grupo?.trim() || 'Sem Grupo',
        (p) => ({ dpto: p.dpto })
      ),
      top_subgrupos: buildDemoRanking(
        filtered,
        (p) => p.subgrupo?.trim() || 'Sem Subgrupo',
        (p) => ({ grupo: p.grupo })
      ),
      top_marcas: buildDemoRanking(filtered, (p) => p.marca?.trim() || 'Sem Marca'),
      top_fornecedores: buildDemoRanking(filtered, (p) => p.fornec?.trim() || 'Sem Fornecedor'),
      alertas_margem: [...comMargem]
        .sort((a, b) => (a.margem ?? 0) - (b.margem ?? 0))
        .slice(0, 8)
        .map((p) => ({
          codigo: p.codigo,
          descricao: p.descricao,
          marca: p.marca,
          dpto: p.dpto,
          grupo: p.grupo,
          pr_venda: p.pr_venda,
          custo_empresa: p.custo_empresa,
          margem: p.margem,
          ult_comp: p.ult_comp,
        })),
      opcoes: {
        dptos: uniq(demoProdutos.map((p) => p.dpto)),
        grupos: uniq(byDpto.map((p) => p.grupo)),
        subgrupos: uniq(byGrupo.map((p) => p.subgrupo)),
        marcas: uniq(bySub.map((p) => p.marca)),
        fornecedores: uniq(byMarca.map((p) => p.fornec)),
        status_classifs: uniq(demoProdutos.map((p) => p.status_classif)),
      },
    };

    return {
      data,
      latencyMs: Math.max(1, Math.round(performance.now() - start)),
    };
  }

  const { data, error } = await supabase.rpc('dashboard_catalogo', {
    p_dpto: filtros.dpto || null,
    p_grupo: filtros.grupo || null,
    p_subgrupo: filtros.subgrupo || null,
    p_marca: filtros.marca || null,
    p_fornec: filtros.fornec || null,
    p_status_classif: filtros.statusClassif || null,
    p_situacao: filtros.situacao || 'todos',
    p_ean_filtro: filtros.eanFiltro || 'todos',
    p_faixa_margem: filtros.faixaMargem || 'todas',
    p_unidade: filtros.unidade || 'todas',
  });

  if (error) {
    throw new Error(`Erro ao carregar dashboard do catálogo: ${error.message}`);
  }

  return {
    data: data as DashboardCatalogoData,
    latencyMs: Math.max(1, Math.round(performance.now() - start)),
  };
}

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
  latencyMs: number;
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
  });

  if (error) {
    throw new Error(`Erro ao consultar catálogo: ${error.message}`);
  }

  return {
    produtos: (data ?? []) as Produto[],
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

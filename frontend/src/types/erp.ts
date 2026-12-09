export interface Produto {
  codigo: number;
  ean: string | null;
  descricao: string;
  descr_pdv: string | null;
  marca: string | null;
  dpto: string | null;
  grupo: string | null;
  subgrupo: string | null;
  unidade: string | null;
  peso_liq: number | null;
  pr_venda: number | null;
  custo_empresa: number | null;
  margem: number | null;
  pr_sug: number | null;
  pr_min: number | null;
  ult_comp: string | null;
  fornec: string | null;
  status_classif: string | null;
  atualizado_em: string | null;
}

export type TipoLista = 'contagem' | 'rebaixa' | 'orcamento' | 'auditoria';
export type StatusLista = 'aberta' | 'enviada' | 'concluida' | 'cancelada';
export type MotivoRebaixa = 'Validade Próxima' | 'Avaria' | 'Giro Baixo' | 'Outro';

export interface OpLista {
  id: string;
  titulo: string;
  tipo: TipoLista;
  loja: string | null;
  status: StatusLista;
  observacao: string | null;
  criado_por: string | null;
  criado_em: string;
  atualizado_em: string;
  itens_count?: number;
}

export interface OpListaItem {
  id: string;
  lista_id: string;
  produto_codigo: number;
  quantidade: number;
  preco_atual: number | null;
  preco_sugerido_rebaixa: number | null;
  motivo_rebaixa: MotivoRebaixa | null;
  data_validade: string | null;
  observacao: string | null;
  adicionado_em: string;
  produto?: Produto;
}

export interface CargaLog {
  id: string;
  arquivo: string;
  aba: string | null;
  total_lido: number;
  total_enviado: number;
  total_erros: number;
  duracao_segundos: number | null;
  status: 'sucesso' | 'parcial' | 'erro';
  mensagem: string | null;
  executado_em: string;
}

export interface FiltrosCascata {
  dptos: string[];
  grupos: string[];
  subgrupos: string[];
  marcas: string[];
}

export interface FiltrosCatalogoState {
  dpto: string;
  grupo: string;
  subgrupo: string;
  marca: string;
  unidade: '' | 'UN' | 'KG';
  apenasAtivos: boolean;
}

export interface ResumoCatalogo {
  total_skus: number;
  skus_ativos: number;
  skus_sem_compra: number;
  skus_com_ean: number;
  margem_media: number | null;
  total_dptos: number;
  ultima_atualizacao: string | null;
}

export type SituacaoDashboard = 'todos' | 'ativos' | 'sem_compra' | 'sem_compra_90d' | 'sem_preco';
export type EanFiltroDashboard = 'todos' | 'com_ean' | 'sem_ean';
export type FaixaMargemDashboard = 'todas' | 'negativa' | 'baixa' | 'saudavel' | 'alta' | 'sem_margem';
export type UnidadeFiltroDashboard = 'todas' | 'UN' | 'KG';

export interface DashboardFiltrosState {
  dpto: string;
  grupo: string;
  subgrupo: string;
  marca: string;
  fornec: string;
  statusClassif: string;
  situacao: SituacaoDashboard;
  eanFiltro: EanFiltroDashboard;
  faixaMargem: FaixaMargemDashboard;
  unidade: UnidadeFiltroDashboard;
}

export interface DashboardKpis {
  total_skus: number;
  total_skus_base: number;
  skus_ativos: number;
  skus_sem_compra: number;
  skus_compra_antiga_90d: number;
  skus_com_ean: number;
  skus_sem_preco: number;
  skus_margem_critica: number;
  skus_unitarios?: number;
  skus_pesaveis?: number;
  margem_media: number | null;
  preco_medio: number | null;
  custo_medio: number | null;
  total_dptos: number;
  total_grupos: number;
  total_subgrupos: number;
  total_marcas: number;
  total_fornecedores: number;
  ultima_atualizacao: string | null;
  ultima_compra_recente: string | null;
}

export interface DistribuicaoMargemItem {
  faixa: Exclude<FaixaMargemDashboard, 'todas'>;
  label: string;
  quantidade: number;
}

export interface DashboardRankingItem {
  nome: string;
  dpto?: string | null;
  grupo?: string | null;
  total_skus: number;
  skus_ativos: number;
  skus_com_ean: number;
  margem_media: number | null;
  preco_medio: number | null;
}

export interface DashboardAlertaMargem {
  codigo: number;
  descricao: string;
  marca: string | null;
  dpto: string | null;
  grupo: string | null;
  pr_venda: number | null;
  custo_empresa: number | null;
  margem: number | null;
  ult_comp: string | null;
}

export interface DashboardOpcoesFiltros {
  dptos: string[];
  grupos: string[];
  subgrupos: string[];
  marcas: string[];
  fornecedores: string[];
  status_classifs: string[];
}

export interface DashboardCatalogoData {
  kpis: DashboardKpis;
  distribuicao_margem: DistribuicaoMargemItem[];
  top_departamentos: DashboardRankingItem[];
  top_grupos: DashboardRankingItem[];
  top_subgrupos: DashboardRankingItem[];
  top_marcas: DashboardRankingItem[];
  top_fornecedores: DashboardRankingItem[];
  alertas_margem: DashboardAlertaMargem[];
  opcoes: DashboardOpcoesFiltros;
}

export type SortField =
  | 'codigo'
  | 'descricao'
  | 'marca'
  | 'pr_venda'
  | 'custo_empresa'
  | 'margem'
  | 'pr_min'
  | 'ult_comp';

export type SortDirection = 'asc' | 'desc';

export type ActiveTab = 'catalogo' | 'listas' | 'status';

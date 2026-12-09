-- ============================================================================
-- LAKAN OS - Schema PostgreSQL / Supabase para ERP de Varejo Alimentar
-- Performance alvo: < 50 ms em ~30.000+ SKUs com busca trigram + unaccent
-- ============================================================================

-- 1. Extensões necessárias
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS unaccent;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 2. Função imutável f_unaccent (necessária para coluna gerada e índice GIN)
CREATE OR REPLACE FUNCTION public.f_unaccent(input_text TEXT)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
PARALLEL SAFE
STRICT
SET search_path = public, extensions
AS $$
  SELECT unaccent(input_text);
$$;

-- 3. Trigger genérica para manter atualizado_em sincronizado
CREATE OR REPLACE FUNCTION public.trg_set_atualizado_em()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.atualizado_em := now();
  RETURN NEW;
END;
$$;

-- ============================================================================
-- TABELA: cad_produtos (Catálogo Mestre Padronizado)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.cad_produtos (
  codigo          BIGINT PRIMARY KEY,
  ean             TEXT,
  descricao       TEXT NOT NULL,
  descr_pdv       TEXT,
  marca           TEXT,
  dpto            TEXT,
  grupo           TEXT,
  subgrupo        TEXT,
  unidade         TEXT,
  peso_liq        NUMERIC(12, 4),
  pr_venda        NUMERIC(12, 2),
  custo_empresa   NUMERIC(12, 4),
  margem          NUMERIC(8, 4),
  pr_sug          NUMERIC(12, 2),
  pr_min          NUMERIC(12, 2),
  ult_comp        DATE,
  fornec          TEXT,
  status_classif  TEXT,
  atualizado_em   TIMESTAMPTZ NOT NULL DEFAULT now(),
  busca_norm      TEXT GENERATED ALWAYS AS (
    lower(
      public.f_unaccent(
        coalesce(codigo::TEXT, '') || ' ' ||
        coalesce(ean, '') || ' ' ||
        coalesce(descricao, '') || ' ' ||
        coalesce(marca, '')
      )
    )
  ) STORED
);

COMMENT ON TABLE public.cad_produtos IS 'Catálogo mestre padronizado de SKUs do varejo alimentar.';
COMMENT ON COLUMN public.cad_produtos.custo_empresa IS 'Dado sensível comercial - protegido via RLS (somente authenticated).';
COMMENT ON COLUMN public.cad_produtos.margem IS 'Margem comercial (%) - protegida via RLS (somente authenticated).';

DROP TRIGGER IF EXISTS set_atualizado_em_cad_produtos ON public.cad_produtos;
CREATE TRIGGER set_atualizado_em_cad_produtos
  BEFORE UPDATE ON public.cad_produtos
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_set_atualizado_em();

-- Índices de alta performance (< 50 ms)
CREATE INDEX IF NOT EXISTS idx_cad_produtos_busca_norm_trgm
  ON public.cad_produtos USING GIN (busca_norm gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_cad_produtos_ean
  ON public.cad_produtos (ean)
  WHERE ean IS NOT NULL AND ean <> '';

CREATE INDEX IF NOT EXISTS idx_cad_produtos_hierarquia
  ON public.cad_produtos (dpto, grupo, subgrupo);

CREATE INDEX IF NOT EXISTS idx_cad_produtos_marca
  ON public.cad_produtos (marca)
  WHERE marca IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_cad_produtos_ult_comp
  ON public.cad_produtos (ult_comp DESC NULLS LAST);

CREATE INDEX IF NOT EXISTS idx_cad_produtos_fornec
  ON public.cad_produtos (fornec)
  WHERE fornec IS NOT NULL AND fornec <> '';

CREATE INDEX IF NOT EXISTS idx_cad_produtos_status_classif
  ON public.cad_produtos (status_classif)
  WHERE status_classif IS NOT NULL AND status_classif <> '';

CREATE INDEX IF NOT EXISTS idx_cad_produtos_unidade
  ON public.cad_produtos (unidade);

-- Validação canônica de Unidade de Venda: KG (apenas pesáveis) vs UN (unitários)
CREATE OR REPLACE FUNCTION public.normalizar_unidade_venda(
  p_descricao TEXT,
  p_unidade   TEXT DEFAULT NULL,
  p_ean       TEXT DEFAULT NULL,
  p_peso_liq  NUMERIC DEFAULT NULL,
  p_dpto      TEXT DEFAULT NULL
)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
PARALLEL SAFE
SET search_path = public
AS $fn$
  SELECT CASE
    WHEN (
      (
        upper(coalesce(p_descricao, '')) ~ '(^|[^A-Z0-9])(KG|QUILO)($|[^A-Z0-9])'
        AND upper(coalesce(p_descricao, '')) !~ '[0-9]+([.,][0-9]+)?\s*(KG|QUILO)($|[^A-Z0-9])'
      )
      OR upper(coalesce(p_descricao, '')) ~ '(^|[^A-Z0-9])GRANEL($|[^A-Z0-9])'
    )
    AND upper(coalesce(p_descricao, '')) !~ '(^|[^A-Z])(UN|UND|UNID|CADA|MACO|PCT\s*[0-9]|PTE\s*[0-9]|C/[0-9]+)([^A-Z0-9]|$)'
    THEN 'KG'
    WHEN coalesce(p_dpto, '') IN ('Açougue', 'Peixaria')
      AND (btrim(coalesce(p_ean, '')) = '' OR length(btrim(coalesce(p_ean, ''))) <= 7 OR btrim(coalesce(p_ean, '')) LIKE '2%')
      AND upper(btrim(coalesce(p_unidade, ''))) IN ('', 'KG')
      AND coalesce(p_peso_liq, 0) IN (0, 1)
      AND upper(coalesce(p_descricao, '')) !~ '[0-9]+([.,][0-9]+)?\s*(G|GR|KG|ML|L|LT|UN|UND)($|[^A-Z0-9])'
      AND upper(coalesce(p_descricao, '')) !~ '(^|[^A-Z])(UN|UND|UNID|PCT|PTE|PT|CX|CAIXA|BDJ|BANDEJA|KIT|CADA|LTA|LATA|GFA|PET|FD|SC)([^A-Z]|$)'
    THEN 'KG'
    ELSE 'UN'
  END;
$fn$;

CREATE OR REPLACE FUNCTION public.calcular_margem_comercial(
  p_pr_venda      NUMERIC,
  p_custo_empresa NUMERIC
)
RETURNS NUMERIC
LANGUAGE sql
IMMUTABLE
PARALLEL SAFE
SET search_path = public
AS $fn$
  SELECT CASE
    WHEN coalesce(p_pr_venda, 0) > 0 AND coalesce(p_custo_empresa, 0) > 0 THEN
      GREATEST(
        -999.99::numeric,
        LEAST(
          99.99::numeric,
          round(((p_pr_venda - p_custo_empresa) / p_pr_venda) * 100.0, 2)
        )
      )
    ELSE NULL
  END;
$fn$;

CREATE OR REPLACE FUNCTION public.trg_normalizar_unidade_cad_produtos()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $fn$
BEGIN
  NEW.unidade := public.normalizar_unidade_venda(
    NEW.descricao,
    NEW.unidade,
    NEW.ean,
    NEW.peso_liq,
    NEW.dpto
  );
  NEW.margem := public.calcular_margem_comercial(
    NEW.pr_venda,
    NEW.custo_empresa
  );
  RETURN NEW;
END;
$fn$;

DROP TRIGGER IF EXISTS normalizar_unidade_cad_produtos ON public.cad_produtos;
CREATE TRIGGER normalizar_unidade_cad_produtos
  BEFORE INSERT OR UPDATE ON public.cad_produtos
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_normalizar_unidade_cad_produtos();

-- ============================================================================
-- TABELA: op_listas (Contagens, Pedidos de Rebaixa, Orçamentos e Auditorias)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.op_listas (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  titulo         TEXT NOT NULL,
  tipo           TEXT NOT NULL CHECK (tipo IN ('contagem', 'rebaixa', 'orcamento', 'auditoria')),
  loja           TEXT,
  status         TEXT NOT NULL DEFAULT 'aberta' CHECK (status IN ('aberta', 'enviada', 'concluida', 'cancelada')),
  observacao     TEXT,
  criado_por     UUID REFERENCES auth.users(id) DEFAULT auth.uid(),
  criado_em      TIMESTAMPTZ NOT NULL DEFAULT now(),
  atualizado_em  TIMESTAMPTZ NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS set_atualizado_em_op_listas ON public.op_listas;
CREATE TRIGGER set_atualizado_em_op_listas
  BEFORE UPDATE ON public.op_listas
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_set_atualizado_em();

CREATE INDEX IF NOT EXISTS idx_op_listas_status_tipo
  ON public.op_listas (status, tipo, atualizado_em DESC);

CREATE INDEX IF NOT EXISTS idx_op_listas_criado_por
  ON public.op_listas (criado_por);

-- ============================================================================
-- TABELA: op_lista_itens (Itens vinculados a uma lista operacional)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.op_lista_itens (
  id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  lista_id                UUID NOT NULL REFERENCES public.op_listas(id) ON DELETE CASCADE,
  produto_codigo          BIGINT NOT NULL REFERENCES public.cad_produtos(codigo) ON DELETE RESTRICT,
  quantidade              NUMERIC(12, 3) NOT NULL DEFAULT 1 CHECK (quantidade > 0),
  preco_atual             NUMERIC(12, 2),
  preco_sugerido_rebaixa  NUMERIC(12, 2),
  motivo_rebaixa          TEXT CHECK (
    motivo_rebaixa IS NULL OR
    motivo_rebaixa IN ('Validade Próxima', 'Avaria', 'Giro Baixo', 'Outro')
  ),
  data_validade           DATE,
  observacao              TEXT,
  adicionado_em           TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_op_lista_itens_lista_id
  ON public.op_lista_itens (lista_id, adicionado_em DESC);

CREATE INDEX IF NOT EXISTS idx_op_lista_itens_produto_codigo
  ON public.op_lista_itens (produto_codigo);

-- ============================================================================
-- TABELA: op_cargas_log (Auditoria das importações ETL do Excel)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.op_cargas_log (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  arquivo           TEXT NOT NULL,
  aba               TEXT,
  total_lido        INTEGER NOT NULL DEFAULT 0,
  total_enviado     INTEGER NOT NULL DEFAULT 0,
  total_erros       INTEGER NOT NULL DEFAULT 0,
  duracao_segundos  NUMERIC(10, 2),
  status            TEXT NOT NULL CHECK (status IN ('sucesso', 'parcial', 'erro')),
  mensagem          TEXT,
  executado_em      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_op_cargas_log_executado_em
  ON public.op_cargas_log (executado_em DESC);

-- ============================================================================
-- RPC: buscar_produtos
-- Prioriza busca exata por codigo ou ean, seguida de busca parcial normalizada
-- em busca_norm (suporte multi-palavra), ordenando por ult_comp DESC NULLS LAST
-- ============================================================================
CREATE OR REPLACE FUNCTION public.buscar_produtos(
  termo           TEXT DEFAULT NULL,
  p_dpto          TEXT DEFAULT NULL,
  p_grupo         TEXT DEFAULT NULL,
  p_marca         TEXT DEFAULT NULL,
  p_limite        INT DEFAULT 100,
  p_subgrupo      TEXT DEFAULT NULL,
  p_apenas_ativos BOOLEAN DEFAULT FALSE,
  p_unidade       TEXT DEFAULT NULL
)
RETURNS TABLE (
  codigo          BIGINT,
  ean             TEXT,
  descricao       TEXT,
  descr_pdv       TEXT,
  marca           TEXT,
  dpto            TEXT,
  grupo           TEXT,
  subgrupo        TEXT,
  unidade         TEXT,
  peso_liq        NUMERIC,
  pr_venda        NUMERIC,
  custo_empresa   NUMERIC,
  margem          NUMERIC,
  pr_sug          NUMERIC,
  pr_min          NUMERIC,
  ult_comp        DATE,
  fornec          TEXT,
  status_classif  TEXT,
  atualizado_em   TIMESTAMPTZ
)
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = public, extensions
AS $$
DECLARE
  v_termo_raw   TEXT := NULLIF(btrim(coalesce(termo, '')), '');
  v_termo_norm  TEXT;
  v_codigo      BIGINT := NULL;
  v_tokens      TEXT[];
  v_limite      INT := LEAST(GREATEST(coalesce(p_limite, 100), 1), 500);
  v_unidade     TEXT := NULLIF(upper(btrim(coalesce(p_unidade, ''))), '');
BEGIN
  IF v_termo_raw IS NOT NULL THEN
    v_termo_norm := lower(public.f_unaccent(v_termo_raw));
    v_tokens := array_remove(regexp_split_to_array(v_termo_norm, '\s+'), '');

    IF v_termo_raw ~ '^[0-9]{1,18}$' THEN
      v_codigo := v_termo_raw::BIGINT;
    END IF;
  END IF;

  RETURN QUERY
  WITH exatos AS (
    SELECT
      p.codigo, p.ean, p.descricao, p.descr_pdv, p.marca,
      p.dpto, p.grupo, p.subgrupo, p.unidade, p.peso_liq,
      p.pr_venda, p.custo_empresa, p.margem, p.pr_sug, p.pr_min,
      p.ult_comp, p.fornec, p.status_classif, p.atualizado_em,
      0 AS prioridade
    FROM public.cad_produtos p
    WHERE v_termo_raw IS NOT NULL
      AND (
        (v_codigo IS NOT NULL AND p.codigo = v_codigo)
        OR p.ean = v_termo_raw
      )
      AND (p_dpto IS NULL OR p.dpto = p_dpto)
      AND (p_grupo IS NULL OR p.grupo = p_grupo)
      AND (p_subgrupo IS NULL OR p.subgrupo = p_subgrupo)
      AND (p_marca IS NULL OR p.marca = p_marca)
      AND (v_unidade IS NULL OR upper(coalesce(p.unidade, 'UN')) = v_unidade)
      AND (
        NOT p_apenas_ativos
        OR (
          p.ult_comp IS NOT NULL
          AND coalesce(p.pr_venda, 0) > 0
          AND coalesce(lower(p.status_classif), '') NOT LIKE '%inativ%'
        )
      )
  ),
  parciais AS (
    SELECT
      p.codigo, p.ean, p.descricao, p.descr_pdv, p.marca,
      p.dpto, p.grupo, p.subgrupo, p.unidade, p.peso_liq,
      p.pr_venda, p.custo_empresa, p.margem, p.pr_sug, p.pr_min,
      p.ult_comp, p.fornec, p.status_classif, p.atualizado_em,
      1 AS prioridade
    FROM public.cad_produtos p
    WHERE (
      v_termo_raw IS NULL
      OR (
        array_length(v_tokens, 1) >= 1
        AND p.busca_norm LIKE '%' || v_tokens[1] || '%'
        AND NOT EXISTS (
          SELECT 1
          FROM unnest(v_tokens) AS tok
          WHERE p.busca_norm NOT LIKE '%' || tok || '%'
        )
      )
    )
    AND (p_dpto IS NULL OR p.dpto = p_dpto)
    AND (p_grupo IS NULL OR p.grupo = p_grupo)
    AND (p_subgrupo IS NULL OR p.subgrupo = p_subgrupo)
    AND (p_marca IS NULL OR p.marca = p_marca)
    AND (v_unidade IS NULL OR upper(coalesce(p.unidade, 'UN')) = v_unidade)
    AND (
      NOT p_apenas_ativos
      OR (
        p.ult_comp IS NOT NULL
        AND coalesce(p.pr_venda, 0) > 0
        AND coalesce(lower(p.status_classif), '') NOT LIKE '%inativ%'
      )
    )
    AND NOT EXISTS (
      SELECT 1 FROM exatos e WHERE e.codigo = p.codigo
    )
    ORDER BY p.ult_comp DESC NULLS LAST, p.descricao ASC
    LIMIT v_limite
  ),
  combinados AS (
    SELECT * FROM exatos
    UNION ALL
    SELECT * FROM parciais
  )
  SELECT
    c.codigo, c.ean, c.descricao, c.descr_pdv, c.marca,
    c.dpto, c.grupo, c.subgrupo, c.unidade, c.peso_liq,
    c.pr_venda, c.custo_empresa, c.margem, c.pr_sug, c.pr_min,
    c.ult_comp, c.fornec, c.status_classif, c.atualizado_em
  FROM combinados c
  ORDER BY c.prioridade ASC, c.ult_comp DESC NULLS LAST, c.descricao ASC
  LIMIT v_limite;
END;
$$;

-- ============================================================================
-- RPC: buscar_produtos_paginado
-- Paginação real e ordenação server-side sobre todo o catálogo (28k+ SKUs)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.buscar_produtos_paginado(
  termo           TEXT DEFAULT NULL,
  p_dpto          TEXT DEFAULT NULL,
  p_grupo         TEXT DEFAULT NULL,
  p_marca         TEXT DEFAULT NULL,
  p_subgrupo      TEXT DEFAULT NULL,
  p_apenas_ativos BOOLEAN DEFAULT FALSE,
  p_unidade       TEXT DEFAULT NULL,
  p_sort_field    TEXT DEFAULT 'ult_comp',
  p_sort_dir      TEXT DEFAULT 'desc',
  p_limite        INT DEFAULT 100,
  p_offset        INT DEFAULT 0
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = public, extensions
AS $fn$
DECLARE
  v_termo_raw   TEXT := NULLIF(btrim(coalesce(termo, '')), '');
  v_termo_norm  TEXT;
  v_codigo      BIGINT := NULL;
  v_tokens      TEXT[];
  v_limite      INT := LEAST(GREATEST(coalesce(p_limite, 100), 1), 500);
  v_offset      INT := GREATEST(coalesce(p_offset, 0), 0);
  v_unidade     TEXT := NULLIF(upper(btrim(coalesce(p_unidade, ''))), '');
  v_sort_field  TEXT := coalesce(nullif(lower(btrim(p_sort_field)), ''), 'ult_comp');
  v_sort_dir    TEXT := CASE WHEN lower(coalesce(p_sort_dir, 'desc')) = 'asc' THEN 'asc' ELSE 'desc' END;
  v_total       BIGINT := 0;
  v_items       JSONB := '[]'::jsonb;
BEGIN
  IF v_termo_raw IS NOT NULL THEN
    v_termo_norm := lower(public.f_unaccent(v_termo_raw));
    v_tokens := array_remove(regexp_split_to_array(v_termo_norm, '\s+'), '');
    IF v_termo_raw ~ '^[0-9]{1,18}$' THEN
      v_codigo := v_termo_raw::BIGINT;
    END IF;
  END IF;

  WITH filtrados AS (
    SELECT
      p.codigo, p.ean, p.descricao, p.descr_pdv, p.marca,
      p.dpto, p.grupo, p.subgrupo, p.unidade, p.peso_liq,
      p.pr_venda, p.custo_empresa, p.margem, p.pr_sug, p.pr_min,
      p.ult_comp, p.fornec, p.status_classif, p.atualizado_em,
      CASE
        WHEN v_termo_raw IS NOT NULL AND ((v_codigo IS NOT NULL AND p.codigo = v_codigo) OR p.ean = v_termo_raw)
        THEN 0 ELSE 1
      END AS prioridade
    FROM public.cad_produtos p
    WHERE (p_dpto IS NULL OR p.dpto = p_dpto)
      AND (p_grupo IS NULL OR p.grupo = p_grupo)
      AND (p_subgrupo IS NULL OR p.subgrupo = p_subgrupo)
      AND (p_marca IS NULL OR p.marca = p_marca)
      AND (v_unidade IS NULL OR upper(coalesce(p.unidade, 'UN')) = v_unidade)
      AND (
        NOT p_apenas_ativos
        OR (p.ult_comp IS NOT NULL AND coalesce(p.pr_venda, 0) > 0 AND coalesce(lower(p.status_classif), '') NOT LIKE '%inativ%')
      )
      AND (
        v_termo_raw IS NULL
        OR (v_codigo IS NOT NULL AND p.codigo = v_codigo)
        OR p.ean = v_termo_raw
        OR (
          array_length(v_tokens, 1) >= 1
          AND p.busca_norm LIKE '%' || v_tokens[1] || '%'
          AND NOT EXISTS (SELECT 1 FROM unnest(v_tokens) AS tok WHERE p.busca_norm NOT LIKE '%' || tok || '%')
        )
      )
  ),
  contagem AS (
    SELECT count(*) AS total FROM filtrados
  ),
  pagina AS (
    SELECT
      f.codigo, f.ean, f.descricao, f.descr_pdv, f.marca,
      f.dpto, f.grupo, f.subgrupo, f.unidade, f.peso_liq,
      f.pr_venda, f.custo_empresa, f.margem, f.pr_sug, f.pr_min,
      f.ult_comp, f.fornec, f.status_classif, f.atualizado_em
    FROM filtrados f
    ORDER BY
      f.prioridade ASC,
      CASE WHEN v_sort_field = 'codigo'        AND v_sort_dir = 'asc'  THEN f.codigo END ASC NULLS LAST,
      CASE WHEN v_sort_field = 'codigo'        AND v_sort_dir = 'desc' THEN f.codigo END DESC NULLS LAST,
      CASE WHEN v_sort_field = 'descricao'     AND v_sort_dir = 'asc'  THEN f.descricao END ASC NULLS LAST,
      CASE WHEN v_sort_field = 'descricao'     AND v_sort_dir = 'desc' THEN f.descricao END DESC NULLS LAST,
      CASE WHEN v_sort_field = 'marca'         AND v_sort_dir = 'asc'  THEN f.marca END ASC NULLS LAST,
      CASE WHEN v_sort_field = 'marca'         AND v_sort_dir = 'desc' THEN f.marca END DESC NULLS LAST,
      CASE WHEN v_sort_field = 'pr_venda'      AND v_sort_dir = 'asc'  THEN f.pr_venda END ASC NULLS LAST,
      CASE WHEN v_sort_field = 'pr_venda'      AND v_sort_dir = 'desc' THEN f.pr_venda END DESC NULLS LAST,
      CASE WHEN v_sort_field = 'custo_empresa' AND v_sort_dir = 'asc'  THEN f.custo_empresa END ASC NULLS LAST,
      CASE WHEN v_sort_field = 'custo_empresa' AND v_sort_dir = 'desc' THEN f.custo_empresa END DESC NULLS LAST,
      CASE WHEN v_sort_field = 'margem'        AND v_sort_dir = 'asc'  THEN f.margem END ASC NULLS LAST,
      CASE WHEN v_sort_field = 'margem'        AND v_sort_dir = 'desc' THEN f.margem END DESC NULLS LAST,
      CASE WHEN v_sort_field = 'pr_min'        AND v_sort_dir = 'asc'  THEN f.pr_min END ASC NULLS LAST,
      CASE WHEN v_sort_field = 'pr_min'        AND v_sort_dir = 'desc' THEN f.pr_min END DESC NULLS LAST,
      CASE WHEN v_sort_field = 'ult_comp'      AND v_sort_dir = 'asc'  THEN f.ult_comp END ASC NULLS LAST,
      CASE WHEN v_sort_field = 'ult_comp'      AND v_sort_dir = 'desc' THEN f.ult_comp END DESC NULLS LAST,
      f.descricao ASC,
      f.codigo ASC
    LIMIT v_limite
    OFFSET v_offset
  )
  SELECT
    (SELECT total FROM contagem),
    coalesce((SELECT jsonb_agg(row_to_json(pagina)) FROM pagina), '[]'::jsonb)
  INTO v_total, v_items;

  RETURN jsonb_build_object(
    'total', v_total,
    'items', v_items
  );
END;
$fn$;

-- ============================================================================
-- RPC: listar_filtros_cascata
-- Retorna listas distintas ordenadas de Depto > Grupo > Subgrupo > Marca
-- ============================================================================
CREATE OR REPLACE FUNCTION public.listar_filtros_cascata(
  p_dpto      TEXT DEFAULT NULL,
  p_grupo     TEXT DEFAULT NULL,
  p_subgrupo  TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT jsonb_build_object(
    'dptos', coalesce((
      SELECT jsonb_agg(dpto ORDER BY dpto)
      FROM (
        SELECT DISTINCT dpto
        FROM public.cad_produtos
        WHERE dpto IS NOT NULL AND dpto <> ''
      ) t
    ), '[]'::jsonb),
    'grupos', coalesce((
      SELECT jsonb_agg(grupo ORDER BY grupo)
      FROM (
        SELECT DISTINCT grupo
        FROM public.cad_produtos
        WHERE grupo IS NOT NULL AND grupo <> ''
          AND (p_dpto IS NULL OR dpto = p_dpto)
      ) t
    ), '[]'::jsonb),
    'subgrupos', coalesce((
      SELECT jsonb_agg(subgrupo ORDER BY subgrupo)
      FROM (
        SELECT DISTINCT subgrupo
        FROM public.cad_produtos
        WHERE subgrupo IS NOT NULL AND subgrupo <> ''
          AND (p_dpto IS NULL OR dpto = p_dpto)
          AND (p_grupo IS NULL OR grupo = p_grupo)
      ) t
    ), '[]'::jsonb),
    'marcas', coalesce((
      SELECT jsonb_agg(marca ORDER BY marca)
      FROM (
        SELECT DISTINCT marca
        FROM public.cad_produtos
        WHERE marca IS NOT NULL AND marca <> ''
          AND (p_dpto IS NULL OR dpto = p_dpto)
          AND (p_grupo IS NULL OR grupo = p_grupo)
          AND (p_subgrupo IS NULL OR subgrupo = p_subgrupo)
      ) t
    ), '[]'::jsonb)
  );
$$;

-- ============================================================================
-- RPC: resumo_catalogo
-- KPIs executivos do catálogo para o painel de status
-- ============================================================================
CREATE OR REPLACE FUNCTION public.resumo_catalogo()
RETURNS JSONB
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT jsonb_build_object(
    'total_skus', (SELECT count(*) FROM public.cad_produtos),
    'skus_ativos', (
      SELECT count(*)
      FROM public.cad_produtos
      WHERE ult_comp IS NOT NULL
        AND coalesce(pr_venda, 0) > 0
        AND coalesce(lower(status_classif), '') NOT LIKE '%inativ%'
    ),
    'skus_sem_compra', (
      SELECT count(*)
      FROM public.cad_produtos
      WHERE ult_comp IS NULL
    ),
    'skus_com_ean', (
      SELECT count(*)
      FROM public.cad_produtos
      WHERE ean IS NOT NULL AND ean <> ''
    ),
    'margem_media', (
      SELECT round(avg(margem)::numeric, 2)
      FROM public.cad_produtos
      WHERE margem IS NOT NULL AND pr_venda > 0
    ),
    'total_dptos', (
      SELECT count(DISTINCT dpto)
      FROM public.cad_produtos
      WHERE dpto IS NOT NULL AND dpto <> ''
    ),
    'ultima_atualizacao', (
      SELECT max(atualizado_em) FROM public.cad_produtos
    )
  );
$$;

-- ============================================================================
-- RPC: dashboard_catalogo
-- Agregação analítica completa com filtros em cascata (Depto, Grupo, Subgrupo,
-- Marca, Fornecedor, Status Classificação, Situação, EAN e Faixa de Margem)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.dashboard_catalogo(
  p_dpto           TEXT DEFAULT NULL,
  p_grupo          TEXT DEFAULT NULL,
  p_subgrupo       TEXT DEFAULT NULL,
  p_marca          TEXT DEFAULT NULL,
  p_fornec         TEXT DEFAULT NULL,
  p_status_classif TEXT DEFAULT NULL,
  p_situacao       TEXT DEFAULT 'todos',
  p_ean_filtro     TEXT DEFAULT 'todos',
  p_faixa_margem   TEXT DEFAULT 'todas',
  p_unidade        TEXT DEFAULT 'todas'
)
RETURNS JSONB
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  WITH base AS (
    SELECT
      p.codigo,
      p.ean,
      p.descricao,
      p.marca,
      p.dpto,
      p.grupo,
      p.subgrupo,
      p.fornec,
      p.unidade,
      p.status_classif,
      p.pr_venda,
      p.custo_empresa,
      p.margem,
      p.ult_comp,
      p.atualizado_em,
      (
        p.ult_comp IS NOT NULL
        AND coalesce(p.pr_venda, 0) > 0
        AND coalesce(lower(p.status_classif), '') NOT LIKE '%inativ%'
      ) AS is_ativo,
      (p.ean IS NOT NULL AND btrim(p.ean) <> '') AS has_ean,
      (p.ult_comp IS NOT NULL AND p.ult_comp < (CURRENT_DATE - INTERVAL '90 days')::date) AS is_compra_antiga
    FROM public.cad_produtos p
    WHERE (p_dpto IS NULL OR p.dpto = p_dpto)
      AND (p_grupo IS NULL OR p.grupo = p_grupo)
      AND (p_subgrupo IS NULL OR p.subgrupo = p_subgrupo)
      AND (p_marca IS NULL OR p.marca = p_marca)
      AND (v_unidade IS NULL OR upper(coalesce(p.unidade, 'UN')) = v_unidade)
      AND (p_fornec IS NULL OR p.fornec = p_fornec)
      AND (p_status_classif IS NULL OR p.status_classif = p_status_classif)
      AND (
        coalesce(p_unidade, 'todas') = 'todas'
        OR upper(coalesce(p.unidade, 'UN')) = upper(p_unidade)
      )
      AND (
        coalesce(p_situacao, 'todos') = 'todos'
        OR (
          p_situacao = 'ativos'
          AND p.ult_comp IS NOT NULL
          AND coalesce(p.pr_venda, 0) > 0
          AND coalesce(lower(p.status_classif), '') NOT LIKE '%inativ%'
        )
        OR (p_situacao = 'sem_compra' AND p.ult_comp IS NULL)
        OR (
          p_situacao = 'sem_compra_90d'
          AND p.ult_comp IS NOT NULL
          AND p.ult_comp < (CURRENT_DATE - INTERVAL '90 days')::date
        )
        OR (p_situacao = 'sem_preco' AND coalesce(p.pr_venda, 0) <= 0)
      )
      AND (
        coalesce(p_ean_filtro, 'todos') = 'todos'
        OR (p_ean_filtro = 'com_ean' AND p.ean IS NOT NULL AND btrim(p.ean) <> '')
        OR (p_ean_filtro = 'sem_ean' AND (p.ean IS NULL OR btrim(p.ean) = ''))
      )
      AND (
        coalesce(p_faixa_margem, 'todas') = 'todas'
        OR (p_faixa_margem = 'negativa' AND p.margem IS NOT NULL AND coalesce(p.pr_venda, 0) > 0 AND p.margem < 0)
        OR (p_faixa_margem = 'baixa' AND p.margem IS NOT NULL AND coalesce(p.pr_venda, 0) > 0 AND p.margem >= 0 AND p.margem < 15)
        OR (p_faixa_margem = 'saudavel' AND p.margem IS NOT NULL AND coalesce(p.pr_venda, 0) > 0 AND p.margem >= 15 AND p.margem < 30)
        OR (p_faixa_margem = 'alta' AND p.margem IS NOT NULL AND coalesce(p.pr_venda, 0) > 0 AND p.margem >= 30)
        OR (p_faixa_margem = 'sem_margem' AND (p.margem IS NULL OR coalesce(p.pr_venda, 0) <= 0))
      )
  )
  SELECT jsonb_build_object(
    'kpis', (
      SELECT jsonb_build_object(
        'total_skus', count(*),
        'total_skus_base', (SELECT count(*) FROM public.cad_produtos),
        'skus_ativos', count(*) FILTER (WHERE is_ativo),
        'skus_sem_compra', count(*) FILTER (WHERE ult_comp IS NULL),
        'skus_compra_antiga_90d', count(*) FILTER (WHERE is_compra_antiga),
        'skus_com_ean', count(*) FILTER (WHERE has_ean),
        'skus_sem_preco', count(*) FILTER (WHERE coalesce(pr_venda, 0) <= 0),
        'skus_margem_critica', count(*) FILTER (WHERE margem IS NOT NULL AND coalesce(pr_venda, 0) > 0 AND margem < 15),
        'skus_unitarios', count(*) FILTER (WHERE coalesce(unidade, 'UN') = 'UN'),
        'skus_pesaveis', count(*) FILTER (WHERE unidade = 'KG'),
        'margem_media', round(avg(margem) FILTER (WHERE margem IS NOT NULL AND coalesce(pr_venda, 0) > 0)::numeric, 2),
        'preco_medio', round(avg(pr_venda) FILTER (WHERE coalesce(pr_venda, 0) > 0)::numeric, 2),
        'custo_medio', round(avg(custo_empresa) FILTER (WHERE coalesce(custo_empresa, 0) > 0)::numeric, 2),
        'total_dptos', count(DISTINCT dpto) FILTER (WHERE dpto IS NOT NULL AND dpto <> ''),
        'total_grupos', count(DISTINCT grupo) FILTER (WHERE grupo IS NOT NULL AND grupo <> ''),
        'total_subgrupos', count(DISTINCT subgrupo) FILTER (WHERE subgrupo IS NOT NULL AND subgrupo <> ''),
        'total_marcas', count(DISTINCT marca) FILTER (WHERE marca IS NOT NULL AND marca <> ''),
        'total_fornecedores', count(DISTINCT fornec) FILTER (WHERE fornec IS NOT NULL AND fornec <> ''),
        'ultima_atualizacao', max(atualizado_em),
        'ultima_compra_recente', max(ult_comp)
      )
      FROM base
    ),
    'distribuicao_margem', (
      SELECT jsonb_build_array(
        jsonb_build_object('faixa', 'negativa', 'label', 'Negativa (< 0%)', 'quantidade', count(*) FILTER (WHERE margem IS NOT NULL AND coalesce(pr_venda, 0) > 0 AND margem < 0)),
        jsonb_build_object('faixa', 'baixa', 'label', 'Baixa (0% a 15%)', 'quantidade', count(*) FILTER (WHERE margem IS NOT NULL AND coalesce(pr_venda, 0) > 0 AND margem >= 0 AND margem < 15)),
        jsonb_build_object('faixa', 'saudavel', 'label', 'Saudável (15% a 30%)', 'quantidade', count(*) FILTER (WHERE margem IS NOT NULL AND coalesce(pr_venda, 0) > 0 AND margem >= 15 AND margem < 30)),
        jsonb_build_object('faixa', 'alta', 'label', 'Alta (> 30%)', 'quantidade', count(*) FILTER (WHERE margem IS NOT NULL AND coalesce(pr_venda, 0) > 0 AND margem >= 30)),
        jsonb_build_object('faixa', 'sem_margem', 'label', 'Sem margem / Preço 0', 'quantidade', count(*) FILTER (WHERE margem IS NULL OR coalesce(pr_venda, 0) <= 0))
      )
      FROM base
    ),
    'top_departamentos', coalesce((
      SELECT jsonb_agg(row_to_json(t))
      FROM (
        SELECT
          coalesce(nullif(dpto, ''), 'Sem Departamento') AS nome,
          count(*)::int AS total_skus,
          count(*) FILTER (WHERE is_ativo)::int AS skus_ativos,
          count(*) FILTER (WHERE has_ean)::int AS skus_com_ean,
          round(avg(margem) FILTER (WHERE margem IS NOT NULL AND coalesce(pr_venda, 0) > 0)::numeric, 2) AS margem_media,
          round(avg(pr_venda) FILTER (WHERE coalesce(pr_venda, 0) > 0)::numeric, 2) AS preco_medio
        FROM base
        GROUP BY 1
        ORDER BY total_skus DESC, nome ASC
        LIMIT 12
      ) t
    ), '[]'::jsonb),
    'top_grupos', coalesce((
      SELECT jsonb_agg(row_to_json(t))
      FROM (
        SELECT
          coalesce(nullif(grupo, ''), 'Sem Grupo') AS nome,
          max(dpto) AS dpto,
          count(*)::int AS total_skus,
          count(*) FILTER (WHERE is_ativo)::int AS skus_ativos,
          count(*) FILTER (WHERE has_ean)::int AS skus_com_ean,
          round(avg(margem) FILTER (WHERE margem IS NOT NULL AND coalesce(pr_venda, 0) > 0)::numeric, 2) AS margem_media,
          round(avg(pr_venda) FILTER (WHERE coalesce(pr_venda, 0) > 0)::numeric, 2) AS preco_medio
        FROM base
        GROUP BY 1
        ORDER BY total_skus DESC, nome ASC
        LIMIT 12
      ) t
    ), '[]'::jsonb),
    'top_subgrupos', coalesce((
      SELECT jsonb_agg(row_to_json(t))
      FROM (
        SELECT
          coalesce(nullif(subgrupo, ''), 'Sem Subgrupo') AS nome,
          max(grupo) AS grupo,
          count(*)::int AS total_skus,
          count(*) FILTER (WHERE is_ativo)::int AS skus_ativos,
          count(*) FILTER (WHERE has_ean)::int AS skus_com_ean,
          round(avg(margem) FILTER (WHERE margem IS NOT NULL AND coalesce(pr_venda, 0) > 0)::numeric, 2) AS margem_media,
          round(avg(pr_venda) FILTER (WHERE coalesce(pr_venda, 0) > 0)::numeric, 2) AS preco_medio
        FROM base
        GROUP BY 1
        ORDER BY total_skus DESC, nome ASC
        LIMIT 12
      ) t
    ), '[]'::jsonb),
    'top_marcas', coalesce((
      SELECT jsonb_agg(row_to_json(t))
      FROM (
        SELECT
          coalesce(nullif(marca, ''), 'Sem Marca') AS nome,
          count(*)::int AS total_skus,
          count(*) FILTER (WHERE is_ativo)::int AS skus_ativos,
          count(*) FILTER (WHERE has_ean)::int AS skus_com_ean,
          round(avg(margem) FILTER (WHERE margem IS NOT NULL AND coalesce(pr_venda, 0) > 0)::numeric, 2) AS margem_media,
          round(avg(pr_venda) FILTER (WHERE coalesce(pr_venda, 0) > 0)::numeric, 2) AS preco_medio
        FROM base
        GROUP BY 1
        ORDER BY total_skus DESC, nome ASC
        LIMIT 12
      ) t
    ), '[]'::jsonb),
    'top_fornecedores', coalesce((
      SELECT jsonb_agg(row_to_json(t))
      FROM (
        SELECT
          coalesce(nullif(fornec, ''), 'Sem Fornecedor') AS nome,
          count(*)::int AS total_skus,
          count(*) FILTER (WHERE is_ativo)::int AS skus_ativos,
          count(*) FILTER (WHERE has_ean)::int AS skus_com_ean,
          round(avg(margem) FILTER (WHERE margem IS NOT NULL AND coalesce(pr_venda, 0) > 0)::numeric, 2) AS margem_media,
          round(avg(pr_venda) FILTER (WHERE coalesce(pr_venda, 0) > 0)::numeric, 2) AS preco_medio
        FROM base
        GROUP BY 1
        ORDER BY total_skus DESC, nome ASC
        LIMIT 12
      ) t
    ), '[]'::jsonb),
    'alertas_margem', coalesce((
      SELECT jsonb_agg(row_to_json(t))
      FROM (
        SELECT
          codigo,
          descricao,
          marca,
          dpto,
          grupo,
          pr_venda,
          custo_empresa,
          margem,
          ult_comp
        FROM base
        WHERE margem IS NOT NULL
          AND coalesce(pr_venda, 0) > 0
        ORDER BY margem ASC, ult_comp DESC NULLS LAST
        LIMIT 8
      ) t
    ), '[]'::jsonb),
    'opcoes', jsonb_build_object(
      'dptos', coalesce((
        SELECT jsonb_agg(dpto ORDER BY dpto)
        FROM (SELECT DISTINCT dpto FROM public.cad_produtos WHERE dpto IS NOT NULL AND dpto <> '') t
      ), '[]'::jsonb),
      'grupos', coalesce((
        SELECT jsonb_agg(grupo ORDER BY grupo)
        FROM (
          SELECT DISTINCT grupo FROM public.cad_produtos
          WHERE grupo IS NOT NULL AND grupo <> ''
            AND (p_dpto IS NULL OR dpto = p_dpto)
        ) t
      ), '[]'::jsonb),
      'subgrupos', coalesce((
        SELECT jsonb_agg(subgrupo ORDER BY subgrupo)
        FROM (
          SELECT DISTINCT subgrupo FROM public.cad_produtos
          WHERE subgrupo IS NOT NULL AND subgrupo <> ''
            AND (p_dpto IS NULL OR dpto = p_dpto)
            AND (p_grupo IS NULL OR grupo = p_grupo)
        ) t
      ), '[]'::jsonb),
      'marcas', coalesce((
        SELECT jsonb_agg(marca ORDER BY marca)
        FROM (
          SELECT DISTINCT marca FROM public.cad_produtos
          WHERE marca IS NOT NULL AND marca <> ''
            AND (p_dpto IS NULL OR dpto = p_dpto)
            AND (p_grupo IS NULL OR grupo = p_grupo)
            AND (p_subgrupo IS NULL OR subgrupo = p_subgrupo)
        ) t
      ), '[]'::jsonb),
      'fornecedores', coalesce((
        SELECT jsonb_agg(fornec ORDER BY fornec)
        FROM (
          SELECT fornec
          FROM public.cad_produtos
          WHERE fornec IS NOT NULL AND fornec <> ''
            AND (p_dpto IS NULL OR dpto = p_dpto)
            AND (p_grupo IS NULL OR grupo = p_grupo)
            AND (p_subgrupo IS NULL OR subgrupo = p_subgrupo)
            AND (p_marca IS NULL OR marca = p_marca)
          GROUP BY fornec
          ORDER BY count(*) DESC, fornec ASC
          LIMIT 250
        ) t
      ), '[]'::jsonb),
      'status_classifs', coalesce((
        SELECT jsonb_agg(status_classif ORDER BY status_classif)
        FROM (
          SELECT DISTINCT status_classif FROM public.cad_produtos
          WHERE status_classif IS NOT NULL AND status_classif <> ''
        ) t
      ), '[]'::jsonb)
    )
  );
$$;

-- ============================================================================
-- SEGURANÇA: ROW LEVEL SECURITY (RLS) E PRIVILÉGIOS
-- Bloqueia acesso anônimo (anon) protegendo custo_empresa, margem e operações.
-- ============================================================================
ALTER TABLE public.cad_produtos    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.op_listas       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.op_lista_itens  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.op_cargas_log   ENABLE ROW LEVEL SECURITY;

-- Revoga qualquer acesso público / anônimo
REVOKE ALL ON public.cad_produtos    FROM anon, public;
REVOKE ALL ON public.op_listas       FROM anon, public;
REVOKE ALL ON public.op_lista_itens  FROM anon, public;
REVOKE ALL ON public.op_cargas_log   FROM anon, public;

REVOKE ALL ON FUNCTION public.buscar_produtos(TEXT, TEXT, TEXT, TEXT, INT, TEXT, BOOLEAN, TEXT) FROM anon, public;
REVOKE ALL ON FUNCTION public.buscar_produtos_paginado(TEXT, TEXT, TEXT, TEXT, TEXT, BOOLEAN, TEXT, TEXT, TEXT, INT, INT) FROM anon, public;
REVOKE ALL ON FUNCTION public.listar_filtros_cascata(TEXT, TEXT, TEXT) FROM anon, public;
REVOKE ALL ON FUNCTION public.resumo_catalogo() FROM anon, public;
REVOKE ALL ON FUNCTION public.dashboard_catalogo(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) FROM anon, public;

-- Concede acesso controlado apenas para usuários autenticados
GRANT SELECT, INSERT, UPDATE ON public.cad_produtos TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.op_listas TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.op_lista_itens TO authenticated;
GRANT SELECT, INSERT ON public.op_cargas_log TO authenticated;

GRANT EXECUTE ON FUNCTION public.buscar_produtos(TEXT, TEXT, TEXT, TEXT, INT, TEXT, BOOLEAN, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.buscar_produtos_paginado(TEXT, TEXT, TEXT, TEXT, TEXT, BOOLEAN, TEXT, TEXT, TEXT, INT, INT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.listar_filtros_cascata(TEXT, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.resumo_catalogo() TO authenticated;
GRANT EXECUTE ON FUNCTION public.dashboard_catalogo(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) TO authenticated;

-- Políticas RLS: cad_produtos (leitura e importação para authenticated)
DROP POLICY IF EXISTS "cad_produtos_select_authenticated" ON public.cad_produtos;
CREATE POLICY "cad_produtos_select_authenticated"
  ON public.cad_produtos
  FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "cad_produtos_insert_authenticated" ON public.cad_produtos;
CREATE POLICY "cad_produtos_insert_authenticated"
  ON public.cad_produtos
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT auth.uid()) IS NOT NULL);

DROP POLICY IF EXISTS "cad_produtos_update_authenticated" ON public.cad_produtos;
CREATE POLICY "cad_produtos_update_authenticated"
  ON public.cad_produtos
  FOR UPDATE
  TO authenticated
  USING (true)
  WITH CHECK ((SELECT auth.uid()) IS NOT NULL);

-- Políticas RLS: op_listas (leitura e escrita para authenticated)
DROP POLICY IF EXISTS "op_listas_select_authenticated" ON public.op_listas;
CREATE POLICY "op_listas_select_authenticated"
  ON public.op_listas
  FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "op_listas_insert_authenticated" ON public.op_listas;
CREATE POLICY "op_listas_insert_authenticated"
  ON public.op_listas
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT auth.uid()) IS NOT NULL);

DROP POLICY IF EXISTS "op_listas_update_authenticated" ON public.op_listas;
CREATE POLICY "op_listas_update_authenticated"
  ON public.op_listas
  FOR UPDATE
  TO authenticated
  USING (true)
  WITH CHECK ((SELECT auth.uid()) IS NOT NULL);

DROP POLICY IF EXISTS "op_listas_delete_authenticated" ON public.op_listas;
CREATE POLICY "op_listas_delete_authenticated"
  ON public.op_listas
  FOR DELETE
  TO authenticated
  USING (true);

-- Políticas RLS: op_lista_itens (leitura e escrita para authenticated)
DROP POLICY IF EXISTS "op_lista_itens_select_authenticated" ON public.op_lista_itens;
CREATE POLICY "op_lista_itens_select_authenticated"
  ON public.op_lista_itens
  FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "op_lista_itens_insert_authenticated" ON public.op_lista_itens;
CREATE POLICY "op_lista_itens_insert_authenticated"
  ON public.op_lista_itens
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT auth.uid()) IS NOT NULL);

DROP POLICY IF EXISTS "op_lista_itens_update_authenticated" ON public.op_lista_itens;
CREATE POLICY "op_lista_itens_update_authenticated"
  ON public.op_lista_itens
  FOR UPDATE
  TO authenticated
  USING (true)
  WITH CHECK ((SELECT auth.uid()) IS NOT NULL);

DROP POLICY IF EXISTS "op_lista_itens_delete_authenticated" ON public.op_lista_itens;
CREATE POLICY "op_lista_itens_delete_authenticated"
  ON public.op_lista_itens
  FOR DELETE
  TO authenticated
  USING (true);

-- Políticas RLS: op_cargas_log (auditoria visível e gravável por authenticated)
DROP POLICY IF EXISTS "op_cargas_log_select_authenticated" ON public.op_cargas_log;
CREATE POLICY "op_cargas_log_select_authenticated"
  ON public.op_cargas_log
  FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "op_cargas_log_insert_authenticated" ON public.op_cargas_log;
CREATE POLICY "op_cargas_log_insert_authenticated"
  ON public.op_cargas_log
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT auth.uid()) IS NOT NULL);

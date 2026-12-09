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
  p_apenas_ativos BOOLEAN DEFAULT FALSE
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

REVOKE ALL ON FUNCTION public.buscar_produtos(TEXT, TEXT, TEXT, TEXT, INT, TEXT, BOOLEAN) FROM anon, public;
REVOKE ALL ON FUNCTION public.listar_filtros_cascata(TEXT, TEXT, TEXT) FROM anon, public;
REVOKE ALL ON FUNCTION public.resumo_catalogo() FROM anon, public;

-- Concede acesso controlado apenas para usuários autenticados
GRANT SELECT, INSERT, UPDATE ON public.cad_produtos TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.op_listas TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.op_lista_itens TO authenticated;
GRANT SELECT, INSERT ON public.op_cargas_log TO authenticated;

GRANT EXECUTE ON FUNCTION public.buscar_produtos(TEXT, TEXT, TEXT, TEXT, INT, TEXT, BOOLEAN) TO authenticated;
GRANT EXECUTE ON FUNCTION public.listar_filtros_cascata(TEXT, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.resumo_catalogo() TO authenticated;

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
  WITH CHECK (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "cad_produtos_update_authenticated" ON public.cad_produtos;
CREATE POLICY "cad_produtos_update_authenticated"
  ON public.cad_produtos
  FOR UPDATE
  TO authenticated
  USING (true)
  WITH CHECK (auth.uid() IS NOT NULL);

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
  WITH CHECK (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "op_listas_update_authenticated" ON public.op_listas;
CREATE POLICY "op_listas_update_authenticated"
  ON public.op_listas
  FOR UPDATE
  TO authenticated
  USING (true)
  WITH CHECK (auth.uid() IS NOT NULL);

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
  WITH CHECK (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "op_lista_itens_update_authenticated" ON public.op_lista_itens;
CREATE POLICY "op_lista_itens_update_authenticated"
  ON public.op_lista_itens
  FOR UPDATE
  TO authenticated
  USING (true)
  WITH CHECK (auth.uid() IS NOT NULL);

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
  WITH CHECK (auth.uid() IS NOT NULL);
